'use strict';
// Keep camera resolution independent of the input consumed by the detector.
class HandBudget {
  constructor(light = false) {
    this.light = light;
    this.slow = false;
    this.average = 0;
    this.samples = 0;
  }
  get simple() {
    return this.light || this.slow;
  }
  measure(ms) {
    // Ignore cold starts. Separate thresholds prevent oscillating on borderline devices.
    if (++this.samples <= 2) return;
    ms = Math.min(ms, 160);
    this.average = this.average ? 0.8 * this.average + 0.2 * ms : ms;
    if (this.samples < 7) return;
    if (this.average > 63) this.slow = true;
    else if (this.average < 35) this.slow = false;
  }
  size(width, height) {
    const edge = this.light ? 352 : this.slow ? 384 : 512;
    const scale = Math.min(1, edge / Math.max(width, height));
    return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  }
  interval(worker, idle) {
    const interval = worker
      ? this.light
        ? Math.max(46, this.average + 10)
        : 30
      : Math.max(62, this.average + 16);
    return idle ? Math.max(interval, this.light ? 140 : 100) : interval;
  }
}
if (typeof module !== 'undefined') module.exports = HandBudget;

// The same entry point can run off the UI thread or on a browser without OffscreenCanvas.
async function buildTracker() {
  const base = new URL('/assets/hand/vendor/', self.location.href).href;
  // Start the model transfer with the runtime, only after camera access was granted.
  const [{ FilesetResolver, HandLandmarker }, response] = await Promise.all([
    import(base + 'vision.js'),
    fetch(base + 'hand_landmarker.task'),
  ]);
  if (!response.ok) throw new Error('Hand model unavailable');
  const files = await FilesetResolver.forVisionTasks(base.slice(0, -1));
  const modelAssetBuffer = response.body?.getReader?.() || new Uint8Array(await response.arrayBuffer());
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.52,
    minHandPresenceConfidence: 0.52,
    minTrackingConfidence: 0.5,
  });
}
if (typeof self !== 'undefined' && typeof document === 'undefined') {
  let model;
  let lastFrameTime = -1;
  self.onmessage = async ({ data }) => {
    try {
      if (data.kind === 'start') {
        model = await buildTracker();
        self.postMessage({ kind: 'ready' });
      } else if (data.kind === 'frame') {
        // The graph requires increasing timestamps, including across camera changes.
        if (data.time <= lastFrameTime) return;
        lastFrameTime = data.time;
        const result = model.detectForVideo(data.frame, data.time);
        self.postMessage({ kind: 'result', time: data.time, landmarks: result.landmarks[0] || null });
      }
    } catch {
      self.postMessage({ kind: 'failed', time: data.time });
    } finally {
      data.frame?.close();
    }
  };
}
