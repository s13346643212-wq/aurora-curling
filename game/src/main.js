// Aurora Curling — boot, input and the match state machine.
// Flow: title -> aim (mouse/arrows, Q/E curl) -> charge (hold) -> slide
// (hold to sweep) -> settle -> rival skip answers -> ... -> end scoring
// with the hammer -> next end / extra end / match result.
// ?seed=N fixes the rival's luck; ?shot=cover|aim|score stages screenshots.
import { BEST_KEY, DIFFICULTIES, ENDS, FRICTION, STONES_PER_END, TEAMS, TEE_Y } from './config.js';
import { createRandom } from './random.js';
import {
  anyMoving, applyHogRule, createStone, planAiShot, previewPath, scoreEnd,
  shotStone, speedOf, stepStones,
} from './world.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { SHOTS } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

const MIN_SPEED = 1.55, SPEED_RANGE = 2.35;
const speedForPower = (p) => MIN_SPEED + p * SPEED_RANGE;
const DRAW_SPEED = Math.sqrt(2 * FRICTION * TEE_Y);
const DRAW_POWER = (DRAW_SPEED - MIN_SPEED) / SPEED_RANGE;

const state = {
  screen: 'title', phase: 'aim',
  stones: [], delivered: null,
  end: 1, scores: [0, 0], endScores: [null, null, null, null],
  hammer: 0, turnTeam: 1, thrown: [0, 0],
  aimAngle: 0, power: DRAW_POWER, lastPower: 0, drawPower: DRAW_POWER, spin: 0.7,
  sweeping: false, preview: [],
  trail: [], brushTrail: [], particles: [],
  message: '', subMessage: '', messageUntil: 0,
  cameraY: 3.4, countingIds: null, matchNote: '',
  difficulty: 1, difficultyName: DIFFICULTIES[1].name,
  muted: false, best: readBest(),
};
let chargeDir = 1, phaseTime = 0, aiPlan = null, bannerTimer = 0, tickAt = 0;
const keys = new Set();
let mouseDown = false;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function announce(msg) { status.textContent = msg; }
function banner(message, sub = '', seconds = 2.6) {
  state.message = message; state.subMessage = sub;
  bannerTimer = seconds;
  announce(sub ? `${message} ${sub}` : message);
}

function refreshPreview() {
  state.preview = previewPath(state.aimAngle, speedForPower(state.power), state.spin);
}

function startMatch() {
  state.scores = [0, 0];
  state.endScores = [null, null, null, null];
  state.end = 1;
  state.hammer = random() < 0.5 ? 0 : 1;
  state.screen = 'play';
  startEnd();
  banner(state.hammer === 0 ? 'YOU HAVE THE HAMMER' : 'RIVAL HAS THE HAMMER',
    `End 1 of ${ENDS} · ${state.difficultyName} rival · good curling!`, 3);
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.countingIds = null;
  state.delivered = null;
  state.trail = []; state.brushTrail = []; state.particles = [];
  state.turnTeam = 1 - state.hammer;   // hammer team throws last
  beginTurn();
}

function beginTurn() {
  phaseTime = 0;
  state.sweeping = false;
  state.delivered = null;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.power = DRAW_POWER;
    state.cameraY = 3.4;
    refreshPreview();
    if (state.screen === 'play') banner('YOUR SHOT',
      state.thrown[0] === STONES_PER_END - 1 && state.hammer === 0
        ? 'Last stone — the hammer is yours' : 'Aim, hold to charge, release to deliver', 2.2);
  } else {
    state.phase = 'aiwait';
    aiPlan = planAiShot(state.stones, 1, STONES_PER_END - state.thrown[1],
      state.hammer === 1, DIFFICULTIES[state.difficulty], random);
    state.cameraY = state.stones.length ? TEE_Y - 2.4 : 3.4;
    banner(`Rival skip calls: ${aiPlan.call}`, 'Watch the line…', 1.6);
  }
}

function deliver(team, angle, speed, spin) {
  const stone = createStone(team, 0, 0, Math.sin(angle) * speed, Math.cos(angle) * speed, spin);
  stone.delivered = true;
  state.stones.push(stone);
  state.delivered = stone;
  state.thrown[team]++;
  state.phase = 'slide';
  phaseTime = 0;
  state.trail = [{ x: 0, y: 0 }];
  state.brushTrail = [];
  state.countingIds = null;
  audio.release();
  announce(`${TEAMS[team].name} delivers stone ${state.thrown[team]}.`);
}

