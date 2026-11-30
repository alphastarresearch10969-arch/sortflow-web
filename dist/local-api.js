import {validateApiDetections} from './core.js';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
export function allowedInferenceEndpoint(endpoint, pageUrl) {
  let target, page;
  try { target = new URL(endpoint); page = new URL(pageUrl); } catch { return false; }
  if (target.username || target.password) return false;
  if (target.protocol === 'https:') return true;
  return target.protocol === 'http:' && page.protocol === 'http:' &&
    LOOPBACK.has(target.hostname) && LOOPBACK.has(page.hostname);
}

export async function requestApiDetections({endpoint, pageUrl, image, imageName, apiKey = '',
  fetchImpl = fetch, signal = AbortSignal.timeout(60000)}) {
  if (!allowedInferenceEndpoint(endpoint, pageUrl)) {
    throw new Error('Use HTTPS for remote servers, or a local HTTP endpoint when SortFlow runs on localhost.');
  }
  const form = new FormData();
  form.append('file', image, imageName);
  let response;
  try {
    response = await fetchImpl(endpoint, {method: 'POST', body: form,
      headers: apiKey ? {'X-API-Key': apiKey} : {}, signal, redirect: 'error', credentials: 'omit'});
  } catch (error) {
    if (signal.aborted || ['TimeoutError', 'AbortError'].includes(error.name)) {
      throw new Error('Inference timed out or was cancelled. Check that the server is running, then retry.');
    }
    throw new Error('Could not reach the model API. Check the endpoint, HTTPS, CORS, redirects and your connection.');
  }
  if (!response.ok) {
    const help = response.status === 401 || response.status === 403 ? 'Re-enter your API key and check server access.' :
      response.status === 404 ? 'Check the endpoint path; the starter uses /predict.' :
      response.status === 413 ? 'Use a smaller image or check the server upload limit.' :
      response.status === 429 ? 'The server is busy. Wait before retrying.' : 'Check the inference server logs and retry.';
    throw new Error(`Inference server returned HTTP ${response.status}. ${help}`);
  }
  let data;
  try { data = await response.json(); }
  catch (error) {
    if (signal.aborted || ['TimeoutError', 'AbortError'].includes(error.name)) {
      throw new Error('The API response timed out or was cancelled. Retry when the server is ready.');
    }
    throw new Error('The API did not return valid JSON. Check the /predict endpoint and server logs.');
  }
  return validateApiDetections(data);
}
