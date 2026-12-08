// VOLTA KINGS — ai.js
// One job: brains. Every player who is not the human's controlled one
// thinks here: where to stand, when to press, when to pass, when to shoot,
// and how the keeper reads a shot and dives. The human's player skips
// this file entirely — its orders come from input.js instead.

import { PITCH, PHYSICS, clamp, dist, angleTo, lerp } from './config.js';
import { kickPass, kickShoot, kickThrough, tryTackle, canTrap } from './physics.js';

// Where a player belongs when their team has the ball, by role: defenders
// hold the shape, forwards stretch it and make runs in behind.
function attackingSpot(player, ball, attackingRight) {
  const dir = attackingRight ? 1 : -1;
  const fx = player.homeFx;
  const fy = player.homeFy;
  let x = PITCH.x + PITCH.w * (attackingRight ? fx : 1 - fx);
  let y = PITCH.y + PITCH.h * fy;
  if (player.role === 'fw') {
    // Forwards push up and wide, hunting the space behind the defence.
    x += dir * 90;
    const ballY = ball.y;
    y = lerp(y, ballY, 0.25);
    // One forward always makes the run in behind when the ball is deep.
    if (player.index === 3) {
      const deep = attackingRight ? ball.x > PITCH.x + PITCH.w * 0.55 : ball.x < PITCH.x + PITCH.w * 0.45;
      if (deep) x += dir * 110;
    }
  }
  if (player.role === 'df') {
    // Defenders tuck in behind the ball, never caught ahead of it.
    const behind = attackingRight
      ? Math.min(x, ball.x - 40)
      : Math.max(x, ball.x + 40);
    x = behind;
  }
  return { x, y };
}

// Where a player belongs when the other team has the ball: goal-side,
// compact, pressing in pairs. The nearest two press; the rest hold shape.
function defendingSpot(player, ball, attackingRight, isPresser) {
  const dir = attackingRight ? 1 : -1;
  let x = PITCH.x + PITCH.w * (attackingRight ? player.homeFx : 1 - player.homeFx);
  let y = PITCH.y + PITCH.h * player.homeFy;
  // Everyone shifts toward the ball's side of the pitch.
  y = lerp(y, ball.y, 0.45);
  // And drops goal-side of it.
  const goalSide = attackingRight
    ? Math.min(x, ball.x - 30)
    : Math.max(x, ball.x + 30);
  x = goalSide;
  if (isPresser) {
    // Pressers hunt the carrier, not a spot on the grass.
    x = ball.x - dir * 14;
    y = ball.y;
  }
  return { x, y };
}

// The keeper's line: on the angle between the ball and his goal, a step
// off the line, shuffling with the ball, ready to dive either way.
export function keeperSpot(keeper, ball, attackingRight) {
  const goalX = attackingRight
    ? PITCH.x + PITCH.w + 6
    : PITCH.x - 6;
  const midY = PITCH.y + PITCH.h / 2;
  const t = clamp((ball.x - PITCH.x) / PITCH.w, 0, 1);
  const out = attackingRight ? 1 - t : t; // how far up the pitch the ball is
  const x = goalX + (attackingRight ? -1 : 1) * (10 + out * 42);
  const y = lerp(midY, ball.y, 0.28 + out * 0.25);
  return { x, y };
}

// Should this player shoot? Close, central, and the angle is there.
export function shouldShoot(player, ball, attackingRight, ratings) {
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const d = dist(player.x, player.y, goalX, PITCH.y + PITCH.h / 2);
  const central = Math.abs(player.y - (PITCH.y + PITCH.h / 2)) < 130;
  const shooting = (ratings?.shooting ?? 78) / 100;
  if (d < 150 && central) return 0.55 + shooting * 0.4;
  if (d < 260 && central) return 0.25 + shooting * 0.3;
  return 0;
}