function finishShot() {
  const stone = state.delivered;
  const hogged = applyHogRule(stone);
  state.sweeping = false;
  audio.slide(0, 0);
  const total = state.thrown[0] + state.thrown[1];
  if (total >= STONES_PER_END * 2) { finishEnd(); return; }
  if (hogged) banner('HOG LINE!', 'Too light — the stone is removed', 2.2);
  else if (stone && stone.out) banner('THROUGH THE HOUSE', 'Too much weight — out the back', 2.2);
  else {
    const shot = shotStone(state.stones);
    banner(shot ? `${TEAMS[shot.team].name} COUNTING` : 'HOUSE STILL EMPTY',
      shot && shot.team === 0 ? 'Nice — protect it with a guard' : 'Answer it with your next stone', 2.0);
  }
  state.turnTeam = 1 - state.turnTeam;
  state.phase = 'settle';
  phaseTime = 0;
  state.cameraY = TEE_Y - 1.8;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.countingIds = new Set(result.counting.map((s) => s.id));
  state.phase = 'endscore';
  phaseTime = 0;
  state.cameraY = TEE_Y - 1.4;
  if (state.end <= ENDS) {
    state.endScores[state.end - 1] = [0, 0];
    if (result.team >= 0) state.endScores[state.end - 1][result.team] = result.points;
  }
  if (result.team >= 0) {
    state.scores[result.team] += result.points;
    state.hammer = 1 - result.team;   // hammer passes to the team that did not score
    banner(result.team === 0 ? `YOU SCORE ${result.points}!` : `RIVAL SCORES ${result.points}`,
      `End ${state.end} · You ${state.scores[0]} — ${state.scores[1]} Rival`, 3.4);
    if (result.team === 0) audio.score(result.points); else audio.concede();
    burst(result.counting[0]);
  } else {
    banner('BLANK END', `No score · hammer stays with ${state.hammer === 0 ? 'you' : 'the rival'}`, 3.2);
  }
}

function afterEnd() {
  const tied = state.scores[0] === state.scores[1];
  if (state.end < ENDS || (state.end === ENDS && tied)) {
    state.end++;
    startEnd();
    banner(state.end > ENDS ? 'EXTRA END!' : `END ${state.end}`,
      state.hammer === 0 ? 'Hammer is yours' : 'Rival has the hammer', 2.6);
    return;
  }
  state.screen = 'matchover';
  state.phase = 'aim';
  const margin = state.scores[0] - state.scores[1];
  state.matchNote = margin > 0
    ? (margin >= 4 ? 'A rout under the aurora. The rival skip tips her cap.' : 'Won on the last stones — championship nerve.')
    : 'So close. Sweep harder, draw tighter, take the rematch.';
  if (margin > state.best) {
    state.best = margin;
    try { window.localStorage.setItem(BEST_KEY, String(margin)); } catch { /* private window */ }
  }
  if (margin > 0) audio.fanfare(); else audio.concede();
  announce(`Match over. You ${state.scores[0]}, rival ${state.scores[1]}.`);
}

function burst(stone) {
  if (!stone) return;
  for (let i = 0; i < 42; i++) {
    const a = random() * Math.PI * 2, v = 0.4 + random() * 1.3;
    state.particles.push({
      x: stone.x, y: stone.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 2 + random() * 3.4, life: 1, color: i % 3 ? '255,209,102' : '140,230,255',
    });
  }
}

