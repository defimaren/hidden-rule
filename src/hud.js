// Draws the whole 1600 x 900 stage on one canvas, so a recording is the full HUD.
import { STAGE, VIEW } from './view.js';

export const COLORS = { A: '#b26bff', B: '#ffb238', none: '#8d86a6' };
const INK = '#f1ecff', DIM = '#9a90b8', LINE = '#2d2147', PANEL = '#120b20', BG = '#0b0714';

export const ASK = { x: 1148, y: 76, w: 428, h: 292 };
export const OPTION = (i) => ({ x: ASK.x + 16, y: ASK.y + 58 + i * 56, w: ASK.w - 32, h: 48 });
const RADAR = { x: 1148, y: 384, w: 428, h: 311 };
const CHART = { x: 24, y: 711, w: 780, h: 165 };
const LOCK = { x: 820, y: 711, w: 304, h: 165 };
const CLOCK = { x: 1148, y: 711, w: 428, h: 165 };

const mono = (c, size, weight = 500) => { c.font = `${weight} ${size}px Mono, monospace`; };
const display = (c, size) => { c.font = `800 ${size}px Display, sans-serif`; };
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

function panel(c, r) {
  c.fillStyle = PANEL; c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = LINE; c.lineWidth = 1; c.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
}
function text(c, s, x, y, color = INK, align = 'left') {
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
}
function fit(c, s, max, size) {
  display(c, size);
  while (c.measureText(s).width > max && size > 16) display(c, --size);
}

/** g: game state assembled in main.js */
export function drawStage(c, frame, g) {
  c.fillStyle = BG; c.fillRect(0, 0, STAGE.w, STAGE.h);
  header(c, g);
  drawView(c, frame, g);
  ask(c, g);
  panel(c, RADAR); radar(c, g);
  panel(c, CHART); chart(c, g);
  panel(c, LOCK); locks(c, frame, g);
  panel(c, CLOCK); clock(c, g);
}

function header(c, g) {
  display(c, 44); text(c, 'HIDDEN RULE', 24, 55);
  mono(c, 17); text(c, g.sourceName, 262, 51, DIM);
  text(c, `Round ${g.round}`, 1300, 51, DIM, 'right');
  text(c, `Score ${g.score}`, 1420, 51, DIM, 'right');
  if (g.recording) {
    c.fillStyle = '#ff4d6a'; c.beginPath(); c.arc(1522, 45, 6, 0, 7); c.fill();
    text(c, 'REC', 1576, 51, INK, 'right');
  } else text(c, `Streak ${g.streak}`, 1576, 51, DIM, 'right');
}

function drawView(c, frame, g) {
  c.save();
  c.beginPath(); c.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h); c.clip();
  c.translate(VIEW.x, VIEW.y);
  c.drawImage(frame, 0, 0, VIEW.w, VIEW.h);
  if (g.night) nightVision(c, g.now);
  const occupied = [];
  for (const t of [...g.targets].sort((a, b) => a.z - b.z)) target(c, t, g, occupied);
  if (g.message) {
    c.fillStyle = 'rgba(11,7,20,.72)'; c.fillRect(0, 0, VIEW.w, VIEW.h);
    fit(c, g.message, VIEW.w - 120, 52); text(c, g.message, VIEW.w / 2, VIEW.h / 2 + 14, INK, 'center');
  } else if (g.phase === 'play' && g.elapsed < 2.4) {
    c.globalAlpha = Math.min(1, g.elapsed * 4, (2.4 - g.elapsed) * 2.5);
    c.fillStyle = 'rgba(11,7,20,.6)'; c.fillRect(0, VIEW.h - 132, VIEW.w, 132);
    display(c, 74); text(c, 'TWO COLORS. ONE HIDDEN RULE.', VIEW.w / 2, VIEW.h - 42, INK, 'center');
    c.globalAlpha = 1;
  }
  if (g.phase === 'reveal') reveal(c, g);
  c.restore();
  c.strokeStyle = LINE; c.lineWidth = 1; c.strokeRect(VIEW.x + 0.5, VIEW.y + 0.5, VIEW.w - 1, VIEW.h - 1);
}

