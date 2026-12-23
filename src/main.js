import { STAGE, VIEW } from './view.js';
import { Tracker } from './tracker.js';
import { RULES, Sides, toMotion, pickChoices } from './rules.js';
import { DemoScene } from './scene.js';
import { drawStage, OPTION } from './hud.js';
import { loadDetector, detect } from './detector.js';
import { Recorder } from './recorder.js';

const LIMIT = 20;            // seconds per round
const TAIL = 5;              // seconds of reveal kept in a recorded clip
const DEMO_RATE = 1 / 15;    // demo "detector" runs at 15 Hz

const $ = (id) => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d');
const frame = document.createElement('canvas');
frame.width = VIEW.w; frame.height = VIEW.h;
const fctx = frame.getContext('2d');
const query = new URLSearchParams(location.search);
const video = $('video');

const tracker = new Tracker(), recorder = new Recorder(canvas);
let scene = null, net = null, stream = null, fileUrl = null;
let clock = 0, demoAcc = 0, paused = false, lastRule = null, sourceToken = 0;
let sides;
const game = {
  sourceName: 'Demo street', round: 0, score: 0, streak: 0, night: false, recording: false,
  phase: 'play', elapsed: 0, revealAge: 0, limit: LIMIT, guess: null, guessTime: 0,
  answer: null, choices: [], targets: [], now: 0, hover: -1, message: '',
};

function newRound() {
  const wanted = RULES.find((r) => r.id === $('rule').value);
  const pool = RULES.filter((r) => r !== lastRule);
  lastRule = wanted ?? pool[Math.floor(Math.random() * pool.length)];
  Object.assign(game, { answer: lastRule, choices: pickChoices(lastRule, Math.random), round: game.round + 1,
    phase: 'play', elapsed: 0, revealAge: 0, guess: null });
  sides = new Sides(lastRule);
  if (scene) {
    // warm the street up so targets are already locked when the round starts
    scene = new DemoScene(Number(query.get('seed')) || Math.floor(Math.random() * 1e9));
    tracker.reset(); clock = 0; demoAcc = 0;
    for (let i = 0; i < 30; i++) stepDemo(DEMO_RATE);
  }
  game.choices.forEach((r, i) => { const b = $(`opt${i}`); b.textContent = `${i + 1}. ${r.a}`; b.disabled = false; });
  $('next').textContent = 'New round';
  $('status').textContent = `Round ${game.round}. Watch the colors and pick the rule.`;
}

function reveal(guess) {
  if (game.phase !== 'play' || game.message) return;
  game.phase = 'reveal'; game.guess = guess; game.guessTime = game.elapsed; game.revealAge = 0;
  const won = guess === game.answer;
  if (won) { game.streak++; game.score += 100 + Math.round((LIMIT - game.elapsed) * 10); } else game.streak = 0;
  for (let i = 0; i < 4; i++) $(`opt${i}`).disabled = true;
  $('next').textContent = 'Next round';
  $('status').textContent = `${won ? 'Correct' : 'The rule was'}: ${game.answer.a}. The other side: ${game.answer.b}.`;
}

function observe(detections) {
  tracker.update(detections, clock);
  sides.update(toMotion(tracker.ready(clock), clock), clock);
}

function stepDemo(dt) {
  clock += dt; demoAcc += dt; scene.step(dt);
  if (demoAcc >= DEMO_RATE - 1e-6) { demoAcc = 0; observe(scene.detections()); }
}

function tick(dt) {
  if (scene) { stepDemo(dt); scene.draw(fctx); } else if (video.readyState >= 2) {
    clock += dt; drawCover();
  }
  if (!game.message) {
    if (game.phase === 'play') { game.elapsed += dt; if (game.elapsed >= LIMIT) reveal(null); } else game.revealAge += dt;
  }
  if (recorder.active && game.phase === 'reveal' && game.revealAge > TAIL) stopRecording();
  render();
}

function render() {
  game.now = clock;
  game.targets = tracker.tracks.filter((t) => t.confirmed && clock - t.seen < 0.45).map((t) => {
    const s = sides.get(t.id);
    return { ...t, box: tracker.predict(t, clock), side: s?.side, proof: s?.proof,
      flash: s ? Math.max(0, 1 - (clock - s.at) / 0.5) : 0 };
  });
  drawStage(ctx, frame, game);
}

