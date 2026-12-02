/** Release every track, including streams that arrive after permission was cancelled. */
export function stopTracks(stream) {
  for (const track of stream?.getTracks?.() || []) track.stop();
}

export function createCameraManager(mediaDevices) {
  let generation = 0, stream = null;
  return {
    get stream() { return stream; },
    stop() { generation++;stopTracks(stream);stream = null; },
    async open({deviceId = '', facingMode = 'environment'} = {}) {
      this.stop();
      const request = generation;
      if (!mediaDevices?.getUserMedia) throw new Error('Camera access needs HTTPS or localhost and a browser with camera support.');
      const video = {width: {ideal: 1280}, height: {ideal: 720},
        ...(deviceId ? {deviceId: {exact: deviceId}} : {facingMode: {ideal: facingMode}})};
      const candidate = await mediaDevices.getUserMedia({video, audio: false});
      if (request !== generation) { stopTracks(candidate);return null; }
      stream = candidate;
      return stream;
    },
    async devices() {
      try { return (await mediaDevices?.enumerateDevices?.() || []).filter(device => device.kind === 'videoinput'); }
      catch { return []; }
    },
  };
}

/** At most one inference at a time, even when stop/start occurs during a slow frame. */
export function createLiveLoop({capture, infer, onResult, onError,
  schedule = setTimeout, cancel = clearTimeout, now = () => performance.now(), interval = 250}) {
  let generation = 0, active = false, timer = null, flight = null;
  const current = token => active && token === generation;
  function queue(token, delay) {
    if (current(token)) timer = schedule(() => { timer = null;void tick(token); }, delay);
  }
  async function tick(token) {
    if (!current(token)) return;
    if (flight) { await flight;if (current(token)) queue(token, 0);return; }
    const started = now();
    // A microtask installs flight before capture/infer can resolve or throw.
    const work = Promise.resolve().then(async () => {
      if (!current(token)) return;
      const frame = await capture();
      if (!current(token) || frame === null) return;
      const items = await infer(frame);
      if (current(token)) onResult({frame, items, elapsed: now() - started});
    }).catch(error => {
      if (current(token)) { active = false;onError(error); }
    });
    flight = work;
    await work;
    if (flight === work) flight = null;
    // Leave breathing room even when inference takes longer than the frame budget.
    queue(token, Math.max(100, interval - (now() - started)));
  }
  return {
    get active() { return active; },
    get pending() { return flight !== null; },
    start() { this.stop();active = true;queue(generation, 0); },
    stop() {
      active = false;generation++;
      if (timer !== null) cancel(timer);
      timer = null;
      return flight || Promise.resolve();
    },
  };
}
