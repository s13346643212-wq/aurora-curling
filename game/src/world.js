// Pure curling simulation: stone physics (friction, curl from handle turn,
// sweeping, granite collisions), end scoring with the hammer, and the rival
// skip's shot selection. No DOM here, so the same code drives play, the AI's
// aim solver and the trajectory preview.
import {
  BACK_Y, CURL, FRICTION, HACK_Y, HOG_Y, HOUSE_R, RESTITUTION, SHEET_HALF_WIDTH,
  STONE_R, SWEEP_FRICTION, TEE_Y,
} from './config.js';
import { gauss } from './random.js';

let nextId = 1;
export function createStone(team, x, y, vx = 0, vy = 0, spin = 0) {
  return {
    id: nextId++, team, x, y, vx, vy, spin,
    angle: Math.atan2(vy, vx) || Math.PI / 2,
    handle: spin >= 0 ? 1 : -1,   // which way the handle points, for drawing
    moving: Math.hypot(vx, vy) > 0.001,
    out: false, touched: false, delivered: false,
  };
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const distToButton = (s) => Math.hypot(s.x, s.y - TEE_Y);
export const inHouse = (s) => !s.out && distToButton(s) <= HOUSE_R + STONE_R;

// One physics step. `sweep` is 0..1 brush intensity on the delivered stone:
// it lowers friction and straightens curl, exactly what sweeping is for.
// Returns collision events [{a, b, strength}] for sound and particles.
export function stepStones(stones, dt, delivered, sweep) {
  const events = [];
  const live = stones.filter((s) => !s.out);
  for (const s of live) {
    const sp = speedOf(s);
    if (sp <= 0.001) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
    s.moving = true;
    const ux = s.vx / sp, uy = s.vy / sp;
    const swept = s === delivered ? sweep : 0;
    const friction = FRICTION + (SWEEP_FRICTION - FRICTION) * swept;
    // Curl grows as the stone slows: the famous late break.
    const curlAccel = s.spin * CURL * (1 - 0.55 * swept) * Math.min(1.5, 0.42 / Math.max(sp, 0.25));
    s.vx += (-ux * friction - uy * curlAccel) * dt;
    s.vy += (-uy * friction + ux * curlAccel) * dt;
    if (speedOf(s) <= friction * dt * 1.4 && sp < 0.09) { s.vx = 0; s.vy = 0; s.moving = false; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.9;
    // Off the sheet sideways or through the back: out of play.
    if (Math.abs(s.x) > SHEET_HALF_WIDTH + STONE_R * 0.4 || s.y > BACK_Y + STONE_R || s.y < HACK_Y - 1.2) {
      if (sp > 0.02 || s.delivered) { s.out = true; s.moving = false; s.vx = 0; s.vy = 0; }
    }
  }
  // Granite collisions: equal masses, impulse along the line of centres,
  // a whisper of spin transferred to the struck stone.
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const push = (min - d) / 2 + 0.0005;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along >= 0) continue;
      const impulse = -(1 + RESTITUTION) * along / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      const spinKick = (a.spin - b.spin) * 0.16;
      b.spin = clamp(b.spin + spinKick, -1, 1);
      a.spin = clamp(a.spin - spinKick * 0.5, -1, 1);
      a.touched = b.touched = true;
      a.moving = b.moving = true;
      events.push({ a, b, strength: Math.abs(along) });
    }
  }
  return events;
}

export const anyMoving = (stones) => stones.some((s) => !s.out && speedOf(s) > 0.012);

// A delivered stone that stops short of the hog line without touching
// anything is removed (the hog-line rule), which keeps takeout weight honest.
export function applyHogRule(stone) {
  if (stone && !stone.out && !stone.touched && stone.y < HOG_Y) {
    stone.out = true;
    return true;
  }
  return false;
}

// Score an end: the team owning the closest stone counts every stone of
// theirs that beats the opponent's best. Returns {team, points} or a blank.
export function scoreEnd(stones) {
  const counting = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!counting.length) return { team: -1, points: 0, counting: [] };
  const team = counting[0].team;
  let points = 0;
  for (const s of counting) {
    if (s.team !== team) break;
    points++;
  }
  return { team, points, counting: counting.slice(0, points) };
}

