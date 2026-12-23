// Built-in demo: a rainy night street of anonymous umbrella walkers.
// Everyone is drawn from the same template on purpose.
import { VIEW, FOCAL, mulberry32 } from './view.js';

const HORIZON = 236, CAM = 2.5, BODY = 2.1;
const W = VIEW.w, H = VIEW.h, CX = W / 2;
const UMBRELLAS = ['#d8dbe6', '#3f7f8f', '#a33a4a', '#33415f', '#7f8aa3', '#1f6f5c'];
// Walkers fade in and out at both ends of the street instead of popping.
const visible = (w) => Math.max(0, Math.min(1, (w.z - 6.4) / 0.9, (36 - w.z) / 2));
const px = (x, z) => CX + (FOCAL * x) / z;
const py = (y, z) => HORIZON + (FOCAL * (CAM - y)) / z;

export class DemoScene {
  constructor(seed) {
    this.rng = mulberry32(seed);
    this.t = 0;
    this.walkers = [];
    this.backdrop = null;
    for (let i = 0; i < 8; i++) this.#spawn(true);
    this.rain = Array.from({ length: 170 }, () => ({
      x: this.rng() * W, y: this.rng() * H, l: 9 + this.rng() * 20, v: 750 + this.rng() * 650 }));
  }

  #spawn(initial) {
    const r = this.rng, toward = r() < 0.5, fast = r() < 0.5;
    const z = initial ? 10 + r() * 22 : toward ? 35 : 6.6;
    const dir = r() < 0.5 ? 1 : -1;
    const limit = Math.min(4.6, (z * (W / 2)) / FOCAL - 0.7);
    const base = {
      x: Math.max(-limit, Math.min(limit, -dir * r() * 4.4)), z,
      vx: dir * (0.18 + r() * 0.22), vz: (toward ? -1 : 1) * (fast ? 1.6 + r() * 0.4 : 0.65 + r() * 0.25),
      pauseAt: r() < 0.6 ? this.t + 1 + r() * 7 : Infinity, pause: 0, phase: r() * 6,
    };
    const add = (o) => this.walkers.push({ ...base, color: UMBRELLAS[Math.floor(r() * UMBRELLAS.length)], ...o });
    add({});
    if (r() < 0.35) add({ x: base.x + (base.x > 0 ? -1.25 : 1.25), phase: base.phase + 1.4 });
  }

  step(dt) {
    this.t += dt;
    for (const w of this.walkers) {
      if (this.t > w.pauseAt) { w.pause = 2.2; w.pauseAt = this.t + 9; }
      const target = w.pause > 0 ? 0 : 1;
      w.pause = Math.max(0, w.pause - dt);
      w.go = (w.go ?? 1) + (target - (w.go ?? 1)) * Math.min(1, dt * 5);
      if (Math.abs(w.x) > 4.6 && Math.sign(w.x) === Math.sign(w.vx)) w.vx *= -1;
      w.x += w.vx * w.go * dt;
      w.z += w.vz * w.go * dt;
      w.phase += Math.hypot(w.vx, w.vz) * w.go * dt * 3.4;
    }
    this.walkers = this.walkers.filter((w) => w.z > 6.4 && w.z < 36 && Math.abs(px(w.x, w.z) - CX) < W / 2 + 60);
    while (this.walkers.length < 8) this.#spawn(false);
    for (const d of this.rain) {
      d.y += d.v * dt; d.x -= d.v * dt * 0.12;
      if (d.y > H) { d.y = -30; d.x = this.rng() * (W + 120); }
    }
  }

  /** What a detector would report: boxes with a little noise, no identities. */
  detections() {
    const out = [];
    for (const w of this.walkers) {
      if (visible(w) < 0.6) continue;
      const h = (FOCAL * BODY) / w.z, bw = h * 0.52, j = () => (this.rng() - 0.5) * h * 0.008;
      const box = { x: px(w.x, w.z) - bw / 2 + j(), y: py(BODY, w.z) + j(), w: bw, h: h + j() };
      if (box.x + bw * 0.4 < 0 || box.x + bw * 0.6 > W) continue;
      out.push({ box, cls: 'person', height: BODY });
    }
    return out;
  }

  draw(c) {
    this.backdrop ??= paintBackdrop();
    c.drawImage(this.backdrop, 0, 0, W, H);
    for (const w of [...this.walkers].sort((a, b) => b.z - a.z)) drawWalker(c, w);
    c.strokeStyle = 'rgba(214,205,255,.2)';
    c.lineWidth = 1;
    c.beginPath();
    for (const d of this.rain) { c.moveTo(d.x, d.y); c.lineTo(d.x - d.l * 0.12, d.y + d.l); }
    c.stroke();
  }
}

