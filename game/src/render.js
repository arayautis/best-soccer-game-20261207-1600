// VOLTA KINGS — render.js
// One job: draw everything. The striped pitch and its markings, the
// crowd ring that jumps when a goal goes in, the players in their kits
// with numbers and stamina rings, the ball with its shadow and spin, the
// scoreboard and clock, the ticker, the menus, the cup bracket and the
// full-time screen. It reads the match and draws it; it never changes it.

import { PITCH, VIEW_W, VIEW_H, CLUBS, clamp, lerp } from './config.js';
import { formatClock, halfLabel } from './match.js';

// The crowd is generated once per weather: a ring of little people with
// a shirt colour, a seat, and a jump phase, so the ring feels alive.
export function makeCrowd(seed = 1234) {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const palette = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#ffffff', '#8ecae6', '#ffb703', '#90be6d'];
  const crowd = [];
  const ring = (x0, y0, x1, y1, rows) => {
    for (let r = 0; r < rows; r++) {
      const n = Math.floor((x1 - x0) / 13);
      for (let i = 0; i < n; i++) {
        crowd.push({
          x: x0 + i * 13 + rnd() * 6,
          y: y0 + r * 14,
          color: palette[(rnd() * palette.length) | 0],
          phase: rnd() * Math.PI * 2,
          jump: rnd(),
        });
      }
    }
  };
  ring(28, 22, 1252, 0, 4); // top stand
  ring(28, 668, 1252, 0, 3); // bottom stand
  for (let r = 0; r < 8; r++) {
    for (let i = 0; i < 4; i++) {
      crowd.push({ x: 26 + i * 12, y: 150 + r * 52, color: palette[(rnd() * palette.length) | 0], phase: rnd() * 6, jump: rnd() });
      crowd.push({ x: 1232 - i * 12, y: 150 + r * 52, color: palette[(rnd() * palette.length) | 0], phase: rnd() * 6, jump: rnd() });
    }
  }
  return crowd;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSky(ctx, match, time) {
  const w = match.weather;
  ctx.fillStyle = w.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (w.id === 'night') {
    // Floodlight glow: four soft cones over the pitch corners.
    const glow = ctx.createRadialGradient(640, 60, 10, 640, 60, 520);
    glow.addColorStop(0, 'rgba(255,244,200,0.28)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (w.id === 'dusk') {
    const sun = ctx.createRadialGradient(1060, 120, 8, 1060, 120, 180);
    sun.addColorStop(0, 'rgba(255,214,130,0.9)');
    sun.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(880, 0, 400, 300);
  }
  void time;
}

export function drawCrowd(ctx, match, crowd, time) {
  const jump = match.crowdJump;
  const excite = match.excitement;
  for (const person of crowd) {
    const wave = Math.sin(time * 2 + person.phase) * (1 + excite * 2);
    const j = person.jump < excite ? -jump * 10 * person.jump - Math.max(0, wave) * excite * 3 : 0;
    ctx.fillStyle = person.color;
    ctx.beginPath();
    ctx.arc(person.x, person.y + j, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(person.x - 3, person.y + 3 + j, 6, 7);
  }
  // The stands' boards: the league name, so the arena reads as a place.
  ctx.fillStyle = 'rgba(10,20,40,0.55)';
  ctx.fillRect(24, 66, 340, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('VOLTA KINGS  •  STREET LEAGUE', 34, 77);
  ctx.fillStyle = 'rgba(10,20,40,0.55)';
  ctx.fillRect(VIEW_W - 364, 66, 340, 22);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe66d';
  ctx.fillText('EST. 2026  •  RIMBA STREET ARENA', VIEW_W - 34, 77);
  ctx.textAlign = 'left';
}

export function drawPitch(ctx, match) {
  const w = match.weather;
  const { x, y, w: pw, h: ph } = PITCH;
  // Mowing stripes, alternating light and dark.
  const stripeW = pw / PITCH.stripeCount;
  for (let i = 0; i < PITCH.stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? w.grassA : w.grassB;
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, ph);
  }
  // Street walls: a low barrier around the pitch, the ball bounces off it.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, pw, ph);
  ctx.strokeStyle = '#0b3d20';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 3, pw - 6, ph - 6);

  // Lines: boundary, halfway, centre circle and spot, boxes, penalty spots.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.beginPath();
  ctx.moveTo(x + pw / 2, y);
  ctx.lineTo(x + pw / 2, y + ph);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + pw / 2, y + ph / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(x + pw / 2, y + ph / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  const boxW = 150;
  const boxH = 240;
  ctx.strokeRect(x, y + ph / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(x + pw - boxW, y + ph / 2 - boxH / 2, boxW, boxH);
  const sixW = 62;
  const sixH = 150;
  ctx.strokeRect(x, y + ph / 2 - sixH / 2, sixW, sixH);
  ctx.strokeRect(x + pw - sixW, y + ph / 2 - sixH / 2, sixW, sixH);
  // Penalty spots and corner arcs.
  ctx.beginPath();
  ctx.arc(x + 108, y + ph / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + pw - 108, y + ph / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const [cx, cy, a0] of [
    [x, y, 0], [x + pw, y, Math.PI / 2], [x, y + ph, -Math.PI / 2], [x + pw, y + ph, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  drawGoals(ctx, match);
}

function drawGoals(ctx, match) {
  const midY = PITCH.y + PITCH.h / 2;
  const { x, y, w: pw, h: ph } = PITCH;
  const goalTop = midY - PITCH.goalHalf;
  const goalBottom = midY + PITCH.goalHalf;
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? x : x + pw;
    const dir = side === 'left' ? -1 : 1;
    // Net: white mesh drawn as a grid, so the goal reads as a goal.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx + (dir < 0 ? -PITCH.goalDepth : 0), goalTop, PITCH.goalDepth, goalBottom - goalTop);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const gy = goalTop + ((goalBottom - goalTop) / 5) * i;
      ctx.beginPath();
      ctx.moveTo(gx + (dir < 0 ? -PITCH.goalDepth : 0), gy);
      ctx.lineTo(gx, gy);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const nx = gx + dir * (PITCH.goalDepth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(nx, goalTop);
      ctx.lineTo(nx, goalBottom);
      ctx.stroke();
    }
    // Posts and crossbar: thick white, with a red cap on the crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx + dir * PITCH.goalDepth, goalTop);
    ctx.lineTo(gx + dir * PITCH.goalDepth, goalBottom);
    ctx.lineTo(gx, goalBottom);
    ctx.stroke();
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx, goalBottom);
    ctx.stroke();
  }
  void y; void ph;
}

// A player: shadow, kit circle with number, facing tick, stamina ring
// when tired or sprinting, and the white ring that marks the human's
// controlled player. Keepers wear a bright yellow kit, always.
export function drawPlayer(ctx, match, player, time) {
  const club = player.team === 'home' ? match.homeClub : match.awayClub;
  const isKeeper = player.role === 'gk';
  const kit = isKeeper ? '#facc15' : club.primary;
  const trim = isKeeper ? '#78350f' : club.trim;
  const jump = player.celebrating > 0 ? Math.abs(Math.sin(time * 9)) * 10 : 0;
  const x = player.x;
  const y = player.y - jump;
  // Shadow on the turf.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Dive: the keeper stretches sideways, body horizontal.
  if (player.diveTimer > 0 && player.dive !== 0) {
    const dx = player.dive * 16;
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.ellipse(x + dx, y, 20, 10, player.dive * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(x + dx * 1.4, y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Tackle lunge: the body leans hard into the challenge.
  const lean = player.tackleAnim > 0 ? 0.35 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean * Math.cos(player.facing));
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Head: skin tone, drawn above the kit.
  ctx.fillStyle = club.skinTones[player.index % club.skinTones.length];
  ctx.beginPath();
  ctx.arc(Math.cos(player.facing) * 4, Math.sin(player.facing) * 4 - 4, 7, 0, Math.PI * 2);
  ctx.fill();
  // Number on the shirt, readable at a glance.
  ctx.fillStyle = isKeeper ? '#78350f' : '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), 0, 3);
  ctx.restore();
  // Facing tick: a short line showing which way the player looks.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(player.facing) * 15, y + Math.sin(player.facing) * 15);
  ctx.lineTo(x + Math.cos(player.facing) * 21, y + Math.sin(player.facing) * 21);
  ctx.stroke();
  // Stamina ring: only when it matters — sprinting or tired.
  if (player.sprinting || player.stamina < 40) {
    const frac = player.stamina / 100;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }
  // The controlled player's ring: white, pulsing, unmissable.
  if (player.controlled) {
    const pulse = 3 + Math.sin(time * 5) * 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 23 + pulse * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', x, y - 32);
  }
  // Name tag for the ball carrier, so the eye finds the play.
  if (player.hasBall) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 30, y - 52, 60, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(player.name.toUpperCase(), x, y - 44);
  }
}

// The ball: white with black patches, a shadow that shrinks as it rises,
// and a spin that shows in the patches. A shot that rises reads at speed.
export function drawBall(ctx, match, time) {
  const ball = match.ball;
  const shadowScale = clamp(1 - ball.z / 220, 0.35, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.32 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 10, 10 * shadowScale + 2, 4 * shadowScale + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(ball.x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Patches rotate with the spin so the ball never looks frozen.
  ctx.fillStyle = '#0f172a';
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // A fast ball gets a motion trail: three fading ghosts behind it.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) {
    for (let i = 1; i <= 3; i++) {
      const t = i * 0.018;
      ctx.fillStyle = `rgba(248,250,252,${0.28 - i * 0.07})`;
      ctx.beginPath();
      ctx.arc(ball.x - ball.vx * t, y - ball.vy * t, 9 - i * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void time;
}

export function drawConfetti(ctx, match) {
  for (const c of match.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawRain(ctx, match) {
  if (!match.weather.rain) return;
  ctx.strokeStyle = 'rgba(180,210,235,0.5)';
  ctx.lineWidth = 1;
  for (const d of match.rainDrops) {
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 6, d.y + 16);
    ctx.stroke();
  }
}

// ---- scoreboard, ticker, menus ------------------------------------------

// The scoreboard: two club chips, the score in the middle, the clock and
// the half beneath — the same strip a TV broadcast shows, top centre.
export function drawScoreboard(ctx, match) {
  const home = match.homeClub;
  const away = match.awayClub;
  const w = 460;
  const x = (VIEW_W - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(8,16,32,0.82)';
  roundRect(ctx, x, y, w, 44, 10);
  ctx.fill();
  // Home chip.
  ctx.fillStyle = home.primary;
  roundRect(ctx, x + 6, y + 6, 118, 32, 7);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(home.short, x + 16, y + 23);
  // Away chip.
  ctx.fillStyle = away.primary;
  roundRect(ctx, x + w - 124, y + 6, 118, 32, 7);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(away.short, x + w - 16, y + 23);
  // Score and clock.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.scoreHome}  –  ${match.scoreAway}`, VIEW_W / 2, y + 18);
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = '#ffe66d';
  ctx.fillText(`${formatClock(match)}  •  ${halfLabel(match)}`, VIEW_W / 2, y + 36);
  // The cup round, when it matters.
  if (match.mode.id === 'cup' && match.cup) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(match.cup.round === 'semi' ? 'VOLTA CUP — SEMI-FINAL' : 'VOLTA CUP — FINAL', x + 6, y + 58);
  }
  ctx.textAlign = 'left';
}

// The ticker: the commentary line, centred just above the controls
// strip, on a dark pill — never on top of the controls.
export function drawTicker(ctx, match) {
  if (!match.ticker) return;
  ctx.fillStyle = 'rgba(8,16,32,0.72)';
  const w = Math.min(900, 40 + match.ticker.length * 7.5);
  roundRect(ctx, (VIEW_W - w) / 2, VIEW_H - 66, w, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(match.ticker, VIEW_W / 2, VIEW_H - 53);
  ctx.textAlign = 'left';
}

// Controls strip, bottom left: always visible while playing.
export function drawControlsHint(ctx, match) {
  ctx.fillStyle = 'rgba(8,16,32,0.6)';
  roundRect(ctx, 12, VIEW_H - 34, 470, 26, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move  •  Shift sprint  •  X pass  •  Z through ball  •  C/Space shoot (hold to charge)  •  V tackle  •  P pause', 22, VIEW_H - 21);
}

// The shoot-charge meter: a bar over the shooter that fills as the shot
// charges, red at the top — a full charge is powerful and wild.
export function drawChargeMeter(ctx, match, input) {
  if (!input.shootHeld || !match.controlled?.hasBall) return;
  const p = match.controlled;
  const frac = clamp(input.shootCharge || 0, 0, 1);
  const w = 64;
  const x = p.x - w / 2;
  const y = p.y - 46;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  roundRect(ctx, x - 2, y - 2, w + 4, 12, 6);
  ctx.fill();
  ctx.fillStyle = frac < 0.5 ? '#4ade80' : frac < 0.8 ? '#facc15' : '#ef4444';
  roundRect(ctx, x, y, w * frac, 8, 4);
  ctx.fill();
}

// Centre announcements: GOAL!, HALF-TIME, FULL-TIME — big, with a shadow.
export function drawAnnouncement(ctx, match, time) {
  let text = null;
  let sub = null;
  if (match.phase === 'goal') {
    text = 'GOAL!';
    sub = `${match.lastScorer ? match.lastScorer.name : ''} scores — ${match.scoreHome}–${match.scoreAway}`;
  } else if (match.phase === 'halftime') {
    text = 'HALF-TIME';
    sub = `${match.homeClub.short} ${match.scoreHome} — ${match.scoreAway} ${match.awayClub.short}`;
  } else if (match.phase === 'kickoff' && match.phaseTimer < 1.0) {
    text = match.half === 1 ? 'KICK-OFF' : 'SECOND HALF';
    sub = `${match.homeClub.name} vs ${match.awayClub.name}`;
  }
  if (!text) return;
  const pop = match.phase === 'goal' ? 1 + Math.sin(Math.min(1, match.phaseTimer * 3) * Math.PI) * 0.12 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(text, 5, 6);
  ctx.fillStyle = match.phase === 'goal' ? '#ffe66d' : '#ffffff';
  ctx.fillText(text, 0, 0);
  if (sub) {
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, 0, 58);
  }
  ctx.restore();
  void time;
}

// The title screen: the game's name, the league, and the menu. The menu
// is drawn, not DOM, so it screenshots exactly as it plays.
export function drawMenu(ctx, match, crowd, time) {
  drawSky(ctx, match, time);
  drawCrowd(ctx, match, crowd, time);
  // A dimmed pitch behind the menu, so the arena is always visible.
  ctx.fillStyle = 'rgba(8,16,32,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillText('VOLTA KINGS', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('5-a-side street soccer  •  pass, sprint, shoot, lift the cup', VIEW_W / 2, 214);
  const items = [
    `Club: ${match.homeClub.name} — ${match.homeClub.motto}`,
    `Mode: ${match.mode.name} — ${match.mode.blurb}`,
    `Weather: ${match.weather.name}`,
    'PLAY  —  press Enter',
  ];
  items.forEach((line, i) => {
    const y = 300 + i * 52;
    const selected = match.menuIndex === i;
    if (selected) {
      ctx.fillStyle = 'rgba(255,230,109,0.22)';
      roundRect(ctx, VIEW_W / 2 - 330, y - 22, 660, 44, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe66d';
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
    }
    ctx.font = (selected ? 'bold ' : '') + '19px system-ui, sans-serif';
    ctx.fillText(line, VIEW_W / 2, y);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('↑↓ choose  •  ←→ change club / mode / weather  •  Enter play  •  M mute', VIEW_W / 2, 540);
  ctx.fillText('WASD move  •  X pass  •  Z through ball  •  C or Space shoot  •  Shift sprint  •  V tackle', VIEW_W / 2, 568);
  ctx.textAlign = 'left';
  drawTicker(ctx, match);
}

// The cup bracket: semi-finals, the final, and where you stand in it.
export function drawCup(ctx, match) {
  ctx.fillStyle = 'rgba(8,16,32,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cup = match.cup;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('VOLTA CUP', VIEW_W / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const headline = cup.round === 'final'
    ? `You are in the FINAL — ${match.homeClub.name} vs ${cup.finalOpponent.name}`
    : 'Semi-final done — the final awaits';
  ctx.fillText(headline, VIEW_W / 2, 176);
  const rows = [
    `Semi-final 1: ${cup.bracket[0].home.name} ${cup.semiScore || ''} ${cup.bracket[0].away.name}`,
    `Semi-final 2: ${cup.bracket[1].home.name} vs ${cup.bracket[1].away.name}  (played off-screen)`,
    `Final: ${cup.bracket[2].home ? cup.bracket[2].home.name : '—'} vs ${cup.bracket[2].away ? cup.bracket[2].away.name : '—'}`,
  ];
  rows.forEach((line, i) => {
    const y = 260 + i * 54;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, VIEW_W / 2 - 380, y - 22, 760, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(line, VIEW_W / 2, y);
  });
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press Enter to play the final', VIEW_W / 2, 470);
  ctx.textAlign = 'left';
}

// The full-time screen: the score, the scorers, the stats that say how
// the match was won, and what happens next.
export function drawResults(ctx, match) {
  ctx.fillStyle = 'rgba(8,16,32,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const homeWon = match.scoreHome > match.scoreAway;
  const draw = match.scoreHome === match.scoreAway;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  const title = match.mode.id === 'practice'
    ? `PRACTICE: ${match.practice?.scored ?? 0} / ${match.practice?.total ?? 10}`
    : match.cup?.champion
      ? 'CHAMPIONS!'
      : draw ? 'DRAW — PENALTIES DECIDED IT' : homeWon ? 'YOU WIN!' : 'YOU LOSE';
  ctx.fillText(title, VIEW_W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(
    match.mode.id === 'practice'
      ? `${match.homeClub.name} — best ${match.best.practice} of 10`
      : `${match.homeClub.name}  ${match.scoreHome} – ${match.scoreAway}  ${match.awayClub.name}`,
    VIEW_W / 2, 200,
  );
  const s = match.stats;
  const lines = [
    `Passes ${s.passes}   •   Shots ${s.shots}   •   Tackles won ${s.tackles}   •   Saves ${s.saves}`,
    match.cup
      ? (match.cup.champion ? 'The Volta Cup is yours. The street is yours.' : `Cup run over — ${match.cup.round === 'final' ? 'beaten in the final' : 'out in the semi-final'}.`)
      : 'Press Enter for the menu, or R to play again.',
  ];
  lines.forEach((line, i) => {
    ctx.font = i === 0 ? '19px system-ui, sans-serif' : 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = i === 0 ? 'rgba(255,255,255,0.85)' : '#ffe66d';
    ctx.fillText(line, VIEW_W / 2, 280 + i * 44);
  });
  if (match.shootout && match.shootout.kicks.length > 0) {
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const seq = match.shootout.kicks.map((k) => (k.scored ? '✓' : '✗')).join('  ');
    ctx.fillText(`Penalties: ${seq}`, VIEW_W / 2, 380);
  }
  ctx.textAlign = 'left';
}

// The shootout overlay: whose kick, the aim marker sweeping the goal,
// and the power bar. The aim marker is the whole drama of a penalty.
export function drawShootout(ctx, match) {
  const so = match.shootout;
  if (!so) return;
  const midY = PITCH.y + PITCH.h / 2;
  const goalTop = midY - PITCH.goalHalf;
  ctx.fillStyle = 'rgba(8,16,32,0.55)';
  roundRect(ctx, VIEW_W / 2 - 260, 60, 520, 64, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  const taker = so.turn === 'home' ? match.homeClub.short : match.awayClub.short;
  ctx.fillText(`PENALTIES — ${taker} to kick`, VIEW_W / 2, 82);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#ffe66d';
  ctx.fillText(
    `${match.homeClub.short} ${so.kicks.filter((k) => k.turn === 'home' && k.scored).length} – ${so.kicks.filter((k) => k.turn === 'away' && k.scored).length} ${match.awayClub.short}   •   kicks ${so.kicks.length}`,
    VIEW_W / 2, 106,
  );
  // The aim marker on the goal line.
  if (so.state === 'aim' || so.state === 'power') {
    const aimY = midY + (so.aim - 0.5) * 2 * (PITCH.goalHalf - 10);
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w - 2, aimY, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w - 2, aimY, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (so.state === 'power') {
    const w = 220;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundRect(ctx, VIEW_W / 2 - w / 2, 140, w, 14, 7);
    ctx.fill();
    ctx.fillStyle = so.power > 0.8 ? '#ef4444' : '#4ade80';
    roundRect(ctx, VIEW_W / 2 - w / 2 + 2, 142, (w - 4) * so.power, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('POWER — release to shoot', VIEW_W / 2, 168);
  } else if (so.state === 'aim') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(so.turn === 'home' ? 'Press C / Space to stop the aim, then release to shoot' : 'The away taker steps up…', VIEW_W / 2, 150);
  }
  ctx.textAlign = 'left';
}

// The pause veil: a dark sheet and the word, nothing more.
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,16,32,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 20);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('P or Esc to resume  •  R to restart  •  M to mute', VIEW_W / 2, VIEW_H / 2 + 40);
  ctx.textAlign = 'left';
}

export { lerp };