// Pick a pass: the teammate in the most space, weighted toward forward.
export function pickPassTarget(player, teammates, attackingRight) {
  const dir = attackingRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === player || mate.role === 'gk') continue;
    const forward = (mate.x - player.x) * dir;
    const space = 120 - Math.min(120, nearestOpponentGap(mate));
    const score = forward * 0.9 + space * 1.4 + (mate.role === 'fw' ? 40 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// How tight is the marking on this player? Used to judge a pass lane.
function nearestOpponentGap(player) {
  return player._nearestOpp ?? 120;
}

// The keeper reads a shot the moment it leaves the boot: he picks a side
// from the shooter's body shape, dives, and either gets a glove on it or
// watches it fly past. Returns the dive (-1 | 0 | 1) and its quality.
export function keeperReadShot(keeper, shooter, ball, ratings) {
  const midY = PITCH.y + PITCH.h / 2;
  const shotHigh = ball.vz > 320;
  const shotSide = ball.vy > 60 ? 1 : ball.vy < -60 ? -1 : ball.y > midY ? 1 : -1;
  const read = 0.55 + ((ratings?.defence ?? 78) - 70) / 200;
  const correct = Math.random() < read;
  const side = correct ? shotSide : -shotSide;
  keeper.dive = side;
  keeper.diveTimer = 0.55;
  keeper.vx = side * 0; // the dive is drawn, not simulated in x
  return { side, correct, high: shotHigh };
}

// One AI tick for a single outfield player. `ctx` carries the ball, both
// teams, who has the ball, and the clock. The player moves, and may pass,
// shoot, through-ball or tackle — the same verbs the human has.
export function aiOutfield(player, ctx) {
  const { ball, myTeam, oppTeam, hasBall, attackingRight, dt, ratings } = ctx;
  const carrier = hasBall;
  const myBall = carrier && carrier.team === player.team;
  const oppBall = carrier && carrier.team !== player.team;
  const loose = !carrier;

  // The two nearest outfielders press the carrier; everyone else holds.
  let pressRank = 99;
  if (oppBall) {
    const sorted = [...myTeam].filter((p) => p.role !== 'gk')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    pressRank = sorted.indexOf(player);
  }

  let wantX = 0;
  let wantY = 0;
  let sprint = false;

  if (player.hasBall) {
    // On the ball: dribble at the goal, shoot when it is on, pass when a
    // teammate is free, through-ball when a runner is in behind.
    const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2;
    const goalD = dist(player.x, player.y, goalX, goalY);
    const mates = myTeam.filter((p) => p !== player);
    const runner = mates.find((m) => m.role === 'fw' && m.index !== player.index);
    const shootOdds = shouldShoot(player, ball, attackingRight, ratings);
    if (Math.random() < shootOdds * dt * 2.2 && goalD < 300) {
      const aimY = goalY + (Math.random() * 70 - 35);
      kickShoot(ball, player, goalX, aimY, 0.5 + Math.random() * 0.5);
      ctx.onShot?.(player);
      return;
    }
    const target = pickPassTarget(player, mates, attackingRight);
    const pressured = oppTeam.some((o) => dist(o.x, o.y, player.x, player.y) < 46);
    if (target && (pressured || Math.random() < dt * 0.5)) {
      if (runner && Math.random() < 0.35) {
        kickThrough(ball, player, runner);
      } else {
        kickPass(ball, player, target.x, target.y);
      }
      ctx.onPass?.(player, target);
      return;
    }
    // Dribble: at the goal, but steer around the nearest defender.
    let ang = angleTo(player.x, player.y, goalX, goalY);
    const near = oppTeam
      .filter((o) => o.role !== 'gk')
      .sort((a, b) => dist(a.x, a.y, player.x, player.y) - dist(b.x, b.y, player.x, player.y))[0];
    if (near && dist(near.x, near.y, player.x, player.y) < 60) {
      ang += (player.y < near.y ? -1 : 1) * 0.7;
    }
    wantX = Math.cos(ang);
    wantY = Math.sin(ang);
    sprint = goalD > 200;
  } else if (myBall) {
    // Off the ball, our team has it: get open, make the run.
    const spot = attackingSpot(player, ball, attackingRight);
    const d = dist(player.x, player.y, spot.x, spot.y);
    if (d > 18) {
      const ang = angleTo(player.x, player.y, spot.x, spot.y);
      wantX = Math.cos(ang);
      wantY = Math.sin(ang);
      sprint = d > 160;
    }
  } else if (oppBall) {
    // They have it: press in pairs, the rest goal-side and compact.
    if (pressRank <= 1) {
      const ang = angleTo(player.x, player.y, carrier.x, carrier.y);
      wantX = Math.cos(ang);
      wantY = Math.sin(ang);
      sprint = true;
      if (dist(player.x, player.y, carrier.x, carrier.y) < PHYSICS.tackleRange + 10) {
        const res = tryTackle(player, carrier, ball);
        if (res === 'win') ctx.onTackle?.(player, carrier);
      }
    } else {
      const spot = defendingSpot(player, ball, attackingRight, false);
      const d = dist(player.x, player.y, spot.x, spot.y);
      if (d > 18) {
        const ang = angleTo(player.x, player.y, spot.x, spot.y);
        wantX = Math.cos(ang);
        wantY = Math.sin(ang);
      }
    }
  } else if (loose) {
    // Loose ball: the nearest outfielder chases it; the rest hold shape.
    const chasers = [...myTeam].filter((p) => p.role !== 'gk')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (chasers[0] === player && ballSpeedOf(ball) < 700) {
      const ang = angleTo(player.x, player.y, ball.x, ball.y);
      wantX = Math.cos(ang);
      wantY = Math.sin(ang);
      sprint = true;
    } else {
      const spot = attackingSpot(player, ball, attackingRight);
      const d = dist(player.x, player.y, spot.x, spot.y);
      if (d > 24) {
        const ang = angleTo(player.x, player.y, spot.x, spot.y);
        wantX = Math.cos(ang);
        wantY = Math.sin(ang);
      }
    }
  }

  player._wantX = wantX;
  player._wantY = wantY;
  player._sprint = sprint;
}

function ballSpeedOf(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// One AI tick for a keeper: shuffle on his line, smother loose balls in
// his box, and dive when a shot is coming at him.
export function aiKeeper(keeper, ctx) {
  const { ball, hasBall, attackingRight, dt } = ctx;
  const spot = keeperSpot(keeper, ball, attackingRight);
  const inBox = attackingRight
    ? ball.x > PITCH.x + PITCH.w - 170
    : ball.x < PITCH.x + 170;
  const looseNear = !hasBall && inBox && dist(keeper.x, keeper.y, ball.x, ball.y) < 150;
  let tx = spot.x;
  let ty = spot.y;
  if (looseNear) {
    tx = ball.x;
    ty = ball.y;
  }
  const d = dist(keeper.x, keeper.y, tx, ty);
  if (d > 6) {
    const ang = angleTo(keeper.x, keeper.y, tx, ty);
    keeper._wantX = Math.cos(ang);
    keeper._wantY = Math.sin(ang);
    keeper._sprint = d > 90;
  } else {
    keeper._wantX = 0;
    keeper._wantY = 0;
    keeper._sprint = false;
  }
  // A fast ball heading at the goal is a shot: read it and dive.
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const headingAtGoal = attackingRight ? ball.vx > 500 : ball.vx < -500;
  const close = attackingRight
    ? ball.x > goalX - 320
    : ball.x < goalX + 320;
  if (headingAtGoal && close && keeper.diveTimer <= 0 && ball.lastTouch?.team !== keeper.team) {
    keeperReadShot(keeper, ball.lastTouch, ball, ctx.ratings);
    ctx.onShot?.(ball.lastTouch);
  }
  void dt;
}
