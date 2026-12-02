import {decodeYolo} from './core.js';

const MAX_MODEL_BYTES = 200 * 1024 * 1024;
const SIZES = [320, 640, 1280];
const EXPORT_HELP = 'Use a YOLOv8/YOLO11 detection export with batch=1, dynamic=False, half=False and nms=False.';

export function validateModelConfig(labels, size) {
  if (!SIZES.includes(size)) throw new Error('Choose the exported image size: 320, 640 or 1280.');
  if (!Array.isArray(labels) || labels.length < 1 || labels.length > 1000 ||
      !labels.every(label => typeof label === 'string' && label.trim().length > 0 && label.trim().length <= 80)) {
    throw new Error('Enter 1–1,000 class names, each 1–80 characters, in training order. Do not leave empty classes.');
  }
  const names = labels.map(label => label.trim());
  if (new Set(names.map(label => label.toLowerCase())).size !== names.length) {
    throw new Error('Class names must be unique, including capitalization.');
  }
  return {labels: names, size};
}

export function parseClassLabels(text, size) {
  return validateModelConfig(text.trim().split(/,\s*|\r?\n/), size);
}

export function validateModelRecord(record) {
  if (!record || typeof record !== 'object' ||
      (record.version !== undefined && record.version !== 1)) {
    throw new Error('Unsupported saved model. Upload your ONNX file again.');
  }
  if (typeof record.name !== 'string' || !record.name.toLowerCase().endsWith('.onnx') ||
      !(record.data instanceof Uint8Array) || !record.data.byteLength || record.data.byteLength > MAX_MODEL_BYTES) {
    throw new Error('Choose a nonempty ONNX model no larger than 200 MB.');
  }
  return {version: 1, name: record.name, data: record.data,
    ...validateModelConfig(record.labels, record.size)};
}

export function validateModelOutput(output, labels, size) {
  validateModelConfig(labels, size);
  const channels = 4 + labels.length;
  const count = (size / 8) ** 2 + (size / 16) ** 2 + (size / 32) ** 2;
  const dims = output?.dims;
  const channelFirst = Array.isArray(dims) && dims[1] === channels && dims[2] === count;
  if (!Array.isArray(dims) || dims.length !== 3 || dims[0] !== 1 ||
      (!channelFirst && !(dims[1] === count && dims[2] === channels))) {
    throw new Error(`Output shape [${dims?.join?.(', ') ?? 'missing'}] does not match ${labels.length} classes and image size ${size}. ${EXPORT_HELP}`);
  }
  if (output.type !== 'float32' || !(output.data instanceof Float32Array) || output.data.length !== count * channels) {
    throw new Error(`Expected a complete float32 prediction tensor. ${EXPORT_HELP}`);
  }
  for (let i = 0; i < output.data.length; i++) {
    const channel = channelFirst ? Math.floor(i / count) : i % channels;
    const value = output.data[i];
    if (!Number.isFinite(value) || (channel >= 4 && (value < -1e-6 || value > 1 + 1e-6)) ||
        ((channel === 2 || channel === 3) && value < 0)) {
      throw new Error('The model returned invalid coordinates or class scores. Check the export and weights.');
    }
    // WASM sigmoid kernels can round slightly outside [0,1] (MIRA: -5.96e-8).
    // Normalize only floating-point noise; keep rejecting genuinely invalid scores.
    if (channel >= 4 && (value < 0 || value > 1)) output.data[i] = Math.min(1, Math.max(0, value));
  }
  return output;
}

function validateSession(session) {
  if (session?.inputNames?.length !== 1 || session?.outputNames?.length !== 1) {
    throw new Error(`Expected one image input and one detection output. ${EXPORT_HELP}`);
  }
}

function dispose(tensor) {
  // Cleanup must not replace the useful inference failure or invalidate a successful result.
  try { tensor?.dispose?.(); } catch { /* Runtime has already released it. */ }
}

export async function releaseModel(session) {
  try { await session?.release(); } catch { /* Do not discard a validated replacement. */ }
}

/** Own input/output tensors for both the setup probe and normal inference. */
export async function runModel(session, tensor, labels, size, geometry) {
  let outputs;
  try {
    validateSession(session);
    outputs = await session.run({[session.inputNames[0]]: tensor});
    const output = validateModelOutput(outputs?.[session.outputNames[0]], labels, size);
    return decodeYolo(output.data, output.dims, labels, size,
      geometry.width, geometry.height, geometry.scale, geometry.padX, geometry.padY);
  } finally {
    dispose(tensor);
    if (outputs) for (const output of new Set(Object.values(outputs))) dispose(output);
  }
}

/** A failed candidate never replaces the active model. Legacy cache records are also probed. */
export async function loadValidatedModel(record, {createSession, createTensor}) {
  const model = validateModelRecord(record);
  let session;
  try {
    session = await createSession(model.data);
    validateSession(session);
    const tensor = createTensor(new Float32Array(3 * model.size * model.size), [1, 3, model.size, model.size]);
    await runModel(session, tensor, model.labels, model.size,
      {width: model.size, height: model.size, scale: 1, padX: 0, padY: 0});
    return {session, model};
  } catch (error) {
    await releaseModel(session);
    throw new Error(`Model validation failed. Check the selected image size and class order. ${error.message || EXPORT_HELP}`);
  }
}
