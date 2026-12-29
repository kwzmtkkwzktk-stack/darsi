'use strict';
// The same entry point can run off the UI thread or on a browser without OffscreenCanvas.
async function buildTracker() {
  const base = new URL('/assets/hand/vendor/', self.location.href).href;
  const { FilesetResolver, HandLandmarker } = await import(base + 'vision.js');
  const files = await FilesetResolver.forVisionTasks(base.slice(0, -1));
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.52,
    minHandPresenceConfidence: 0.52,
    minTrackingConfidence: 0.5,
  });
}
if (typeof document === 'undefined') {
  let model;
  self.onmessage = async ({ data }) => {
    try {
      if (data.kind === 'start') {
        model = await buildTracker();
        self.postMessage({ kind: 'ready' });
      } else if (data.kind === 'frame') {
        const result = model.detectForVideo(data.frame, data.time);
        self.postMessage({ kind: 'result', landmarks: result.landmarks[0] || null });
      }
    } catch {
      self.postMessage({ kind: 'failed' });
    } finally {
      data.frame?.close();
    }
  };
}