function nightVision(c, now) {
  c.save();
  c.globalCompositeOperation = 'color'; c.fillStyle = '#7a3cff'; c.fillRect(0, 0, VIEW.w, VIEW.h);
  c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(92,48,190,.2)'; c.fillRect(0, 0, VIEW.w, VIEW.h);
  c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(8,2,24,.2)';
  for (let y = (now * 18) % 4; y < VIEW.h; y += 4) c.fillRect(0, y, VIEW.w, 1.4);
  c.restore();
}

function target(c, t, g, occupied) {
  const { x, y, w, h } = t.box, col = COLORS[t.side ?? 'none'];
  const a = t.flash;
  if (a > 0) { c.globalAlpha = a * 0.3; c.fillStyle = col; c.fillRect(x, y, w, h); c.globalAlpha = 1; }
  // corner brackets
  const n = Math.min(w, h) * 0.26;
  const path = () => {
    c.beginPath();
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      c.moveTo(cx + sx * n, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * n);
    }
  };
  c.lineJoin = 'miter';
  c.strokeStyle = 'rgba(8,4,16,.75)'; c.lineWidth = 6; path(); c.stroke();
  c.strokeStyle = col; c.lineWidth = 3; path(); c.stroke();
  if (!t.side) return;
  // tag, nudged up when it would cover a closer one
  const size = h > 110 ? 17 : 14, proof = g.phase === 'reveal' && h > 72;
  const label = proof ? t.proof : `${t.side}-${String(t.id).padStart(2, '0')}`;
  mono(c, size, 700);
  const tw = c.measureText(label).width + 14, th = size + 9;
  const r = { x: Math.max(2, Math.min(VIEW.w - tw - 2, x + w / 2 - tw / 2)), y: y - th - 6, w: tw, h: th };
  for (let i = 0; i < 7; i++) {
    const hit = occupied.find((o) => r.x < o.x + o.w + 3 && o.x < r.x + r.w + 3 && r.y < o.y + o.h + 3 && o.y < r.y + r.h + 3);
    if (!hit) break;
    r.y = hit.y - th - 4;
  }
  r.y = Math.max(2, r.y);
  occupied.push(r);
  c.fillStyle = col; c.fillRect(r.x, r.y, tw, th);
  text(c, label, r.x + 7, r.y + size + 2, '#12061f');
}

function reveal(c, g) {
  const p = ease(g.revealAge / 0.55), top = VIEW.h - 176 * p;
  c.fillStyle = 'rgba(11,7,20,.9)'; c.fillRect(0, top, VIEW.w, 176);
  c.fillStyle = COLORS.A; c.fillRect(0, top, (VIEW.w / 2) * p, 5);
  c.fillStyle = COLORS.B; c.fillRect(VIEW.w - (VIEW.w / 2) * p, top, (VIEW.w / 2) * p, 5);
  const head = g.guess === null ? 'Time is up. The rule was:' : g.guess === g.answer ? `You got it in ${g.guessTime.toFixed(1)} s` : 'Not this time. The rule was:';
  mono(c, 20); text(c, head, VIEW.w / 2, top + 42, DIM, 'center');
  const half = VIEW.w / 2 - 50;
  fit(c, g.answer.a.toUpperCase(), half, 58); text(c, g.answer.a.toUpperCase(), VIEW.w / 2 - 26, top + 118, COLORS.A, 'right');
  fit(c, g.answer.b.toUpperCase(), half, 58); text(c, g.answer.b.toUpperCase(), VIEW.w / 2 + 26, top + 118, COLORS.B, 'left');
}