function drawWalker(c, w) {
  const s = FOCAL / w.z, x = px(w.x, w.z), y = py(0, w.z);
  const haze = Math.min(1, Math.max(0, (w.z - 8) / 34));
  const alpha = visible(w);
  c.save();
  c.translate(x, y);
  c.save();
  c.scale(1, -0.55); c.globalAlpha = 0.26 * (1 - haze) * alpha;
  figure(c, w, s, haze);
  c.restore();
  c.globalAlpha = alpha;
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.beginPath(); c.ellipse(0, 0, s * 0.42, s * 0.08, 0, 0, 7); c.fill();
  figure(c, w, s, haze);
  c.restore();
}

function figure(c, w, s, haze) {
  const swing = Math.sin(w.phase) * 0.26 * (w.go ?? 1), bob = Math.abs(Math.cos(w.phase)) * 0.025 * s;
  c.lineCap = 'round';
  c.strokeStyle = '#0b0a14'; c.lineWidth = s * 0.15;
  for (const k of [swing, -swing]) {
    c.beginPath(); c.moveTo(0, -0.8 * s);
    c.quadraticCurveTo(k * 0.35 * s, -0.42 * s, k * s, -0.06 * s); c.stroke();
  }
  c.translate(0, -bob);
  // long coat
  c.fillStyle = '#14121f';
  c.beginPath();
  c.moveTo(-0.17 * s, -1.42 * s); c.quadraticCurveTo(0, -1.52 * s, 0.17 * s, -1.42 * s);
  c.lineTo(0.27 * s, -0.55 * s); c.quadraticCurveTo(0, -0.47 * s, -0.27 * s, -0.55 * s);
  c.closePath(); c.fill();
  // rim light from the signs
  c.strokeStyle = w.x < 0 ? 'rgba(255,120,190,.75)' : 'rgba(110,205,255,.7)';
  c.lineWidth = Math.max(0.8, s * 0.022);
  const e = w.x < 0 ? -1 : 1;
  c.beginPath(); c.moveTo(e * 0.17 * s, -1.41 * s); c.lineTo(e * 0.27 * s, -0.56 * s); c.stroke();
  c.fillStyle = '#0e0c17';
  c.beginPath(); c.arc(0, -1.58 * s, 0.13 * s, 0, 7); c.fill();
  // umbrella
  c.strokeStyle = '#514d66'; c.lineWidth = Math.max(0.7, s * 0.018);
  c.beginPath(); c.moveTo(0.1 * s, -1.1 * s); c.lineTo(0.02 * s, -2.05 * s); c.stroke();
  c.fillStyle = w.color;
  c.beginPath();
  c.moveTo(-0.52 * s, -1.66 * s);
  c.bezierCurveTo(-0.46 * s, -2.2 * s, 0.46 * s, -2.2 * s, 0.52 * s, -1.66 * s);
  for (let i = 0; i < 4; i++) {
    const a = 0.52 - i * 0.26;
    c.quadraticCurveTo((a - 0.13) * s, -1.76 * s, (a - 0.26) * s, -1.66 * s);
  }
  c.fill();
  const g = c.createLinearGradient(0, -2.08 * s, 0, -1.66 * s);
  g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(8,4,22,.6)');
  c.fillStyle = g; c.fill();
  if (haze > 0) { c.fillStyle = `rgba(46,24,84,${haze * 0.45})`; c.fill(); }
}

