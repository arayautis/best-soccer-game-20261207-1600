// VOLTA KINGS — physics.js
// One job: how things move. The ball's slide and bounce, a player's run
// and sprint, a pass that travels, a shot that rises, a tackle that wins
// the ball or misses and leaves you behind. No rendering here, no match
// rules — just numbers in, numbers out, so the match module can trust it.

import { PITCH, PHYSICS, clamp, dist } from './config.js';

// A ball is a point with velocity and a little spin for the eye. It rolls
// on the street walls (no throw-ins in street soccer), bounces off the
// goal posts, and dies gently on the grass so passes can be trapped.
export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0,
    vy: 0,
    z: 0, // height above the turf: shots rise, passes stay low
    vz: 0,
    spin: 0,
    lastTouch: null, // the player object that touched it last
    rolling: true,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.lastTouch = null;
  ball.rolling = true;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// One fixed step of ball flight. Returns a list of events the match cares
// about: 'post' when it pings a post, 'wall' when it bounces off a wall.
export function stepBall(ball, dt, friction) {
  const events = [];
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= Math.pow(friction, dt * 60);
  ball.vy *= Math.pow(friction, dt * 60);
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;
  ball.spin += ballSpeed(ball) * dt * 0.02;

  // Height: gravity pulls a rising shot back to the turf.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 1400 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.3 : 0;
    }
  }

  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;
  const goalTop = PITCH.y + PITCH.h / 2 - PITCH.goalHalf;
  const goalBottom = PITCH.y + PITCH.h / 2 + PITCH.goalHalf;
  const inMouth = ball.y > goalTop && ball.y < goalBottom;

  // Side walls: the street keeps the ball in play, always.
  if (ball.y - PHYSICS.ballRadius < top) {
    ball.y = top + PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy) * PHYSICS.ballBounce;
    events.push('wall');
  } else if (ball.y + PHYSICS.ballRadius > bottom) {
    ball.y = bottom - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy) * PHYSICS.ballBounce;
    events.push('wall');
  }

  // End walls, except the goal mouth, where the ball flies into the net.
  if (!inMouth || ball.z > 26) {
    if (ball.x - PHYSICS.ballRadius < left) {
      ball.x = left + PHYSICS.ballRadius;
      ball.vx = Math.abs(ball.vx) * PHYSICS.ballBounce;
      events.push('wall');
    } else if (ball.x + PHYSICS.ballRadius > right) {
      ball.x = right - PHYSICS.ballRadius;
      ball.vx = -Math.abs(ball.vx) * PHYSICS.ballBounce;
      events.push('wall');
    }
  }

  // Goal posts: two small circles the ball pings off with a clank.
  const posts = [
    { x: left, y: goalTop },
    { x: left, y: goalBottom },
    { x: right, y: goalTop },
    { x: right, y: goalBottom },
  ];
  for (const post of posts) {
    const d = dist(ball.x, ball.y, post.x, post.y);
    const min = PHYSICS.ballRadius + 5;
    if (d < min && d > 0.01) {
      const nx = (ball.x - post.x) / d;
      const ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.85;
        ball.vy *= 0.85;
        ball.x = post.x + nx * min;
        ball.y = post.y + ny * min;
        events.push('post');
      }
    }
  }
  return events;
}

// Has the ball crossed a goal line, low enough to count, inside the mouth?
export function goalScored(ball) {
  const midY = PITCH.y + PITCH.h / 2;
  const inMouth =
    ball.y > midY - PITCH.goalHalf + 4 && ball.y < midY + PITCH.goalHalf - 4;
  if (!inMouth || ball.z > 26) return null;
  if (ball.x - PHYSICS.ballRadius <= PITCH.x - 6) return 'away';
  if (ball.x + PHYSICS.ballRadius >= PITCH.x + PITCH.w + 6) return 'home';
  return null;
}

// A player: position, velocity, facing, stamina, and the role the AI and
// the render read. The human's controlled player is just a player whose
// input comes from the keyboard instead of ai.js.
export function makePlayer(team, template, index) {
  return {
    team,
    index,
    role: template.role,
    number: template.number,
    name: template.name,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team === 'home' ? 0 : Math.PI,
    speed: 0,
    stamina: 100,
    sprinting: false,
    tired: false,
    tackleTimer: 0,
    tackleAnim: 0,
    kickAnim: 0,
    hasBall: false,
    controlled: false,
    dive: 0, // keeper dive: -1 left, 1 right, 0 none
    diveTimer: 0,
    celebrating: 0,
    homeFx: template.homeX,
    homeFy: template.homeY,
  };
}

export function placePlayerAtHome(player, attackingRight) {
  const fx = attackingRight ? player.homeFx : 1 - player.homeFx;
  player.x = PITCH.x + PITCH.w * fx;
  player.y = PITCH.y + PITCH.h * player.homeFy;
  player.vx = 0;
  player.vy = 0;
  player.facing = attackingRight ? 0 : Math.PI;
  player.stamina = 100;
  player.tired = false;
  player.hasBall = false;
  player.dive = 0;
  player.diveTimer = 0;
}

