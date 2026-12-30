// Canvas renderer: a floodlit arena under aurora light, the sheet seen from
// above with a camera that follows the stone, glossy granite with coloured
// handles, brush trails and sweepers, plus the full broadcast HUD — end,
// hammer, scoreboard, stones remaining, power and curl gauges, minimap.
import {
  BACK_Y, ENDS, HACK_Y, HOG_Y, HOUSE_R, SHEET_HALF_WIDTH, STONE_R,
  STONES_PER_END, TEAMS, TEE_Y,
} from './config.js';
import { distToButton, inHouse } from './world.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 800, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // World -> screen for the main sheet camera.
  function view(state) {
    const scale = Math.min(H / 8.8, W / 13.6);
    return { scale, cx: W * 0.5, cy: H * 0.52, camY: state.cameraY };
  }
  const sx = (v, x) => v.cx + x * v.scale;
  const sy = (v, y) => v.cy - (y - v.camY) * v.scale;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x, y, w, h, alpha = 0.72) {
    rr(x, y, w, h, 16);
    ctx.fillStyle = `rgba(8,20,38,${alpha})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  function text(str, x, y, size, color = '#eaf4ff', align = 'left', weight = 600, spacing = 0) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (spacing) {
      // Manual letter-spacing for broadcast-style labels.
      let total = 0;
      for (const ch of str) total += ctx.measureText(ch).width + spacing;
      let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
      ctx.textAlign = 'left';
      for (const ch of str) { ctx.fillText(ch, px, y); px += ctx.measureText(ch).width + spacing; }
      return;
    }
    ctx.fillText(str, x, y);
  }

  function drawArena(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1830'); g.addColorStop(0.55, '#07111f'); g.addColorStop(1, '#040a16');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Aurora ribbons drifting over the arena roof.
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const y = 26 + band * 30 + Math.sin(x * 0.004 + t * 0.35 + band * 1.7) * 20 + Math.sin(x * 0.011 - t * 0.22) * 8;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      const ag = ctx.createLinearGradient(0, 0, W, 0);
      ag.addColorStop(0, 'rgba(64,255,190,0)');
      ag.addColorStop(0.35, `rgba(64,255,190,${0.16 - band * 0.04})`);
      ag.addColorStop(0.65, `rgba(120,140,255,${0.14 - band * 0.03})`);
      ag.addColorStop(1, 'rgba(255,110,220,0)');
      ctx.strokeStyle = ag;
      ctx.lineWidth = 26 - band * 6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    // Crowd: two banks of dim dots with phone-light sparkles.
    for (const side of [0, 1]) {
      const x0 = side ? W - 66 : 8;
      for (let row = 0; row < 26; row++) {
        for (let col = 0; col < 4; col++) {
          const px = x0 + col * 15 + ((row * 7 + col * 13) % 5);
          const py = 120 + row * ((H - 190) / 26) + Math.sin(t * 2 + row + col) * 1.2;
          const sparkle = ((row * 31 + col * 17 + Math.floor(t * 2)) % 23) === 0;
          ctx.fillStyle = sparkle ? 'rgba(255,255,220,0.95)' : `rgba(${90 + ((row * 13) % 60)},${110 + ((col * 29) % 50)},170,0.5)`;
          ctx.beginPath(); ctx.arc(px, py, sparkle ? 2.2 : 3.1, 0, 7); ctx.fill();
        }
      }
    }
  }

  function drawSheet(v, state) {
    const left = sx(v, -SHEET_HALF_WIDTH), right = sx(v, SHEET_HALF_WIDTH);
    const top = sy(v, BACK_Y + 1.5), bottom = sy(v, HACK_Y - 2.2);
    ctx.save();
    rr(left - 14, -30, right - left + 28, H + 60, 26);
    ctx.fillStyle = '#123a5e'; ctx.fill();           // boards
    rr(left, -30, right - left, H + 60, 18);
    const ice = ctx.createLinearGradient(left, 0, right, 0);
    ice.addColorStop(0, '#cfe6f7'); ice.addColorStop(0.5, '#eef7ff'); ice.addColorStop(1, '#c9e2f5');
    ctx.fillStyle = ice; ctx.fill();
    ctx.clip();
    // Pebble and skate scratches, deterministic in world space.
    ctx.strokeStyle = 'rgba(120,170,215,0.20)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 130; i++) {
      const wy = ((i * 37.31) % 30) - 2;
      const wx = ((i * 1.618) % 4.6) - 2.3;
      const px = sx(v, wx), py = sy(v, wy);
      if (py < -20 || py > H + 20) continue;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ((i % 7) - 3) * 7, py + 26 + (i % 5) * 9); ctx.stroke();
    }
    // Centre line and side lines.
    ctx.strokeStyle = 'rgba(30,90,160,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx(v, 0), top); ctx.lineTo(sx(v, 0), bottom); ctx.stroke();
    // House rings: 12ft blue, 8ft white, 4ft red, button white.
    const hx = sx(v, 0), hy = sy(v, TEE_Y);
    const rings = [[HOUSE_R, '#2b6cb0'], [1.22, '#f4f9ff'], [0.61, '#d63a4a'], [0.15, '#f4f9ff']];
    for (const [r, c] of rings) {
      ctx.beginPath(); ctx.arc(hx, hy, r * v.scale, 0, 7);
      ctx.fillStyle = c; ctx.fill();
      ctx.strokeStyle = 'rgba(20,60,110,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // Tee, back and hog lines; hack footholds.
    const line = (y, color, wdt) => {
      ctx.strokeStyle = color; ctx.lineWidth = wdt;
      ctx.beginPath(); ctx.moveTo(left, sy(v, y)); ctx.lineTo(right, sy(v, y)); ctx.stroke();
    };
    line(TEE_Y, 'rgba(20,60,110,0.55)', 2.4);
    line(BACK_Y, 'rgba(20,60,110,0.8)', 3.4);
    line(HOG_Y, 'rgba(214,58,74,0.85)', 5);
    text('HOG LINE', left + 10, sy(v, HOG_Y) - 13, 12, 'rgba(160,40,55,0.9)', 'left', 800, 2);
    for (const sgn of [-1, 1]) {
      rr(sx(v, sgn * 0.22) - 11, sy(v, HACK_Y) - 5, 22, 10, 4);
      ctx.fillStyle = '#274b73'; ctx.fill();
    }
    // Distance ticks and a centre-ice logo so the long sheet reads at a glance.
    for (let d = 4; d <= 20; d += 4) {
      const py = sy(v, d);
      if (py < -10 || py > H + 10) continue;
      ctx.strokeStyle = 'rgba(30,90,160,0.22)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(left + 26, py); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(right - 26, py); ctx.lineTo(right, py); ctx.stroke();
      text(`${d}m`, left + 34, py, 11, 'rgba(30,90,160,0.55)', 'left', 700);
    }
    ctx.save();
    ctx.translate(sx(v, 0), sy(v, 9.5));
    ctx.rotate(-Math.PI / 2);
    text('AURORA CURLING', 0, 0, 30, 'rgba(30,100,170,0.16)', 'center', 900, 8);
    ctx.restore();
    // Free-guard-zone tint between hog line and house.
    ctx.fillStyle = 'rgba(70,160,255,0.07)';
    ctx.fillRect(left, sy(v, TEE_Y - HOUSE_R), right - left, sy(v, HOG_Y) - sy(v, TEE_Y - HOUSE_R));
    ctx.restore();
    // Floodlight sheen.
    const sheen = ctx.createRadialGradient(v.cx, H * 0.3, 60, v.cx, H * 0.3, H * 0.85);
    sheen.addColorStop(0, 'rgba(255,255,255,0.13)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen; ctx.fillRect(left, 0, right - left, H);
  }

  function drawStone(v, s, state, t) {
    const x = sx(v, s.x), y = sy(v, s.y), r = STONE_R * v.scale;
    const team = TEAMS[s.team];
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x + 3, y + r * 0.42, r * 1.02, r * 0.5, 0, 0, 7);
    ctx.fillStyle = 'rgba(15,45,80,0.30)'; ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
    g.addColorStop(0, '#fdfefe'); g.addColorStop(0.45, '#c8d3dc'); g.addColorStop(0.82, '#7e8b96'); g.addColorStop(1, '#55626d');
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(35,50,65,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    // Running band.
    ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, 7);
    ctx.strokeStyle = 'rgba(70,90,105,0.55)'; ctx.lineWidth = r * 0.16; ctx.stroke();
    // Coloured handle: a bridge across the top with a grip knob.
    const a = -s.angle + Math.PI / 2 + s.handle * 0.5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    rr(-r * 0.78, -r * 0.30, r * 1.56, r * 0.60, r * 0.3);
    const hg = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3);
    hg.addColorStop(0, team.light); hg.addColorStop(0.5, team.color); hg.addColorStop(1, team.dark);
    ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 0.52, 0, r * 0.30, 0, 7);
    ctx.fillStyle = team.dark; ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.44, -r * 0.1, r * 0.11, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    ctx.restore();
    // Counting stones pulse with a gold ring once the end is scored.
    if (state.countingIds && state.countingIds.has(s.id)) {
      ctx.beginPath(); ctx.arc(x, y, r + 5 + Math.sin(t * 4) * 1.6, 0, 7);
      ctx.strokeStyle = 'rgba(255,205,60,0.95)'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    if (state.delivered === s && state.phase === 'slide') {
      ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.restore();
  }

  function drawTrails(v, state) {
    // Stone trail.
    if (state.trail.length > 1) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < state.trail.length; i++) {
        const p0 = state.trail[i - 1], p1 = state.trail[i];
        ctx.beginPath();
        ctx.moveTo(sx(v, p0.x), sy(v, p0.y)); ctx.lineTo(sx(v, p1.x), sy(v, p1.y));
        ctx.strokeStyle = `rgba(255,255,255,${0.05 + 0.30 * (i / state.trail.length)})`;
        ctx.lineWidth = STONE_R * 2 * v.scale * 0.82;
        ctx.stroke();
      }
      ctx.restore();
    }
    // Brush trail: the polished path the sweepers leave ahead of the stone.
    if (state.brushTrail.length > 1) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < state.brushTrail.length; i++) {
        const p0 = state.brushTrail[i - 1], p1 = state.brushTrail[i];
        const fade = i / state.brushTrail.length;
        ctx.beginPath();
        ctx.moveTo(sx(v, p0.x), sy(v, p0.y)); ctx.lineTo(sx(v, p1.x), sy(v, p1.y));
        ctx.strokeStyle = `rgba(120,220,255,${0.10 + 0.42 * fade})`;
        ctx.lineWidth = 30 * fade + 6;
        ctx.stroke();
        // Bristle streaks.
        ctx.strokeStyle = `rgba(255,255,255,${0.35 * fade})`;
        ctx.lineWidth = 1.6;
        for (const off of [-11, -4, 4, 11]) {
          ctx.beginPath();
          ctx.moveTo(sx(v, p0.x) + off, sy(v, p0.y)); ctx.lineTo(sx(v, p1.x) + off, sy(v, p1.y));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawSweepers(v, state, t) {
    const s = state.delivered;
    if (!s || state.phase !== 'slide' || s.out) return;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp < 0.05) return;
    const ux = s.vx / sp, uy = s.vy / sp;
    const team = TEAMS[s.team];
    for (const side of [-1, 1]) {
      // Sweeper skates just ahead-side of the stone, brush working the ice.
      const bx = s.x + ux * 0.42 - uy * side * 0.34;
      const by = s.y + uy * 0.42 + ux * side * 0.34;
      const px = sx(v, bx), py = sy(v, by);
      const work = state.sweeping ? Math.sin(t * 26 + side) * 9 : Math.sin(t * 6 + side) * 2.5;
      ctx.save(); ctx.translate(px, py);
      ctx.beginPath(); ctx.ellipse(2, 16, 15, 6, 0, 0, 7);
      ctx.fillStyle = 'rgba(15,45,80,0.28)'; ctx.fill();
      // Legs in stride.
      ctx.strokeStyle = '#1b2c44'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-7 + work * 0.3, 17); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(8 - work * 0.3, 16); ctx.stroke();
      // Team jacket torso, leaning into the brush.
      rr(-9, -17, 18, 21, 7);
      const jg = ctx.createLinearGradient(0, -17, 0, 4);
      jg.addColorStop(0, team.light); jg.addColorStop(1, team.dark);
      ctx.fillStyle = jg; ctx.fill();
      // Head with team cap.
      ctx.beginPath(); ctx.arc(0, -23, 7.5, 0, 7); ctx.fillStyle = '#f2c49b'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -25.5, 7.6, Math.PI, 0); ctx.fillStyle = team.color; ctx.fill();
      // Arms down to the brush head, which scrubs side to side.
      ctx.strokeStyle = team.dark; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(work * 0.7, 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -10); ctx.lineTo(work * 0.7 + 4, 12); ctx.stroke();
      rr(work * 0.7 - 11, 11, 26, 7, 3);
      ctx.fillStyle = state.sweeping ? '#ffe08a' : '#d8b25e'; ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,10,0.7)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
  }

  function drawPreview(v, state) {
    if (state.phase !== 'aim' && state.phase !== 'charge') return;
    const pts = state.preview;
    if (!pts || pts.length < 2) return;
    ctx.save();
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const x = sx(v, p.x), y = sy(v, p.y);
      if (y < -10 || y > H + 10) continue;
      const fade = 1 - i / pts.length;
      ctx.beginPath(); ctx.arc(x, y, p.end ? 11 : 4.6, 0, 7);
      ctx.fillStyle = p.end
        ? (p.out ? 'rgba(230,57,70,0.85)' : 'rgba(46,204,113,0.9)')
        : `rgba(255,180,40,${0.45 + fade * 0.55})`;
      ctx.fill();
      if (p.end) {
        ctx.beginPath(); ctx.arc(x, y, 17, 0, 7);
        ctx.strokeStyle = p.out ? 'rgba(230,57,70,0.8)' : 'rgba(46,204,113,0.8)';
        ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // Aim arrow from the hack.
    const hx = sx(v, 0), hy = sy(v, HACK_Y);
    const ax = hx + Math.sin(state.aimAngle) * 92, ay = hy - Math.cos(state.aimAngle) * 92;
    ctx.beginPath(); ctx.moveTo(hx, hy - 14); ctx.lineTo(ax, ay);
    ctx.strokeStyle = 'rgba(255,209,102,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - Math.sin(state.aimAngle - 0.42) * 15, ay + Math.cos(state.aimAngle - 0.42) * 15);
    ctx.lineTo(ax - Math.sin(state.aimAngle + 0.42) * 15, ay + Math.cos(state.aimAngle + 0.42) * 15);
    ctx.closePath(); ctx.fillStyle = '#ffd166'; ctx.fill();
    ctx.restore();
  }

  function drawParticles(v, state) {
    for (const p of state.particles) {
      const x = sx(v, p.x), y = sy(v, p.y);
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, 7);
      ctx.fillStyle = `rgba(${p.color},${Math.max(0, p.life)})`;
      ctx.fill();
    }
  }

  function stoneIcon(x, y, r, team, dim) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = dim ? 'rgba(120,140,160,0.35)' : '#dfe7ee'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    rr(x - r * 0.72, y - r * 0.28, r * 1.44, r * 0.56, r * 0.28);
    ctx.fillStyle = dim ? 'rgba(120,140,160,0.4)' : TEAMS[team].color; ctx.fill();
  }

  function drawLeftHud(state) {
    const x = 78, w = 196;
    panel(x, 96, w, 196);
    text('AURORA', x + w / 2, 126, 27, '#bfe9ff', 'center', 900, 4);
    text('CURLING', x + w / 2, 154, 27, '#ffffff', 'center', 900, 4);
    text('SWEEP THE HOUSE', x + w / 2, 180, 11, '#8fd8ff', 'center', 700, 2.4);
    const endLabel = state.end > ENDS ? `EXTRA END` : `END ${state.end} / ${ENDS}`;
    text(endLabel, x + w / 2, 212, 19, '#ffd166', 'center', 900, 2);
    // Hammer indicator.
    const hammerTeam = TEAMS[state.hammer];
    text('🔨 HAMMER', x + w / 2 - 26, 240, 13, '#cfe6ff', 'center', 700, 1);
    stoneIcon(x + w / 2 + 52, 240, 10, state.hammer, false);
    text(state.hammer === 0 ? 'yours' : 'rival\'s', x + w / 2 + 52, 262, 11, hammerTeam.light, 'center', 600);

    panel(x, 308, w, 148);
    const turn = state.phase === 'slide' || state.phase === 'settle'
      ? (state.delivered ? state.delivered.team : state.turnTeam) : state.turnTeam;
    text(state.screen === 'title' ? 'READY?' : state.phase === 'endscore' ? 'END COMPLETE' : turn === 0 ? 'YOUR SHOT' : 'RIVAL SHOT',
      x + w / 2, 334, 17, TEAMS[turn].light, 'center', 900, 1.6);
    for (let team = 0; team < 2; team++) {
      const y = 368 + team * 40;
      text(TEAMS[team].short, x + 16, y, 13, TEAMS[team].light, 'left', 900);
      for (let i = 0; i < STONES_PER_END; i++) {
        stoneIcon(x + 62 + i * 16.5, y, 7, team, i < state.thrown[team]);
      }
    }
    text(`Stone ${Math.min(STONES_PER_END, state.thrown[state.turnTeam] + 1)} of ${STONES_PER_END}`,
      x + w / 2, 438, 12, '#9fc3e8', 'center', 600);

    // Power gauge.
    panel(x, 472, w, 118);
    text('POWER', x + 16, 494, 12, '#9fc3e8', 'left', 800, 2);
    const pw = state.phase === 'charge' ? state.power : state.lastPower;
    rr(x + 16, 508, w - 32, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    if (pw > 0) {
      const pg = ctx.createLinearGradient(x + 16, 0, x + w - 16, 0);
      pg.addColorStop(0, '#2ecc71'); pg.addColorStop(0.62, '#ffd166'); pg.addColorStop(1, '#e63946');
      rr(x + 16, 508, (w - 32) * Math.min(1, pw), 16, 8);
      ctx.fillStyle = pg; ctx.fill();
    }
    // Draw-weight marker: the power that stops on the button.
    const drawMark = x + 16 + (w - 32) * state.drawPower;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(drawMark, 504); ctx.lineTo(drawMark, 528); ctx.stroke();
    text('draw', drawMark, 540, 10, '#ffffff', 'center', 700);
    // Curl selector.
    text('CURL', x + 16, 562, 12, '#9fc3e8', 'left', 800, 2);
    const cx0 = x + 78, cx1 = x + w - 22;
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx0, 562); ctx.lineTo(cx1, 562); ctx.stroke();
    const knob = cx0 + (cx1 - cx0) * (state.spin + 1) / 2;
    ctx.beginPath(); ctx.arc(knob, 562, 8, 0, 7);
    ctx.fillStyle = '#ffd166'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    text('Q', cx0 - 12, 562, 11, '#9fc3e8', 'center', 800);
    text('E', cx1 + 12, 562, 11, '#9fc3e8', 'center', 800);

    panel(x, 606, w, 128, 0.55);
    const hints = [
      'Mouse / ← →  aim',
      'Hold + release  deliver',
      'Hold while sliding  sweep!',
      'Q / E  curl · P pause · M mute',
    ];
    hints.forEach((h, i) => text(h, x + 16, 632 + i * 24, 12.5, '#b9d6f2', 'left', 600));
  }

  function drawRightHud(state) {
    const x = W - 274, w = 196;
    // Scoreboard.
    panel(x, 96, w, 196);
    text('SCOREBOARD', x + w / 2, 122, 13, '#9fc3e8', 'center', 900, 2.4);
    const colW = 30, x0 = x + 58;
    for (let e = 0; e < ENDS; e++) {
      text(String(e + 1), x0 + e * colW, 148, 12, e + 1 === state.end ? '#ffd166' : '#7fa6c9', 'center', 800);
    }
    text('TOT', x0 + ENDS * colW + 6, 148, 12, '#ffffff', 'center', 900);
    for (let team = 0; team < 2; team++) {
      const y = 182 + team * 44;
      stoneIcon(x + 24, y, 11, team, false);
      text(TEAMS[team].short, x + 24, y + 24, 10, TEAMS[team].light, 'center', 900);
      for (let e = 0; e < ENDS; e++) {
        const val = state.endScores[e] ? state.endScores[e][team] : null;
        text(val === null ? '·' : String(val), x0 + e * colW, y, 19,
          val ? '#ffffff' : '#5f7f9f', 'center', 800);
      }
      rr(x0 + ENDS * colW - 13, y - 17, 38, 34, 9);
      ctx.fillStyle = TEAMS[team].color; ctx.fill();
      text(String(state.scores[team]), x0 + ENDS * colW + 6, y + 1, 21, '#ffffff', 'center', 900);
    }
    const diff = state.scores[0] - state.scores[1];
    text(diff === 0 ? 'All square' : diff > 0 ? `You lead by ${diff}` : `Rival leads by ${-diff}`,
      x + w / 2, 272, 13, '#cfe6ff', 'center', 700);

    // Minimap: the whole sheet, house at top.
    panel(x, 308, w, 282);
    text('THE SHEET', x + w / 2, 332, 12, '#9fc3e8', 'center', 900, 2.4);
    const mx = x + w / 2, my0 = 352, my1 = 546;
    const mScaleY = (my1 - my0) / (BACK_Y + 2.4);
    const mScaleX = 30;
    const mY = (wy) => my1 - (wy + 1.2) * mScaleY;
    rr(mx - SHEET_HALF_WIDTH * mScaleX, my0, SHEET_HALF_WIDTH * 2 * mScaleX, my1 - my0, 8);
    ctx.fillStyle = '#dceefb'; ctx.fill();
    ctx.strokeStyle = 'rgba(20,60,110,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    for (const [r, c] of [[HOUSE_R, '#2b6cb0'], [1.22, '#f4f9ff'], [0.61, '#d63a4a'], [0.15, '#f4f9ff']]) {
      ctx.beginPath(); ctx.ellipse(mx, mY(TEE_Y), r * mScaleX, r * mScaleY, 0, 0, 7);
      ctx.fillStyle = c; ctx.fill();
    }
    ctx.strokeStyle = 'rgba(214,58,74,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(mx - SHEET_HALF_WIDTH * mScaleX, mY(HOG_Y));
    ctx.lineTo(mx + SHEET_HALF_WIDTH * mScaleX, mY(HOG_Y));
    ctx.stroke();
    for (const s of state.stones) {
      if (s.out) continue;
      ctx.beginPath(); ctx.arc(mx + s.x * mScaleX, mY(s.y), 4.6, 0, 7);
      ctx.fillStyle = TEAMS[s.team].color; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.1; ctx.stroke();
    }
    // Camera window on the minimap.
    ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 1.6;
    rr(mx - SHEET_HALF_WIDTH * mScaleX - 3, mY(state.cameraY + 4.4),
      SHEET_HALF_WIDTH * 2 * mScaleX + 6, 8.8 * mScaleY, 6);
    ctx.stroke();
    // Who is counting right now.
    const shot = state.stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b))[0];
    text(shot ? `${TEAMS[shot.team].name} counting` : 'House is empty',
      x + w / 2, 570, 12.5, shot ? TEAMS[shot.team].light : '#9fc3e8', 'center', 800);

    panel(x, 606, w, 128, 0.55);
    text('RIVAL SKIP', x + 16, 630, 11, '#9fc3e8', 'left', 900, 2);
    text(state.difficultyName, x + 16, 654, 17, '#ffd166', 'left', 900, 1.4);
    text(state.muted ? 'Sound off (M)' : 'Sound on (M)', x + 16, 682, 12.5, '#b9d6f2', 'left', 600);
    text(state.best ? `Best margin: +${state.best}` : 'Win by more to set a record',
      x + 16, 708, 12.5, '#b9d6f2', 'left', 600);
  }

  function drawBanner(state) {
    if (!state.message) return;
    const w = Math.min(560, W * 0.44);
    panel(W / 2 - w / 2, 22, w, state.subMessage ? 74 : 54, 0.82);
    text(state.message, W / 2, state.subMessage ? 48 : 49, 23, '#ffffff', 'center', 900, 0.6);
    if (state.subMessage) text(state.subMessage, W / 2, 76, 14, '#a8d4f5', 'center', 600);
  }

  function drawOverlay(state, t) {
    if (state.screen === 'play') return;
    ctx.fillStyle = 'rgba(4,10,22,0.55)';
    ctx.fillRect(0, 0, W, H);
    const w = Math.min(620, W * 0.52), h = state.screen === 'title' ? 430 : 330;
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    panel(x, y, w, h, 0.92);
    if (state.screen === 'title') {
      text('AURORA CURLING', W / 2, y + 58, 44, '#ffffff', 'center', 900, 3);
      text('SWEEP THE HOUSE', W / 2, y + 98, 16, '#8fd8ff', 'center', 800, 5);
      const lines = [
        'Four ends against the rival skip. Eight stones each,',
        'hammer to the team that did not score. Closest stone',
        'to the button counts — every stone that beats theirs.',
        '',
        'Aim with mouse or ← → · hold to charge, release to deliver',
        'Q / E sets the curl · hold while it slides to SWEEP',
        'Sweeping carries the stone farther and straightens it.',
      ];
      lines.forEach((l, i) => text(l, W / 2, y + 140 + i * 25, 15.5, '#cfe6ff', 'center', 600));
      const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
      ctx.save(); ctx.globalAlpha = pulse;
      text('CLICK OR PRESS ENTER TO PLAY', W / 2, y + h - 78, 19, '#ffd166', 'center', 900, 1.6);
      ctx.restore();
      text(`Rival: ${state.difficultyName}   (1 Club · 2 Pro · 3 Olympic)`,
        W / 2, y + h - 42, 14, '#9fc3e8', 'center', 700);
    } else if (state.screen === 'pause') {
      text('PAUSED', W / 2, y + 90, 40, '#ffffff', 'center', 900, 4);
      text('P or click to resume · R to restart the match', W / 2, y + 150, 16, '#cfe6ff', 'center', 600);
      text(`End ${Math.min(state.end, ENDS)} · You ${state.scores[0]} — ${state.scores[1]} Rival`,
        W / 2, y + 196, 16, '#ffd166', 'center', 800);
    } else if (state.screen === 'matchover') {
      const won = state.scores[0] > state.scores[1];
      text(won ? '🏆 YOU WIN!' : 'RIVAL TAKES IT', W / 2, y + 72, 42,
        won ? '#ffd166' : '#ff8fa3', 'center', 900, 2);
      text(`Final: You ${state.scores[0]} — ${state.scores[1]} Rival`,
        W / 2, y + 126, 21, '#ffffff', 'center', 800);
      text(state.matchNote || '', W / 2, y + 162, 15, '#a8d4f5', 'center', 600);
      const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
      ctx.save(); ctx.globalAlpha = pulse;
      text('CLICK OR PRESS ENTER FOR A REMATCH', W / 2, y + h - 56, 17, '#ffd166', 'center', 900, 1.4);
      ctx.restore();
    }
  }

  function draw(state, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawArena(t);
    const v = view(state);
    drawSheet(v, state);
    drawTrails(v, state);
    drawPreview(v, state);
    // Resting stones first, moving ones on top.
    const sorted = [...state.stones].filter((s) => !s.out)
      .sort((a, b) => (Math.hypot(a.vx, a.vy) - Math.hypot(b.vx, b.vy)));
    for (const s of sorted) drawStone(v, s, state, t);
    drawSweepers(v, state, t);
    drawParticles(v, state);
    drawLeftHud(state);
    drawRightHud(state);
    drawBanner(state);
    drawOverlay(state, t);
  }

  return { draw, get width() { return W; }, get height() { return H; } };
}
