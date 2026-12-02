/** Fetch a pinned starter model; reject incomplete or modified downloads before inference. */
export async function loadStarterRecord(pageUrl, {fetchImpl = fetch, subtle = crypto.subtle,
  timeoutMs = 90000} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const options = {credentials: 'omit', signal: controller.signal};
  try {
    const metadataResponse = await fetchImpl(new URL('./models/mira.json', pageUrl).href, options);
    if (!metadataResponse.ok) throw new Error('The starter model settings could not load. Reload the website and try again.');
    const spec = await metadataResponse.json();
    if (spec.name !== 'mira_exp019.onnx' || spec.size !== 640 ||
        !Number.isSafeInteger(spec.bytes) || spec.bytes < 1 || spec.bytes > 200 * 1024 * 1024 ||
        !/^[a-f0-9]{64}$/.test(spec.sha256) || !spec.url?.startsWith('https://huggingface.co/Jeremy341/MIRA-AI/resolve/')) {
      throw new Error('The starter model settings are invalid.');
    }
    let response = await fetchImpl(new URL('./models/' + spec.name, pageUrl).href, options);
    if (response.status === 404) response = await fetchImpl(spec.url, options);
    if (!response.ok) throw new Error('The MIRA model could not be downloaded. Check your connection or load an ONNX file in Model setup.');
    const length = Number(response.headers?.get?.('content-length'));
    if (length && length !== spec.bytes) throw new Error('The starter model download has an unexpected size.');
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.byteLength !== spec.bytes) throw new Error('The starter model download is incomplete. Please retry.');
    const digest = new Uint8Array(await subtle.digest('SHA-256', data));
    const hash = [...digest].map(n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== spec.sha256) throw new Error('The starter model failed its integrity check. Please retry or use your own ONNX file.');
    return {name: spec.name, data, labels: spec.labels, size: spec.size};
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The model download timed out. Check your connection and retry.');
    throw error;
  } finally { clearTimeout(timer); }
}
