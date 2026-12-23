// Object detection for your own footage. Runs in the browser with TensorFlow.js;
// frames never leave the machine. Libraries and weights load on first use.
import { VIEW, HEIGHTS } from './view.js';

const LIBS = [
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js',
];

const script = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok;
  s.onerror = () => { s.remove(); fail(new Error(`Could not load ${src}`)); };
  document.head.append(s);
});

let model;
export function loadDetector() {
  model ??= (async () => {
    if (!window.cocoSsd) for (const src of LIBS) await script(src);
    return window.cocoSsd.load({ base: 'lite_mobilenet_v2' });
  })().catch((e) => { model = undefined; throw e; });
  return model;
}

/** Runs on the exact canvas the viewer sees, so boxes are already in view pixels. */
export async function detect(net, canvas) {
  const found = await net.detect(canvas, 24, 0.42);
  const sx = VIEW.w / canvas.width, sy = VIEW.h / canvas.height;
  return found.filter((f) => f.class in HEIGHTS).map((f) => ({
    box: { x: f.bbox[0] * sx, y: f.bbox[1] * sy, w: f.bbox[2] * sx, h: f.bbox[3] * sy },
    cls: f.class, height: HEIGHTS[f.class],
  }));
}
