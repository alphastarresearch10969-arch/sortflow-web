import {initialState, routeItems, validateApiDetections} from './core.js';
import {allowedInferenceEndpoint} from './local-api.js';

export const WORKSPACE_KEY = 'sortflow-v1';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const confidence = value => Number.isFinite(value) && value >= 0 && value <= 1;
function requireValue(valid, message) {
  if (!valid) throw new Error(message);
}
function unique(values, message) {
  requireValue(new Set(values).size === values.length, message);
}

/** Validate nested persisted data before any UI or inventory code consumes it. */
export function validateWorkspace(value, pageUrl = 'http://localhost') {
  requireValue(record(value) && value.version === 1, 'Unsupported workspace version.');
  requireValue(Number.isFinite(value.threshold) && value.threshold >= .15 && value.threshold <= .99,
    'Invalid review threshold.');
  requireValue(Array.isArray(value.storages) && Array.isArray(value.rules) && Array.isArray(value.history),
    'Missing workspace collections.');
  const storages = value.storages.map(bin => {
    requireValue(record(bin) && text(bin.id) && text(bin.name) && count(bin.capacity) && bin.capacity > 0 &&
      count(bin.used) && bin.used <= bin.capacity && /^#[0-9a-f]{6}$/i.test(bin.color), 'Invalid storage location.');
    return {id: bin.id, name: bin.name, capacity: bin.capacity, used: bin.used, color: bin.color};
  });
  unique(storages.map(bin => bin.id.toLowerCase()), 'Duplicate storage codes.');
  const rules = value.rules.map(rule => {
    requireValue(record(rule) && text(rule.label) && typeof rule.review === 'boolean' &&
      storages.some(bin => bin.id === rule.storage), 'Invalid routing rule.');
    return {label: rule.label, storage: rule.storage, review: rule.review};
  });
  unique(rules.map(rule => rule.label.toLowerCase()), 'Duplicate routing classes.');
  const model = value.model;
  requireValue(record(model) && ['browser', 'api'].includes(model.mode) &&
    [320, 640, 1280].includes(model.size) && Array.isArray(model.labels) && model.labels.length > 0 &&
    model.labels.every(text) && typeof model.endpoint === 'string' &&
    (!model.endpoint || allowedInferenceEndpoint(model.endpoint, pageUrl)), 'Invalid model settings.');
  unique(model.labels, 'Duplicate model labels.');
  const history = value.history.map(batch => {
    requireValue(record(batch) && text(batch.id) && text(batch.name) && text(batch.time) &&
      Number.isFinite(Date.parse(batch.time)) && typeof batch.demo === 'boolean' &&
      typeof batch.image === 'string' && count(batch.skipped) && Array.isArray(batch.items) &&
      batch.items.length > 0, 'Invalid activity batch.');
    const items = batch.items.map(item => {
      requireValue(record(item) && text(item.label) && confidence(item.confidence) && text(item.storageId) &&
        text(item.storageName) && typeof item.approved === 'boolean', 'Invalid activity item.');
      // Historical bin names and IDs are snapshots, not references to today's bins.
      return {label: item.label, confidence: item.confidence, storageId: item.storageId,
        storageName: item.storageName, approved: item.approved};
    });
    return {id: batch.id, name: batch.name, time: batch.time, demo: batch.demo,
      image: batch.image, skipped: batch.skipped, items};
  });
  unique(history.map(batch => batch.id), 'Duplicate activity batches.');
  return {version: 1, threshold: value.threshold, storages, rules, history,
    model: {mode: model.mode, labels: [...model.labels], size: model.size, endpoint: model.endpoint}};
}

/** Invalid input is retained unchanged for export; it is never silently overwritten. */
export function restoreWorkspace(raw, pageUrl) {
  if (raw === null) return {state: initialState(), warning: '', recovery: null};
  try {
    return {state: validateWorkspace(JSON.parse(raw), pageUrl), warning: '', recovery: null};
  } catch {
    return {state: initialState(), recovery: raw,
      warning: 'Saved workspace data could not be loaded. Temporary defaults are shown. Download the saved data before resetting; it has not been overwritten.'};
  }
}

/** Refuse to replace unreadable or changed data with this tab's older copy. */
export function storeWorkspace(storage, expectedRaw, serialized, recoveryPending = false) {
  requireValue(!recoveryPending, 'Download and reset the unreadable saved workspace before recording changes.');
  requireValue(storage.getItem(WORKSPACE_KEY) === expectedRaw,
    'This workspace changed in another tab. Reload before recording changes.');
  storage.setItem(WORKSPACE_KEY, serialized);
  return serialized;
}

/** Prepare on a copy, persist once, then return the state that the UI may adopt. */
export function commitWorkspaceBatch(state, batch, persist, pageUrl) {
  const next = validateWorkspace(state, pageUrl);
  requireValue(text(batch.id) && typeof batch.demo === 'boolean' && typeof batch.image === 'string' &&
    text(batch.time) && Number.isFinite(Date.parse(batch.time)), 'Invalid batch details.');
  const existing = next.history.find(entry => entry.id === batch.id);
  if (existing) return {state, routes: [], count: existing.items.length, alreadyRecorded: true};
  // Check detector data and review flags even when invoked outside the UI.
  validateApiDetections({detections: batch.detections});
  requireValue(batch.detections.every(item => text(item.id) &&
    ['approved', 'skipped'].every(key => item[key] === undefined || typeof item[key] === 'boolean') &&
    (item.overrideStorage === undefined || typeof item.overrideStorage === 'string')), 'Invalid review state.');
  unique(batch.detections.map(item => item.id), 'Duplicate detection IDs.');
  const routes = routeItems(batch.detections, next);
  requireValue(!routes.some(item => item.status === 'review'), 'Review all pending items before confirming.');
  const ready = routes.filter(item => item.status === 'ready');
  requireValue(ready.length > 0, 'No items are selected for routing.');
  // Freeze the displayed result before inventory changes the referenced bins.
  const confirmedRoutes = structuredClone(routes);
  if (!batch.demo) {
    for (const item of ready) {
      requireValue(item.storage.used < item.storage.capacity, 'Storage is full.');
      item.storage.used += 1;
    }
  }
  next.history.unshift({id: batch.id, name: `Batch ${String(next.history.length + 1).padStart(3, '0')}`,
    time: batch.time, demo: batch.demo, image: batch.image,
    skipped: routes.filter(item => item.status === 'skipped').length,
    items: ready.map(item => ({label: item.label, confidence: item.confidence,
      storageId: item.storage.id, storageName: item.storage.name, approved: !!item.approved}))});
  const saved = validateWorkspace(next, pageUrl);
  persist(JSON.stringify(saved)); // Throws on quota/permission/conflict; caller state is untouched.
  return {state: saved, routes: confirmedRoutes, count: ready.length, alreadyRecorded: false};
}
