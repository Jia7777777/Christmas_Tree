'use strict';

// The vendored WASM loader calls importScripts(), which requires a classic worker.
let recognizer;

async function initialize() {
  const {FilesetResolver, GestureRecognizer} = await import('./vendor/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', self.location.href).href);
  recognizer = await GestureRecognizer.createFromOptions(files, {
    baseOptions: {
      modelAssetPath: new URL('./vendor/gesture_recognizer.task', self.location.href).href,
      delegate: 'CPU'
    },
    canvas: new OffscreenCanvas(1, 1),
    runningMode: 'VIDEO',
    numHands: 1
  });
  self.postMessage({type:'ready'});
}

self.onmessage = ({data: {frame, timestamp}}) => {
  try {
    const result = recognizer.recognizeForVideo(frame, timestamp);
    const gesture = result.gestures[0]?.[0];
    const mode = gesture?.score >= .55 ? ({Closed_Fist:'tree', Open_Palm:'planet'}[gesture.categoryName] || '') : '';
    self.postMessage({type:'result', mode, hasHand:result.landmarks.length > 0});
  } catch {
    self.postMessage({type:'error'});
  } finally {
    frame.close();
  }
};

initialize().catch(() => self.postMessage({type:'error'}));