function paintBackdrop() {
  const k = 2, cv = document.createElement('canvas');
  cv.width = W * k; cv.height = H * k;
  const c = cv.getContext('2d'), r = mulberry32(77);
  c.scale(k, k);
  let g = c.createLinearGradient(0, 0, 0, HORIZON + 40);
  g.addColorStop(0, '#0a0718'); g.addColorStop(0.65, '#241143'); g.addColorStop(1, '#6b2f78');
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  const quad = (x, z0, z1, y0, y1) => {
    c.beginPath();
    c.moveTo(px(x, z0), py(y0, z0)); c.lineTo(px(x, z1), py(y0, z1));
    c.lineTo(px(x, z1), py(y1, z1)); c.lineTo(px(x, z0), py(y1, z0)); c.closePath();
  };
  // buildings, far to near
  for (const side of [-1, 1]) {
    for (let z = 72; z > 4; z -= 7) {
      const x = side * 6.6, h = 9 + r() * 9, z0 = z - 7 + 0.01, near = Math.max(3, z0);
      const f = Math.min(1, z / 72), mix = (a, b) => Math.round(a + (b - a) * f);
      c.fillStyle = `rgb(${mix(17, 70)},${mix(12, 32)},${mix(33, 94)})`;
      quad(x, near, z, 0, h); c.fill();
      for (let y = 3.6; y < h - 1; y += 1.7) {
        for (let q = 0; q < 4; q++) {
          if (r() < 0.45) continue;
          const a = z0 + 0.6 + q * 1.6, b = a + 0.95;
          if (a < 3) continue;
          c.fillStyle = ['#ffd9a0', '#ff9ac8', '#9adcff', '#c7a6ff'][Math.floor(r() * 4)];
          c.globalAlpha = 0.16 + r() * 0.5; quad(x, a, b, y, y + 0.95); c.fill();
        }
      }
      // lit shop front
      c.globalAlpha = 0.75; c.fillStyle = ['#ffb978', '#ff7fb5', '#7fd4ff'][Math.floor(r() * 3)];
      if (z0 > 3) {
        quad(x, z0 + 0.5, z - 0.5, 0.4, 2.5); c.fill();
        c.globalAlpha = 1;
        // shelves, goods and window frames
        for (let q = 0; q < 14; q++) {
          const a = z0 + 0.6 + r() * 5, y = [0.45, 1.05, 1.65][Math.floor(r() * 3)];
          c.fillStyle = `rgba(28,12,44,${0.25 + r() * 0.4})`;
          quad(x, a, Math.min(a + 0.2 + r() * 0.5, z - 0.5), y, y + 0.2 + r() * 0.3); c.fill();
        }
        c.fillStyle = 'rgba(24,10,40,.6)';
        for (const y of [1, 1.6]) { quad(x, z0 + 0.5, z - 0.5, y, y + 0.05); c.fill(); }
        c.fillStyle = '#170d28';
        for (let q = 0; q < 4; q++) { quad(x, z0 + 0.45 + q * 2, z0 + 0.6 + q * 2, 0.3, 2.6); c.fill(); }
        c.fillStyle = `rgb(${mix(40, 90)},${mix(20, 40)},${mix(66, 110)})`;
        quad(x * 0.95, z0 + 0.3, z - 0.3, 2.5, 2.85); c.fill();
      }
      c.globalAlpha = 1;
    }
  }
  // signs hanging over the street, facing the camera
  const words = ['NOODLE', 'HOTEL', 'RAMEN', '24H', 'KARAOKE', 'TEA', 'ARCADE', 'BAR', 'RECORDS', 'PHO'];
  const tubes = ['#ff5fa8', '#5fd0ff', '#ffc061', '#c08bff', '#ff7a5c'];
  for (let i = 9; i >= 0; i--) {
    const z = 10 + i * 4.6, side = i % 2 ? 1 : -1, s = FOCAL / z, word = words[i], col = tubes[i % 5];
    const w = 1.05 * s, h = (word.length * 0.62 + 0.4) * s, x = px(side * 5.9, z) - w / 2, y = py(4 + h / s, z);
    c.shadowColor = col; c.shadowBlur = 26 * k;
    c.fillStyle = '#130a22'; c.fillRect(x, y, w, h);
    c.strokeStyle = col; c.lineWidth = Math.max(1, s * 0.045); c.strokeRect(x, y, w, h);
    c.shadowBlur = 9 * k; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `800 ${0.68 * s}px Display`;
    [...word].forEach((ch, j) => c.fillText(ch, x + w / 2, y + (0.53 + j * 0.62) * s));
    c.shadowBlur = 0;
  }
  // lantern strings
  for (const z of [30, 21, 14]) {
    const s = FOCAL / z;
    c.strokeStyle = 'rgba(20,10,34,.9)'; c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= 12; i++) { const u = i / 6 - 1; c.lineTo(px(u * 6.5, z), py(5.6 + u * u * 1.2, z)); }
    c.stroke();
    for (let i = 1; i < 12; i++) {
      const u = i / 6 - 1; c.shadowColor = '#ff8a5c'; c.shadowBlur = 14 * k; c.fillStyle = '#ffb27a';
      c.beginPath(); c.ellipse(px(u * 6.5, z), py(5.35 + u * u * 1.2, z), 0.17 * s, 0.22 * s, 0, 0, 7); c.fill();
    }
    c.shadowBlur = 0;
  }
  // glow at the vanishing point
  g = c.createRadialGradient(CX, HORIZON, 0, CX, HORIZON, 260);
  g.addColorStop(0, 'rgba(255,170,215,.6)'); g.addColorStop(1, 'rgba(255,120,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // wet road: base, mirrored street, lane sheen
  const road = document.createElement('canvas'); road.width = cv.width; road.height = cv.height;
  road.getContext('2d').drawImage(cv, 0, 0);
  g = c.createLinearGradient(0, HORIZON, 0, H);
  g.addColorStop(0, '#3a1c50'); g.addColorStop(0.35, '#1a1029'); g.addColorStop(1, '#0b0813');
  const top = py(0, 75);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(px(-6.6, 75), top); c.lineTo(px(6.6, 75), top);
  c.lineTo(px(6.6, 4), py(0, 4)); c.lineTo(px(-6.6, 4), py(0, 4)); c.closePath(); c.fill();
  c.save(); c.clip();
  c.globalAlpha = 0.42; c.filter = `blur(${5 * k}px)`;
  c.translate(0, top); c.scale(1, -1.5);
  c.drawImage(road, 0, 0, W * k, top * k, 0, -top, W, top);
  c.restore();
  g = c.createRadialGradient(CX, H * 0.5, H * 0.35, CX, H * 0.5, W * 0.68);
  g.addColorStop(0, 'rgba(5,2,14,0)'); g.addColorStop(1, 'rgba(5,2,14,.72)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  return cv;
}
