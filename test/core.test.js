import test from 'node:test';
import assert from 'node:assert/strict';
import { Tracker, iou, slope } from '../src/tracker.js';
import { RULES, Sides, toMotion, evaluate, pickChoices } from '../src/rules.js';
import { DemoScene } from '../src/scene.js';
import { boxToWorld, FOCAL, VIEW, mulberry32 } from '../src/view.js';

const rule = (id) => RULES.find((r) => r.id === id);
const boxAt = (x, z, h = 1.7) => {
  const s = FOCAL / z;
  return { box: { x: VIEW.w / 2 + x * s - 0.25 * s, y: 240, w: 0.5 * s, h: h * s }, cls: 'person', height: h };
};

test('iou', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(iou(a, a), 1);
  assert.equal(iou(a, { x: 20, y: 0, w: 10, h: 10 }), 0);
});

test('box to world inverts the projection', () => {
  const { x, z } = boxToWorld(boxAt(2, 15).box);
  assert.ok(Math.abs(x - 2) < 1e-9 && Math.abs(z - 15) < 1e-9);
});

test('slope recovers a constant velocity', () => {
  const h = Array.from({ length: 20 }, (_, i) => ({ t: i / 15, z: 5 - 1.5 * (i / 15) }));
  assert.ok(Math.abs(slope(h, 'z', h.at(-1).t) + 1.5) < 1e-9);
});

test('two crossing targets keep their ids and velocities', () => {
  const tr = new Tracker();
  let t = 0, early;
  for (; t < 5; t += 1 / 15) {
    tr.update([boxAt(-2.5 + t, 14), boxAt(2.5 - t, 20)], t);
    if (!early && t > 1) early = tr.tracks.map((k) => [k.id, Math.round(k.z)]);
  }
  assert.deepEqual(tr.tracks.map((k) => [k.id, Math.round(k.z)]), early);
  const near = tr.tracks.find((k) => k.z < 17), far = tr.tracks.find((k) => k.z > 17);
  assert.ok(Math.abs(near.vx - 1) < 0.15);
  assert.ok(Math.abs(far.vx + 1) < 0.15);
});

test('rules see motion only', () => {
  const tr = new Tracker();
  for (let t = 0; t < 2; t += 1 / 15) tr.update([boxAt(0, 12)], t);
  const [m] = toMotion(tr.ready(2), 2);
  assert.deepEqual(Object.keys(m).sort(), ['id', 'nearest', 'sinceStop', 'speed', 'vx', 'vz', 'x', 'z']);
});

test('approach rule and hold time', () => {
  const s = new Sides(rule('approach')), m = (vz) => [{ id: 1, vz }];
  s.update(m(-1), 0);
  assert.equal(s.get(1).side, 'A');
  s.update(m(1), 1); s.update(m(1), 1.2);
  assert.equal(s.get(1).side, 'A', 'does not flip on a blip');
  s.update(m(1), 1.8);
  assert.equal(s.get(1).side, 'B');
});

test('choices contain the answer once', () => {
  for (let i = 0; i < 50; i++) {
    const c = pickChoices(rule('near'), mulberry32(i));
    assert.equal(new Set(c).size, 4);
    assert.ok(c.includes(rule('near')));
  }
});

test('demo street: labels match the true motion for the clear-cut rules', () => {
  for (const id of ['approach', 'right']) {
    let ok = 0, total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sc = new DemoScene(seed), tr = new Tracker(), sides = new Sides(rule(id));
      for (let i = 0; i < 20 * 15; i++) {
        sc.step(1 / 15); tr.update(sc.detections(), sc.t);
        const r = tr.ready(sc.t); sides.update(toMotion(r, sc.t), sc.t);
        if (sc.t < 4) continue;
        for (const k of r) {
          const w = sc.walkers.reduce((a, b) => (Math.hypot(b.x - k.x, b.z - k.z) < Math.hypot(a.x - k.x, a.z - k.z) ? b : a));
          if ((w.go ?? 1) < 0.95) continue;
          total++; ok += (sides.get(k.id).side === 'A') === (id === 'approach' ? w.vz < 0 : w.vx > 0);
        }
      }
    }
    assert.ok(ok / total > 0.93, `${id}: ${(ok / total).toFixed(3)}`);
  }
});

test('every rule splits the demo street into two real groups', () => {
  for (const r of RULES) {
    let a = 0, n = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sc = new DemoScene(seed), tr = new Tracker(), sides = new Sides(r);
      for (let i = 0; i < 20 * 15; i++) {
        sc.step(1 / 15); tr.update(sc.detections(), sc.t);
        const k = tr.ready(sc.t); sides.update(toMotion(k, sc.t), sc.t);
        if (sc.t > 4) for (const q of k) { n++; a += sides.get(q.id).side === 'A'; }
      }
    }
    assert.ok(a / n > 0.2 && a / n < 0.8, `${r.id}: ${(a / n).toFixed(2)}`);
  }
});

test('evaluate handles an empty street', () => {
  for (const r of RULES) assert.equal(evaluate(r, []).size, 0);
});