// Move a player toward a desired velocity. Sprinting costs stamina and
// buys speed; a tired player plods. Returns nothing; the player mutates.
export function stepPlayer(player, wantVx, wantVy, wantSprint, dt, ratings) {
  const pace = (ratings?.pace ?? 78) / 78;
  let top = PHYSICS.playerMaxSpeed * pace;
  player.tired = player.stamina < PHYSICS.staminaTiredBelow;
  if (player.tired) top *= 0.72;
  player.sprinting = wantSprint && player.stamina > 1 && (wantVx !== 0 || wantVy !== 0);
  if (player.sprinting) {
    top *= PHYSICS.sprintMultiplier;
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrain * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRegen * dt);
  }
  const mag = Math.hypot(wantVx, wantVy);
  let tx = 0;
  let ty = 0;
  if (mag > 0.01) {
    tx = (wantVx / mag) * top;
    ty = (wantVy / mag) * top;
  }
  const k = 1 - Math.exp(-8 * dt);
  player.vx += (tx - player.vx) * k;
  player.vy += (ty - player.vy) * k;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.speed = Math.hypot(player.vx, player.vy);
  if (player.speed > 12) player.facing = Math.atan2(player.vy, player.vx);
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.tackleAnim > 0) player.tackleAnim -= dt;
  if (player.kickAnim > 0) player.kickAnim -= dt;
  if (player.diveTimer > 0) player.diveTimer -= dt;
  if (player.celebrating > 0) player.celebrating -= dt;

  // Stay on the pitch (keepers may step a little into their box's depth).
  const margin = player.role === 'gk' ? PITCH.goalDepth + 6 : 4;
  player.x = clamp(player.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  player.y = clamp(player.y, PITCH.y + 4, PITCH.y + PITCH.h - 4);
}

// Keep two players from standing inside each other: a soft push apart.
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PHYSICS.playerRadius * 2 - 4;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
  }
}

// The ball sticks to a dribbling player: it rides a step ahead of them.
export function dribbleBall(ball, player) {
  const bx = player.x + Math.cos(player.facing) * (PHYSICS.playerRadius + 8);
  const by = player.y + Math.sin(player.facing) * (PHYSICS.playerRadius + 8);
  ball.x = bx;
  ball.y = by;
  ball.vx = player.vx * 0.9;
  ball.vy = player.vy * 0.9;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = player;
}

// A pass: the ball leaves the foot toward a target at pass speed, low.
export function kickPass(ball, from, toX, toY, speed = PHYSICS.passSpeed) {
  const ang = Math.atan2(toY - from.y, toX - from.x);
  ball.vx = Math.cos(ang) * speed;
  ball.vy = Math.sin(ang) * speed;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = from;
  from.hasBall = false;
  from.kickAnim = 0.25;
}

// A shot: fast, rising, aimed at a spot in the goal mouth. Charge scales
// speed and height; a full charge risks the ball sailing over the bar.
export function kickShoot(ball, from, targetX, targetY, charge) {
  const ang = Math.atan2(targetY - from.y, targetX - from.x);
  const power = PHYSICS.shootSpeed * (0.72 + 0.5 * charge);
  ball.vx = Math.cos(ang) * power;
  ball.vy = Math.sin(ang) * power;
  ball.z = 2;
  ball.vz = 160 + 420 * charge;
  ball.lastTouch = from;
  from.hasBall = false;
  from.kickAnim = 0.3;
}

// A through ball: played into space ahead of a runner, not at their feet.
export function kickThrough(ball, from, runner, speed = PHYSICS.throughBallSpeed) {
  const lead = 70;
  const tx = runner.x + runner.vx * 0.12 + Math.cos(runner.facing) * lead;
  const ty = runner.y + runner.vy * 0.12 + Math.sin(runner.facing) * lead;
  kickPass(ball, from, tx, ty, speed);
}

// A tackle: a lunge toward the ball carrier. Returns 'win' | 'miss' |
// 'foul' (street rules: no fouls, a mistimed tackle just leaves you
// behind) — the match decides what a win means.
export function tryTackle(tackler, carrier, ball) {
  if (tackler.tackleTimer > 0) return 'wait';
  tackler.tackleTimer = PHYSICS.tackleCooldown;
  tackler.tackleAnim = 0.35;
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > PHYSICS.tackleRange + 14) return 'miss';
  const roll = Math.random();
  if (roll < PHYSICS.stealChance) {
    carrier.hasBall = false;
    tackler.hasBall = true;
    ball.lastTouch = tackler;
    dribbleBall(ball, tackler);
    return 'win';
  }
  // A failed tackle stumbles the tackler forward, out of the play.
  tackler.vx += Math.cos(tackler.facing) * 160;
  tackler.vy += Math.sin(tackler.facing) * 160;
  return 'miss';
}

// Who is nearest the ball, and can they take it? A loose ball is won by
// the first player whose boots reach it; a keeper smothers it in his box.
export function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { player: best, distance: bestD };
}

export function canTrap(player, ball) {
  const d = dist(player.x, player.y, ball.x, ball.y);
  const reach = PHYSICS.playerRadius + PHYSICS.ballRadius + 6;
  if (ball.z > 30) return false;
  return d < reach && ballSpeed(ball) < 720;
}