function ask(c, g) {
  panel(c, ASK);
  display(c, 32); text(c, 'WHAT MAKES THEM PURPLE?', ASK.x + 16, ASK.y + 41);
  g.choices.forEach((r, i) => {
    const o = OPTION(i), done = g.phase === 'reveal', right = done && r === g.answer, wrong = done && r === g.guess && !right;
    c.globalAlpha = done && !right && !wrong ? 0.38 : 1;
    c.fillStyle = right ? COLORS.A : g.hover === i && !done ? '#2a1a47' : '#1b1130'; c.fillRect(o.x, o.y, o.w, o.h);
    c.strokeStyle = right ? COLORS.A : wrong ? '#ff4d6a' : '#46336d'; c.lineWidth = 1.5;
    c.strokeRect(o.x + 0.75, o.y + 0.75, o.w - 1.5, o.h - 1.5);
    mono(c, 18, 700); text(c, String(i + 1), o.x + 18, o.y + 31, right ? '#12061f' : DIM);
    mono(c, 18); text(c, r.a, o.x + 48, o.y + 31, right ? '#12061f' : INK);
    c.globalAlpha = 1;
  });
}

function radar(c, g) {
  const cx = RADAR.x + RADAR.w / 2, cy = RADAR.y + 186, R = 186, tilt = 0.44, rot = Math.sin(g.now * 0.35) * 0.5;
  const at = (x, z) => {
    const u = x / 8, v = (z - 20) / 20, cs = Math.cos(rot), sn = Math.sin(rot);
    return [cx + (u * cs - v * sn) * R, cy - (u * sn + v * cs) * R * tilt];
  };
  mono(c, 17, 700); text(c, 'Motion radar', RADAR.x + 16, RADAR.y + 30);
  mono(c, 14); text(c, 'post height = speed', RADAR.x + RADAR.w - 16, RADAR.y + 29, DIM, 'right');
  c.save();
  const g0 = c.createRadialGradient(cx, cy / tilt, 0, cx, cy / tilt, R);
  g0.addColorStop(0, 'rgba(120,64,220,.36)'); g0.addColorStop(1, 'rgba(60,28,120,.08)');
  c.save(); c.scale(1, tilt); c.fillStyle = g0; c.beginPath(); c.arc(cx, cy / tilt, R, 0, 7); c.fill();
  // sweep
  const a = g.now * 1.5;
  for (let i = 0; i < 16; i++) {
    c.fillStyle = `rgba(190,130,255,${0.17 * (1 - i / 16)})`;
    c.beginPath(); c.moveTo(cx, cy / tilt); c.arc(cx, cy / tilt, R, a - (i + 1) * 0.05, a - i * 0.05); c.fill();
  }
  c.restore();
  c.strokeStyle = 'rgba(178,120,255,.34)'; c.lineWidth = 1;
  for (const q of [1, 0.75, 0.5, 0.25]) { c.beginPath(); c.ellipse(cx, cy, R * q, R * q * tilt, 0, 0, 7); c.stroke(); }
  c.beginPath();
  for (const [p, q] of [[[-8, 20], [8, 20]], [[0, 0], [0, 40]]]) { c.moveTo(...at(...p)); c.lineTo(...at(...q)); }
  c.stroke();
  for (const t of [...g.targets].sort((p, q) => at(p.x, p.z)[1] - at(q.x, q.z)[1])) {
    if (!t.side || Math.hypot(t.x / 8, (t.z - 20) / 20) > 1) continue;
    const col = COLORS[t.side], [x, y] = at(t.x, t.z), top = y - 14 - Math.min(3, t.speed) * 30;
    c.strokeStyle = col; c.globalAlpha = 0.5; c.lineWidth = 2; c.beginPath();
    for (const h of t.history) if (g.now - h.t < 3) c.lineTo(...at(h.x, h.z));
    c.stroke(); c.globalAlpha = 1;
    c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 5, 2.4, 0, 0, 7); c.fill();
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, top); c.stroke();
    c.beginPath(); c.arc(x, top, 6, 0, 7); c.fill();
  }
  c.restore();
  const n = (s) => g.targets.filter((t) => t.side === s).length;
  mono(c, 17, 700);
  text(c, `A  ${n('A')}`, RADAR.x + 16, RADAR.y + RADAR.h - 14, COLORS.A);
  text(c, `B  ${n('B')}`, RADAR.x + RADAR.w - 16, RADAR.y + RADAR.h - 14, COLORS.B, 'right');
}