function drawCover() {
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.max(VIEW.w / vw, VIEW.h / vh);
  fctx.drawImage(video, (VIEW.w - vw * s) / 2, (VIEW.h - vh * s) / 2, vw * s, vh * s);
}

// ---- sources ---------------------------------------------------------------
function closeSource() {
  sourceToken++;
  stream?.getTracks().forEach((t) => t.stop()); stream = null;
  video.pause(); video.removeAttribute('src'); video.srcObject = null; video.load();
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = null; scene = null; tracker.reset(); clock = 0; game.message = '';
}

function useDemo() {
  closeSource();
  scene = new DemoScene(1); game.sourceName = 'Demo street';
  newRound();
}

async function useVideo(name, attach) {
  closeSource();
  const token = sourceToken;
  game.sourceName = name.length > 48 ? `${name.slice(0, 45)}...` : name;
  game.message = 'Loading the detector...';
  fctx.clearRect(0, 0, VIEW.w, VIEW.h);
  newRound();
  let stage = 'detector';
  try {
    net = await loadDetector();
    if (token !== sourceToken) return;
    stage = 'video';
    await attach();
    if (token !== sourceToken) return;
    await video.play();
    if (token !== sourceToken) return;
    game.message = '';
    detectLoop(token);
  } catch (e) {
    if (token !== sourceToken) return;
    console.error(e);
    closeSource(); game.sourceName = 'No source';
    game.message = stage === 'detector'
      ? 'Detector did not load. Check your connection.'
      : e.name === 'NotAllowedError' ? 'Camera is blocked. Allow it and try again.' : 'This video could not be opened.';
    $('status').textContent = game.message;
  }
}

async function detectLoop(token) {
  while (token === sourceToken) {
    if (!paused && video.readyState >= 2 && !video.paused) {
      const at = clock, found = await detect(net, frame).catch((e) => { console.error(e); return null; });
      if (token !== sourceToken) return;
      if (found && at > 0) {
        // stamp with the time of the frame, not the time the result arrived
        const live = clock; clock = at; observe(found); clock = live;
      }
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

// ---- controls --------------------------------------------------------------
function stopRecording() {
  recorder.stop(); game.recording = false; $('record').textContent = 'Record clip';
}

$('demo').onclick = useDemo;
$('file').onchange = (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) useVideo(f.name, async () => { fileUrl = URL.createObjectURL(f); video.src = fileUrl; });
};
$('open').onclick = () => $('file').click();
$('camera').onclick = () => useVideo('Camera', async () => {
  const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
  stream = s; video.srcObject = s;
});
$('night').onclick = () => {
  game.night = !game.night; $('night').setAttribute('aria-pressed', game.night);
};
$('next').onclick = newRound;
$('pause').onclick = () => {
  paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause';
  if (fileUrl || stream) paused ? video.pause() : video.play().catch(() => {});
};
$('record').onclick = () => {
  if (recorder.active) return stopRecording();
  newRound(); recorder.start(); game.recording = true; $('record').textContent = 'Stop and save';
};
if (!Recorder.supported) $('record').hidden = true;
for (const r of RULES) $('rule').add(new Option(r.a, r.id));
if (RULES.some((r) => r.id === query.get('rule'))) $('rule').value = query.get('rule');
$('rule').onchange = newRound;

for (let i = 0; i < 4; i++) {
  const b = $(`opt${i}`), o = OPTION(i);
  b.style.cssText = `--x:${o.x / STAGE.w * 100}%;--y:${o.y / STAGE.h * 100}%;--w:${o.w / STAGE.w * 100}%;--h:${o.h / STAGE.h * 100}%`;
  b.onclick = () => reveal(game.choices[i]);
  b.onpointerenter = b.onfocus = () => { game.hover = i; };
  b.onpointerleave = b.onblur = () => { game.hover = -1; };
}
addEventListener('keydown', (e) => {
  if (e.target.matches('select, input') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key >= '1' && e.key <= '4') reveal(game.choices[e.key - 1]);
  else if (e.key === 'n') newRound();
});

// ---- go --------------------------------------------------------------------
await Promise.all(['800 40px Display', '500 16px Mono', '700 16px Mono'].map((f) => document.fonts.load(f))).catch(() => {});
useDemo();
if (query.has('manual')) window.hiddenRule = { tick, game, reveal, night: () => $('night').click() }; // used to render the README media
else {
  let last = performance.now();
  const loop = (t) => {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!paused) tick(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