export function shotStone(stones, team = -1) {
  const inPlay = stones.filter((s) => inHouse(s) && (team < 0 || s.team === team));
  inPlay.sort((a, b) => distToButton(a) - distToButton(b));
  return inPlay[0] || null;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Solve a delivery that finishes near (tx, ty): speed from friction over the
// distance, aim offset against the expected curl drift. `weight` > 1 adds
// takeout pace. Returns {angle (from +y axis), speed, spin}.
export function solveShot(tx, ty, spin, weight = 1) {
  const dy = ty - HACK_Y;
  const dist = Math.hypot(tx, dy);
  const speed = Math.sqrt(2 * FRICTION * dist) * weight;
  // Curl drift over the trip, roughly integral of the late-break curve.
  const drift = -spin * 0.46 * (dist / 23) / Math.max(weight, 0.7);
  const angle = Math.atan2(tx - drift, dy);
  return { angle, speed, spin };
}

// Simulate a lone stone for the aim preview (no collisions): dotted path the
// player sees, ending where the stone would stop.
export function previewPath(angle, speed, spin) {
  const ghost = createStone(0, 0, HACK_Y, Math.sin(angle) * speed, Math.cos(angle) * speed, spin);
  const pts = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 90;
  for (let i = 0; i < 90 * 26 && speedOf(ghost) > 0.02 && !ghost.out; i++) {
    stepStones([ghost], dt, null, 0);
    if (i % 14 === 0) pts.push({ x: ghost.x, y: ghost.y });
  }
  pts.push({ x: ghost.x, y: ghost.y, end: true, out: ghost.out });
  return pts;
}

// The rival skip. Reads the house, picks a call — draw, guard, freeze or
// takeout — then delivers with difficulty-scaled error. Returns the shot
// plus a human call name for the banner ("Takeout!", "Draw to the button").
export function planAiShot(stones, team, stonesLeft, hammer, difficulty, random) {
  const mine = shotStone(stones, team);
  const theirs = shotStone(stones, 1 - team);
  const guards = stones.filter((s) => !s.out && s.team === 1 - team && s.y > HOG_Y && s.y < TEE_Y - HOUSE_R);
  const late = stonesLeft <= 2;
  let call, tx, ty, weight = 1;
  const spin = random() < 0.5 ? -0.75 : 0.75;

  if (theirs && (!mine || distToButton(theirs) < distToButton(mine))) {
    // Opponent counts: remove it if it is reachable, else draw around it.
    const covered = guards.some((g) => Math.abs(g.x - theirs.x) < 0.34 && g.y < theirs.y - 0.4);
    if (!covered && (late || random() < difficulty.aggression)) {
      call = 'Takeout!'; tx = theirs.x; ty = theirs.y; weight = 1.32;
    } else if (random() < 0.5) {
      call = 'Draw around'; tx = -theirs.x * 0.7; ty = TEE_Y + 0.25; weight = 1.0;
    } else {
      call = 'Freeze'; tx = theirs.x * 0.92; ty = theirs.y - STONE_R * 2.05; weight = 0.985;
    }
  } else if (mine && stonesLeft > 1) {
    // We count: protect the shot stone with a guard, or add a second counter.
    if (random() < 0.62) {
      call = 'Guard up'; tx = mine.x * 0.85; ty = TEE_Y - HOUSE_R - 1.15; weight = 1.0;
    } else {
      call = 'Draw for two'; tx = -mine.x + (random() - 0.5) * 0.5; ty = TEE_Y + 0.35; weight = 1.0;
    }
  } else if (hammer && late) {
    call = 'Draw to the button'; tx = (random() - 0.5) * 0.3; ty = TEE_Y - 0.1; weight = 1.0;
  } else {
    const spots = [[0, TEE_Y - 0.55], [0.75, TEE_Y + 0.5], [-0.75, TEE_Y + 0.5], [0, TEE_Y + 0.9], [1.05, TEE_Y - 0.4], [-1.05, TEE_Y - 0.4]];
    const [sx, sy] = spots[Math.floor(random() * spots.length)];
    call = stonesLeft === 8 ? 'Opening draw' : 'Draw'; tx = sx; ty = sy; weight = 1.0;
  }

  const solved = solveShot(tx, ty, spin, weight);
  const angle = solved.angle + gauss(random) * difficulty.aimError;
  const speed = solved.speed * (1 + gauss(random) * difficulty.speedError);
  return { call, angle, speed, spin, target: { x: tx, y: ty } };
}
