// A rule only ever receives MOTION: position, velocity, speed, stops.
// No pixels, no crops, no class names. By design a rule cannot sort people by
// how they look, only by what they do. Please keep it that way in forks.
//
// value(m, ctx) returns a number: above 0 is side A, below 0 is side B.
// `margin` is how far past zero a target must go before it may switch sides.

const n1 = (v) => Math.abs(v).toFixed(1);

export const RULES = [
  {
    id: 'approach', a: 'Moving toward you', b: 'Moving away', margin: 0.2,
    value: (m) => -m.vz,
    proof: (m) => `${m.vz < 0 ? 'closing' : 'leaving'} ${n1(m.vz)} m/s`,
  },
  {
    id: 'fast', a: 'Faster than the crowd', b: 'Slower than the crowd', margin: 0.15,
    value: (m, c) => m.speed - c.medianSpeed,
    proof: (m) => `${n1(m.speed)} m/s`,
  },
  {
    id: 'right', a: 'Drifting right', b: 'Drifting left', margin: 0.1,
    value: (m) => m.vx,
    proof: (m) => `${m.vx > 0 ? 'right' : 'left'} ${n1(m.vx)} m/s`,
  },
  {
    id: 'near', a: 'Nearest half', b: 'Farthest half', margin: 1,
    value: (m, c) => c.medianZ - m.z,
    proof: (m) => `${m.z.toFixed(0)} m away`,
  },
  {
    id: 'stopped', a: 'Stopped in the last 6 s', b: 'Never stopped', margin: 0,
    value: (m) => (m.sinceStop < 6 ? 1 : -1),
    proof: (m) => (m.sinceStop < 6 ? `stopped ${m.sinceStop.toFixed(0)} s ago` : 'no stops'),
  },
  {
    id: 'alone', a: 'Nobody within 2 m', b: 'Next to someone', margin: 0.25,
    value: (m) => m.nearest - 2,
    proof: (m) => (m.nearest > 50 ? 'alone' : `gap ${n1(m.nearest)} m`),
  },
];

const median = (list) => {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b), i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

/** Strip tracks down to the only fields a rule is allowed to see. */
export function toMotion(tracks, now) {
  return tracks.map((t) => {
    let nearest = Infinity;
    for (const o of tracks) {
      if (o !== t) nearest = Math.min(nearest, Math.hypot(o.x - t.x, o.z - t.z));
    }
    return { id: t.id, x: t.x, z: t.z, vx: t.vx, vz: t.vz, speed: t.speed,
      sinceStop: now - t.lastStop, nearest };
  });
}

export function evaluate(rule, motions) {
  const ctx = {
    medianSpeed: median(motions.map((m) => m.speed)),
    medianZ: median(motions.map((m) => m.z)),
  };
  return new Map(motions.map((m) => [m.id, { value: rule.value(m, ctx), proof: rule.proof(m) }]));
}

/** Holds a side for each target; a switch must persist so colors do not flicker. */
export class Sides {
  constructor(rule) { this.rule = rule; this.map = new Map(); }

  update(motions, now) {
    for (const [id, { value, proof }] of evaluate(this.rule, motions)) {
      const want = value > 0 ? 'A' : 'B', s = this.map.get(id);
      if (!s) { this.map.set(id, { side: want, since: null, proof, at: now }); continue; }
      s.proof = proof;
      if (want === s.side || Math.abs(value) < this.rule.margin) s.since = null;
      else if (s.since === null) s.since = now;
      else if (now - s.since > 0.5) { s.side = want; s.since = null; s.at = now; }
    }
  }

  get(id) { return this.map.get(id); }
}

/** Four choices including the answer, shuffled. */
export function pickChoices(answer, rng, count = 4) {
  const rest = RULES.filter((r) => r !== answer);
  const out = [answer];
  while (out.length < count) out.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