function chart(c, g) {
  const r = { x: CHART.x + 58, y: CHART.y + 42, w: CHART.w - 74, h: CHART.h - 56 }, span = 8;
  const max = g.targets.some((t) => t.speed > 3.2) ? 15 : 3;
  mono(c, 17, 700); text(c, 'Speed of every target', CHART.x + 16, CHART.y + 28);
  mono(c, 14); text(c, 'last 8 s', CHART.x + CHART.w - 16, CHART.y + 27, DIM, 'right');
  c.strokeStyle = LINE; c.lineWidth = 1;
  for (const v of [0, max / 2, max]) {
    const y = r.y + r.h - (v / max) * r.h;
    c.beginPath(); c.moveTo(r.x, y); c.lineTo(r.x + r.w, y); c.stroke();
    if (v !== max / 2) text(c, v ? `${v} m/s` : '0', r.x - 6, y + 5, DIM, 'right');
  }
  c.save(); c.beginPath(); c.rect(r.x, r.y - 3, r.w, r.h + 6); c.clip();
  c.lineWidth = 2; c.lineJoin = 'round';
  for (const t of g.targets) {
    if (!t.side) continue;
    c.strokeStyle = COLORS[t.side]; c.globalAlpha = 0.85; c.beginPath();
    for (const h of t.history) c.lineTo(r.x + r.w * (1 - (g.now - h.t) / span), r.y + r.h * (1 - Math.min(max, h.speed) / max));
    c.stroke();
  }
  c.restore();
}

function locks(c, frame, g) {
  mono(c, 17, 700); text(c, 'Closest lock', LOCK.x + 16, LOCK.y + 28);
  ['A', 'B'].forEach((side, i) => {
    const r = { x: LOCK.x + 16 + i * 140, y: LOCK.y + 42, w: 132, h: 108 };
    c.fillStyle = '#0a0612'; c.fillRect(r.x, r.y, r.w, r.h);
    const t = g.targets.filter((q) => q.side === side).sort((p, q) => q.box.h - p.box.h)[0];
    if (t) {
      const b = t.box, bh = b.h * 1.08, bw = (bh * r.w) / r.h, k = frame.width / VIEW.w;
      c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
      const s = r.h / bh, ox = b.x + b.w / 2 - bw / 2, oy = b.y - b.h * 0.04;
      c.drawImage(frame, 0, 0, frame.width, frame.height, r.x - ox * s, r.y - oy * s, (frame.width / k) * s, (frame.height / k) * s);
      c.restore();
      mono(c, 14, 700); c.fillStyle = COLORS[side]; c.fillRect(r.x, r.y, 46, 21);
      text(c, `${side}-${String(t.id).padStart(2, '0')}`, r.x + 6, r.y + 15, '#12061f');
    }
    c.strokeStyle = COLORS[side]; c.lineWidth = 2; c.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  });
}

function clock(c, g) {
  const left = Math.max(0, g.limit - g.elapsed), reveal = g.phase === 'reveal';
  mono(c, 17, 700); text(c, reveal ? 'Rule revealed' : 'Time to guess', CLOCK.x + 16, CLOCK.y + 28);
  display(c, 92);
  text(c, left.toFixed(1), CLOCK.x + 14, CLOCK.y + 122, reveal ? DIM : INK);
  mono(c, 14); text(c, 'Colors follow motion only.', CLOCK.x + 164, CLOCK.y + 84, DIM);
  text(c, 'Looks are never measured.', CLOCK.x + 164, CLOCK.y + 106, DIM);
  c.fillStyle = LINE; c.fillRect(CLOCK.x + 16, CLOCK.y + 140, CLOCK.w - 32, 6);
  c.fillStyle = COLORS.A; c.fillRect(CLOCK.x + 16, CLOCK.y + 140, (CLOCK.w - 32) * (left / g.limit), 6);
}
