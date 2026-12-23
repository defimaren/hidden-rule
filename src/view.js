// Shared geometry. Everything in the pipeline works in "view pixels":
// the 1100 x 619 video area of the 1600 x 900 stage.
export const STAGE = { w: 1600, h: 900 };
export const VIEW = { x: 24, y: 76, w: 1100, h: 619 };
export const FOCAL = 990; // assumed focal length in view pixels

// Typical real-world heights (m). Used to turn a box height into a distance.
export const HEIGHTS = {
  person: 1.7, bicycle: 1.5, motorcycle: 1.5, car: 1.5, bus: 3, truck: 2.8, dog: 0.6,
};

// Pinhole estimate: how far away is a box, and how far left/right, in metres.
export function boxToWorld(box, height = 1.7) {
  const z = (FOCAL * height) / Math.max(box.h, 1);
  const x = ((box.x + box.w / 2 - VIEW.w / 2) * z) / FOCAL;
  return { x, z };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
