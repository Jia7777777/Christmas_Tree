'use strict';

// The vendored WASM loader calls importScripts(), which requires a classic worker.
let recognizer, usingGpu = false;
function reportFailure() {
  self.postMessage({type:usingGpu ? 'retry-cpu' : 'error'});
}

async function initialize() {
  const {FilesetResolver, GestureRecognizer} = await import('./vendor/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', self.location.href).href);
  const canvas = new OffscreenCanvas(1, 1);
  if (!new URL(self.location.href).searchParams.has('cpu')) {
    try { usingGpu = Boolean(canvas.getContext('webgl2', {failIfMajorPerformanceCaveat:true})) }
    catch { /* Worker WebGL may be unavailable even when OffscreenCanvas exists. */ }
  }
  recognizer = await GestureRecognizer.createFromOptions(files, {
    baseOptions: {
      modelAssetPath: new URL('./vendor/gesture_recognizer.task', self.location.href).href,
      delegate: usingGpu ? 'GPU' : 'CPU'
    },
    canvas,
    runningMode: 'VIDEO',
    numHands: 1
  });
  self.postMessage({type:'ready'});
}

// Check the four fingers in 3D so rotating the wrist does not reverse the test.
function clearFingerPose(points) {
  if (!points?.length) return '';
  let straight = 0, folded = 0;
  for (const base of [5, 9, 13, 17]) {
    const knuckle = points[base], joint = points[base + 1], tip = points[base + 3];
    const ax = joint.x - knuckle.x, ay = joint.y - knuckle.y, az = joint.z - knuckle.z;
    const bx = tip.x - joint.x, by = tip.y - joint.y, bz = tip.z - joint.z;
    const cosine = (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz));
    if (cosine > .82) straight++;
    if (cosine < .12) folded++;
  }
  if (straight === 4) return 'planet';
  if (folded === 4) return 'tree';
  return '';
}

function classify(result) {
  const pose = result.gestures[0]?.[0];
  const mode = {Closed_Fist:'tree', Open_Palm:'planet'}[pose?.categoryName];
  if (mode && pose.score >= .70) return {mode, decisive:true};
  if (!mode && pose && pose.categoryName !== 'None' && pose.score >= .5) return {mode:''};
  const fingers = clearFingerPose(result.worldLandmarks?.[0]);
  if (mode && mode === fingers) return {mode, decisive:true};
  return {mode:mode && pose.score >= .45 ? mode : fingers, decisive:false};
}

self.onmessage = ({data: {frame, timestamp}}) => {
  try {
    const result = recognizer.recognizeForVideo(frame, timestamp);
    const hasHand = result.landmarks.length > 0;
    self.postMessage({type:'result', hasHand, ...(hasHand ? classify(result) : {mode:''})});
  } catch {
    reportFailure();
  } finally {
    frame.close();
  }
};

initialize().catch(reportFailure);