function update(dt) {
  phaseTime += dt;
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0 && state.screen === 'play') { state.message = ''; state.subMessage = ''; }
  }
  // Particles always drift.
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= dt * 0.7; p.life -= dt * 0.8;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.screen !== 'play') return;

  if (state.phase === 'aim') {
    if (keys.has('ArrowLeft')) state.aimAngle -= dt * 0.09;
    if (keys.has('ArrowRight')) state.aimAngle += dt * 0.09;
    state.aimAngle = Math.max(-0.15, Math.min(0.15, state.aimAngle));
    if (keys.has('q')) state.spin = Math.max(-1, state.spin - dt * 1.8);
    if (keys.has('e')) state.spin = Math.min(1, state.spin + dt * 1.8);
    refreshPreview();
  } else if (state.phase === 'charge') {
    state.power += chargeDir * dt * 0.78;
    if (state.power >= 1) { state.power = 1; chargeDir = -1; }
    if (state.power <= 0.02) { state.power = 0.02; chargeDir = 1; }
    if (phaseTime - tickAt > 0.14) { tickAt = phaseTime; audio.chargeTick(state.power); }
    refreshPreview();
  } else if (state.phase === 'aiwait') {
    if (phaseTime > 1.25) deliver(1, aiPlan.angle, aiPlan.speed, aiPlan.spin);
  } else if (state.phase === 'slide') {
    const stone = state.delivered;
    // Player sweeps by holding; the rival's sweepers work when the stone
    // is dying short of its target.
    let sweep = 0;
    if (stone.team === 0) {
      sweep = (mouseDown || keys.has(' ') || keys.has('s')) && speedOf(stone) > 0.06 ? 1 : 0;
    } else if (aiPlan && speedOf(stone) < 1.25 && stone.y < aiPlan.target.y - 0.4 && !stone.touched) {
      sweep = 0.85;
    }
    state.sweeping = sweep > 0;
    const steps = Math.max(1, Math.round(dt * 240));
    const sdt = dt * 2.35 / steps;   // SIM_SPEED, substepped for clean collisions
    for (let i = 0; i < steps; i++) {
      const events = stepStones(state.stones, sdt, stone, sweep);
      for (const ev of events) {
        audio.clack(ev.strength);
        for (let k = 0; k < 7; k++) {
          state.particles.push({
            x: (ev.a.x + ev.b.x) / 2, y: (ev.a.y + ev.b.y) / 2,
            vx: (random() - 0.5) * 1.6, vy: (random() - 0.5) * 1.6,
            r: 1.6 + random() * 2.4, life: 0.8, color: '235,248,255',
          });
        }
      }
    }
    if (!stone.out) {
      state.trail.push({ x: stone.x, y: stone.y });
      if (state.trail.length > 240) state.trail.shift();
      if (state.sweeping) {
        const sp = speedOf(stone) || 1;
        state.brushTrail.push({
          x: stone.x + (stone.vx / sp) * 0.45, y: stone.y + (stone.vy / sp) * 0.45,
        });
        if (state.brushTrail.length > 200) state.brushTrail.shift();
        if (random() < 0.7) {
          state.particles.push({
            x: stone.x + (random() - 0.5) * 0.5, y: stone.y + 0.45,
            vx: (random() - 0.5) * 0.8, vy: random() * 0.5,
            r: 1.4 + random() * 2, life: 0.55, color: '190,235,255',
          });
        }
      }
      state.cameraY += (Math.max(3.4, Math.min(TEE_Y - 1.1, stone.y + 1.6)) - state.cameraY) * Math.min(1, dt * 3.2);
    }
    const fastest = Math.max(0, ...state.stones.filter((s) => !s.out).map(speedOf));
    audio.slide(fastest, sweep);
    if (phaseTime > 0.7 && !anyMoving(state.stones)) finishShot();
  } else if (state.phase === 'settle') {
    if (phaseTime > 1.15) beginTurn();
  } else if (state.phase === 'endscore') {
    if (phaseTime > 3.4) afterEnd();
  }
}

// ---- Input ----
function sheetGeometry() {
  const scale = Math.min(renderer.height / 8.8, renderer.width / 13.6);
  return { scale, cx: renderer.width * 0.5 };
}
canvas.addEventListener('pointermove', (e) => {
  if (state.screen !== 'play' || (state.phase !== 'aim' && state.phase !== 'charge')) return;
  const { scale, cx } = sheetGeometry();
  const targetX = Math.max(-2.6, Math.min(2.6, (e.clientX - cx) / scale));
  state.aimAngle = Math.atan2(targetX, TEE_Y);
});
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  mouseDown = true;
  canvas.setPointerCapture(e.pointerId);
  if (state.screen === 'title' || state.screen === 'matchover') { startMatch(); return; }
  if (state.screen === 'pause') { state.screen = 'play'; return; }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    state.phase = 'charge'; phaseTime = 0; tickAt = 0;
    state.power = 0.02; chargeDir = 1;
  }
});
canvas.addEventListener('pointerup', () => {
  mouseDown = false;
  if (state.screen === 'play' && state.phase === 'charge') {
    state.lastPower = state.power;
    deliver(0, state.aimAngle, speedForPower(state.power), state.spin);
  }
});
canvas.addEventListener('pointercancel', () => { mouseDown = false; });

window.addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k === ' ' ? ' ' : k);
  audio.unlock();
  if (k === 'm') { state.muted = audio.toggleMute(); return; }
  if (state.screen === 'title') {
    if (k === '1' || k === '2' || k === '3') {
      state.difficulty = Number(k) - 1;
      state.difficultyName = DIFFICULTIES[state.difficulty].name;
      audio.click();
    }
    if (k === 'Enter' || k === ' ') startMatch();
    return;
  }
  if (state.screen === 'matchover') {
    if (k === 'Enter' || k === ' ' || k === 'r') startMatch();
    return;
  }
  if (k === 'p' || k === 'Escape') {
    state.screen = state.screen === 'pause' ? 'play' : 'pause';
    return;
  }
  if (state.screen === 'pause') return;
  if (k === 'r') { startMatch(); return; }
  if (k === 'q') state.spin = Math.max(-1, state.spin - 0.25);
  if (k === 'e') state.spin = Math.min(1, state.spin + 0.25);
  if (k === ' ' && state.phase === 'aim' && state.turnTeam === 0) {
    state.phase = 'charge'; phaseTime = 0; tickAt = 0;
    state.power = 0.02; chargeDir = 1;
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  keys.delete(k === ' ' ? ' ' : k);
  if (e.key === ' ' && state.screen === 'play' && state.phase === 'charge') {
    state.lastPower = state.power;
    deliver(0, state.aimAngle, speedForPower(state.power), state.spin);
  }
});

// ---- Staged screenshots ----
function stageShot(name) {
  const scene = SHOTS[name];
  if (!scene) return false;
  state.screen = 'play';
  Object.assign(state, {
    end: scene.end, hammer: scene.hammer, scores: [...scene.scores],
    thrown: [...scene.thrown], turnTeam: scene.turnTeam,
    endScores: scene.endScores.map((e) => (e ? [...e] : null)),
    cameraY: scene.cameraY, phase: scene.phase, sweeping: scene.sweeping,
    spin: scene.spin, message: scene.message, subMessage: scene.subMessage,
    aimAngle: scene.aimAngle ?? 0, power: scene.power ?? DRAW_POWER,
    lastPower: scene.power ?? DRAW_POWER,
  });
  state.stones = scene.stones.map(([team, x, y, vx, vy, spin]) => {
    const s = createStone(team, x, y, vx, vy, spin);
    s.delivered = true; s.touched = true;
    return s;
  });
  state.delivered = scene.deliveredIndex >= 0 ? state.stones[scene.deliveredIndex] : null;
  if (state.delivered) {
    const d = state.delivered;
    state.trail = [];
    for (let i = 0; i <= 26; i++) {
      const f = i / 26;
      state.trail.push({ x: d.x * f + Math.sin(f * 2.4) * 0.14 * (1 - f), y: d.y * f });
    }
  }
  if (scene.brushFrom) {
    const [fx, fy] = scene.brushFrom;
    const [tx, ty] = scene.brushTo ?? [state.delivered.x, state.delivered.y + 0.45];
    state.brushTrail = [];
    for (let i = 0; i <= 30; i++) {
      const f = i / 30;
      state.brushTrail.push({
        x: fx + (tx - fx) * f + Math.sin(f * 9) * 0.05,
        y: fy + (ty - fy) * f,
      });
    }
  }
  if (scene.counting) state.countingIds = new Set(scene.counting.map((i) => state.stones[i].id));
  refreshPreview();
  bannerTimer = 999;
  let painted = 0;
  const paint = () => {
    renderer.draw(state, 2.4);
    if (++painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
  return true;
}

const shot = params.get('shot');
if (!shot || !stageShot(shot)) {
  // Title scene: a dressed house behind the overlay.
  state.stones = [
    createStone(0, -0.3, TEE_Y + 0.25), createStone(1, 0.45, TEE_Y - 0.5),
    createStone(0, 0.95, TEE_Y + 0.8), createStone(1, -1.1, TEE_Y - 0.4),
    createStone(1, 0.1, TEE_Y - 2.6),
  ];
  state.cameraY = TEE_Y - 2.2;
  state.turnTeam = 0;
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.draw(state, now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
