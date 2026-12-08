// VOLTA KINGS — match.js
// One job: the match itself. The state machine (menu → team select →
// kickoff → playing → goal → half-time → full-time → shootout → results),
// the clock, the score, the cup bracket, the practice drill, and the
// crowd's excitement. Physics moves things; AI thinks; this file decides
// what any of it means.

import {
  PITCH, MATCH, CLUBS, MODES, WEATHERS, SQUAD_TEMPLATE,
  COMMENTARY, clamp, dist, mulberry32,
} from './config.js';
import {
  makeBall, resetBall, stepBall, goalScored, makePlayer,
  placePlayerAtHome, stepPlayer, separatePlayers, dribbleBall,
  kickPass, kickShoot, kickThrough, tryTackle, nearestToBall, canTrap,
} from './physics.js';
import { aiOutfield, aiKeeper, pickPassTarget } from './ai.js';
import { playKick, playWhistle, playGoal, playSave, playPost, updateCrowd } from './audio.js';

export const PHASES = {
  MENU: 'menu',
  TEAM: 'team',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
  SHOOTOUT: 'shootout',
  RESULTS: 'results',
  CUP: 'cup',
};

// Build a fresh match object. Nothing is playing yet: the menu owns the
// screen until the player picks a club, a mode and a weather.
export function makeMatch() {
  return {
    phase: PHASES.MENU,
    mode: MODES.quick,
    weather: WEATHERS.day,
    homeClub: CLUBS[0],
    awayClub: CLUBS[1],
    home: [],
    away: [],
    ball: makeBall(),
    scoreHome: 0,
    scoreAway: 0,
    half: 1,
    clock: MATCH.halfSeconds,
    clockRunning: false,
    phaseTimer: 0,
    kickoffTeam: 'home',
    controlled: null,
    lastScorer: null,
    goalSide: null,
    ticker: 'Welcome to Volta Kings — pick your club and play.',
    tickerTimer: 0,
    tickerQueue: [],
    excitement: 0.15,
    crowdJump: 0,
    confetti: [],
    rainDrops: [],
    shootout: null,
    cup: null,
    practice: null,
    events: [],
    stats: { passes: 0, shots: 0, tackles: 0, saves: 0, goals: 0 },
    menuIndex: 0,
    teamIndex: 0,
    weatherIndex: 0,
    modeIndex: 0,
    paused: false,
    seed: 7,
    rng: mulberry32(7),
    muted: false,
    best: { practice: 0 },
  };
}

// Squads are built from the template: five players a side, keepers
// included, each with a number, a name and a home spot on the pitch.
export function buildSquads(match) {
  match.home = SQUAD_TEMPLATE.map((t, i) => makePlayer('home', t, i));
  match.away = SQUAD_TEMPLATE.map((t, i) => makePlayer('away', t, i));
  for (const p of match.home) placePlayerAtHome(p, true);
  for (const p of match.away) placePlayerAtHome(p, false);
  match.ball = makeBall();
  match.controlled = match.home[3];
  match.controlled.controlled = true;
}

export function allPlayers(match) {
  return [...match.home, ...match.away];
}

export function clubRatings(match, team) {
  const club = team === 'home' ? match.homeClub : match.awayClub;
  return club.ratings;
}

// Start a match: squads, scoreboard, clock, and the kickoff whistle.
export function startMatch(match, audio) {
  buildSquads(match);
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.half = 1;
  match.clock = MATCH.halfSeconds;
  match.clockRunning = false;
  match.stats = { passes: 0, shots: 0, tackles: 0, saves: 0, goals: 0 };
  match.excitement = 0.3;
  match.confetti = [];
  match.tickerQueue = [];
  match.shootout = null;
  match.practice = null;
  if (match.mode.id === 'practice') {
    startPractice(match);
    return;
  }
  if (match.mode.id === 'cup' && !match.cup) {
    match.cup = makeCup(match);
  }
  setPhase(match, PHASES.KICKOFF, audio);
  say(match, pick(COMMENTARY.kickoff));
  playWhistle(audio, 1);
}

function makeCup(match) {
  const others = CLUBS.filter((c) => c !== match.homeClub);
  const semi = others[(match.rng() * others.length) | 0];
  const otherTwo = others.filter((c) => c !== semi);
  return {
    round: 'semi',
    semiOpponent: semi,
    finalOpponent: null,
    semiScore: null,
    finalScore: null,
    champion: false,
    bracket: [
      { label: 'Semi-final', home: match.homeClub, away: semi, done: false },
      { label: 'Semi-final', home: otherTwo[0], away: otherTwo[1], done: false },
      { label: 'Final', home: null, away: null, done: false },
    ],
  };
}

// Practice: ten shots at the keeper from the spot, no clock, best of ten.
function startPractice(match) {
  match.practice = { shot: 1, scored: 0, total: 10, aiming: false, power: 0, result: null };
  match.phase = PHASES.PLAY;
  match.phaseTimer = 0;
  setupPracticeShot(match);
  say(match, 'Shooting practice — ten shots, one keeper. Make them count.');
}

export function setupPracticeShot(match) {
  buildSquads(match);
  const shooter = match.home[3];
  match.controlled = shooter;
  shooter.controlled = true;
  shooter.x = PITCH.x + PITCH.w * 0.62;
  shooter.y = PITCH.y + PITCH.h / 2;
  shooter.facing = 0;
  const keeper = match.away[0];
  keeper.x = PITCH.x + PITCH.w - 8;
  keeper.y = PITCH.y + PITCH.h / 2;
  resetBall(match.ball, shooter.x + 24, shooter.y);
  match.ball.lastTouch = shooter;
  shooter.hasBall = true;
  match.practice.aiming = true;
  match.practice.power = 0;
  match.practice.result = null;
}

export function setPhase(match, phase, audio) {
  match.phase = phase;
  match.phaseTimer = 0;
  if (phase === PHASES.KICKOFF) {
    resetForKickoff(match);
    match.clockRunning = false;
  }
  if (phase === PHASES.PLAY) match.clockRunning = match.mode.id !== 'practice';
  void audio;
}

function resetForKickoff(match) {
  for (const p of match.home) placePlayerAtHome(p, true);
  for (const p of match.away) placePlayerAtHome(p, false);
  resetBall(match.ball, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  const kickoffSide = match.kickoffTeam === 'home' ? match.home : match.away;
  const striker = kickoffSide[3];
  striker.x = PITCH.x + PITCH.w / 2 - (match.kickoffTeam === 'home' ? 26 : -26);
  striker.y = PITCH.y + PITCH.h / 2;
  striker.hasBall = true;
  match.ball.lastTouch = striker;
  dribbleBall(match.ball, striker);
  match.controlled = match.home[3];
  match.controlled.controlled = true;
  match.lastScorer = null;
  match.goalSide = null;
}

// The ticker: one line at a time, each shown for a few seconds.
export function say(match, line) {
  match.tickerQueue.push(line);
  if (!match.tickerTimer || match.tickerTimer <= 0) {
    match.ticker = match.tickerQueue.shift();
    match.tickerTimer = 4;
  }
}

export function pick(list) {
  return list[(Math.random() * list.length) | 0];
}

export function formatClock(match) {
  const total = Math.max(0, Math.ceil(match.clock));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function halfLabel(match) {
  if (match.mode.id === 'practice') return 'PRACTICE';
  if (match.phase === PHASES.SHOOTOUT) return 'PENALTIES';
  return match.half === 1 ? '1ST HALF' : '2ND HALF';
}

// The crowd's excitement: near a goal it swells, after a goal it erupts,
// in midfield it settles to a murmur. The audio bed follows this number.
export function crowdExcitement(match) {
  const ball = match.ball;
  const nearGoal =
    ball.x < PITCH.x + 260 || ball.x > PITCH.x + PITCH.w - 260;
  let target = 0.15;
  if (match.phase === PHASES.GOAL) target = 1;
  else if (match.phase === PHASES.SHOOTOUT) target = 0.75;
  else if (nearGoal) target = 0.55;
  else if (match.phase === PHASES.PLAY) target = 0.3;
  match.excitement += (target - match.excitement) * 0.05;
  match.crowdJump = Math.max(0, match.crowdJump - 0.03);
  return match.excitement;
}

// ---- the heartbeat: one frame of match logic ---------------------------

// Called every animation frame with dt in seconds. The menu and the cup
// bracket idle here; the match plays, the clock runs, goals are checked.
export function updateMatch(match, input, audio, dt) {
  match.phaseTimer += dt;
  if (match.tickerTimer > 0) {
    match.tickerTimer -= dt;
    if (match.tickerTimer <= 0 && match.tickerQueue.length > 0) {
      match.ticker = match.tickerQueue.shift();
      match.tickerTimer = 4;
    }
  }
  updateCrowd(audio, dt);
  audio.crowdTarget = crowdExcitement(match);
  updateConfetti(match, dt);
  updateRain(match, dt);

  switch (match.phase) {
    case PHASES.KICKOFF:
      if (match.phaseTimer > 1.1) {
        setPhase(match, PHASES.PLAY, audio);
        playWhistle(audio, 1);
      }
      break;
    case PHASES.PLAY:
      if (match.mode.id === 'practice') updatePractice(match, input, audio, dt);
      else updatePlay(match, input, audio, dt);
      break;
    case PHASES.GOAL:
      stepBallOnly(match, dt);
      if (match.phaseTimer > MATCH.goalCelebrationSeconds) {
        afterGoal(match, audio);
      }
      break;
    case PHASES.HALFTIME:
      if (match.phaseTimer > MATCH.halftimeSeconds) {
        match.half = 2;
        match.clock = MATCH.halfSeconds;
        match.kickoffTeam = match.kickoffTeam === 'home' ? 'away' : 'home';
        setPhase(match, PHASES.KICKOFF, audio);
        say(match, 'Second half — everything to play for.');
      }
      break;
    case PHASES.SHOOTOUT:
      updateShootout(match, input, audio, dt);
      break;
    case PHASES.FULLTIME:
    case PHASES.RESULTS:
    case PHASES.CUP:
    case PHASES.MENU:
    case PHASES.TEAM:
      break;
  }
}

function stepBallOnly(match, dt) {
  const events = stepBall(match.ball, dt, match.weather.ballFriction);
  for (const e of events) if (e === 'post') playPost(match._audio);
  void events;
}

function updateConfetti(match, dt) {
  for (const c of match.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 260 * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  match.confetti = match.confetti.filter((c) => c.life > 0 && c.y < 760);
}

function updateRain(match, dt) {
  if (!match.weather.rain) {
    match.rainDrops = [];
    return;
  }
  if (match.rainDrops.length < 90) {
    match.rainDrops.push({
      x: 60 + Math.random() * 1160,
      y: -20,
      v: 520 + Math.random() * 260,
    });
  }
  for (const d of match.rainDrops) {
    d.y += d.v * dt;
    d.x -= 60 * dt;
  }
  match.rainDrops = match.rainDrops.filter((d) => d.y < 740);
}

function burstConfetti(match, x, y, colors, n = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 320;
    match.confetti.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 160,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      color: colors[(Math.random() * colors.length) | 0],
      size: 4 + Math.random() * 5,
      life: 1.6 + Math.random() * 1.2,
    });
  }
}

// ---- open play ---------------------------------------------------------

function updatePlay(match, input, audio, dt) {
  match._audio = audio;
  if (match.paused) return;
  if (match.clockRunning) {
    match.clock -= dt;
    if (match.clock <= 0) {
      match.clock = 0;
      endHalf(match, audio);
      return;
    }
  }

  const ball = match.ball;
  const players = allPlayers(match);
  const carrier = players.find((p) => p.hasBall) || null;

  // The human plays the nearest outfielder to the ball on their team;
  // control switches the moment the ball changes hands or goes loose.
  switchControl(match, ball, carrier);

  // Human input drives the controlled player; everyone else thinks.
  for (const p of players) {
    if (p === match.controlled && p.team === 'home') {
      driveHuman(match, p, input, audio, dt);
    } else if (p.role === 'gk') {
      const ctx = makeCtx(match, dt, p);
      aiKeeper(p, ctx);
      stepPlayer(p, p._wantX || 0, p._wantY || 0, p._sprint || false, dt, clubRatings(match, p.team));
    } else {
      const ctx = makeCtx(match, dt, p);
      aiOutfield(p, ctx);
      stepPlayer(p, p._wantX || 0, p._wantY || 0, p._sprint || false, dt, clubRatings(match, p.team));
    }
  }

  // Bodies stay out of each other.
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      separatePlayers(players[i], players[j]);
    }
  }

  // The ball: dribbled by its carrier, or flying free.
  const owner = players.find((p) => p.hasBall) || null;
  if (owner) {
    dribbleBall(ball, owner);
  } else {
    const events = stepBall(ball, dt, match.weather.ballFriction);
    for (const e of events) {
      if (e === 'post') {
        playPost(audio);
        say(match, pick(COMMENTARY.nearMiss));
        match.excitement = Math.max(match.excitement, 0.6);
      }
    }
    // A loose ball is trapped by the first boots that reach it.
    const { player, distance } = nearestToBall(players, ball);
    if (player && distance < 26 && canTrap(player, ball)) {
      takeBall(match, player, ball, audio);
    }
    // A keeper smothers a slow ball in his box.
    for (const gk of [match.home[0], match.away[0]]) {
      if (dist(gk.x, gk.y, ball.x, ball.y) < 30 && ball.z < 20) {
        takeBall(match, gk, ball, audio);
        break;
      }
    }
  }

  // A shot on target tests the keeper: a dive, a save, or a goal.
  const scored = goalScored(ball);
  if (scored) {
    onGoal(match, scored, audio);
    return;
  }
  checkKeeperSave(match, ball, audio);
}

// The human's verbs: move, sprint, pass, through-ball, shoot (hold to
// charge), tackle. Mouse click shoots toward the pointer; the ball goes
// where the player aims, not where the code guesses.
function driveHuman(match, p, input, audio, dt) {
  const ball = match.ball;
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= mag;
    my /= mag;
  }
  stepPlayer(p, mx, my, input.sprint, dt, clubRatings(match, p.team));

  if (!p.hasBall) {
    // Off the ball: press the tackle button near the carrier to win it.
    if (input.tacklePressed) {
      const carrier = allPlayers(match).find((q) => q.hasBall && q.team !== p.team);
      if (carrier) {
        const res = tryTackle(p, carrier, ball);
        if (res === 'win') {
          match.stats.tackles += 1;
          say(match, pick(COMMENTARY.tackle));
          takeBall(match, p, ball, audio, true);
        }
      }
      input.tacklePressed = false;
    }
    return;
  }

  // On the ball: pass, through-ball, or shoot.
  if (input.passPressed) {
    input.passPressed = false;
    const mates = match.home.filter((q) => q !== p);
    const target = pickPassTarget(p, mates, true);
    if (target) {
      kickPass(ball, p, target.x, target.y);
      match.stats.passes += 1;
      playKick(audio, 0.8);
    }
  }
  if (input.throughPressed) {
    input.throughPressed = false;
    const runner = match.home.find((q) => q.role === 'fw' && q !== p) || match.home[4];
    kickThrough(ball, p, runner);
    match.stats.passes += 1;
    playKick(audio, 0.9);
  }
  if (input.shootReleased) {
    input.shootReleased = false;
    const charge = clamp(input.shootCharge || 0.4, 0.15, 1);
    const goalX = PITCH.x + PITCH.w;
    let aimY = PITCH.y + PITCH.h / 2;
    if (input.mouseX != null) {
      // Aim at the pointer: the goal mouth maps to the pointer's height.
      aimY = PITCH.y + PITCH.h / 2 + (input.mouseY - (PITCH.y + PITCH.h / 2)) * 0.6;
      aimY = clamp(aimY, PITCH.y + PITCH.h / 2 - PITCH.goalHalf + 8, PITCH.y + PITCH.h / 2 + PITCH.goalHalf - 8);
    } else {
      aimY += (Math.random() * 80 - 40);
    }
    kickShoot(ball, p, goalX, aimY, charge);
    match.stats.shots += 1;
    playKick(audio, 1);
    input.shootCharge = 0;
  }
  if (input.shootHeld) {
    input.shootCharge = clamp((input.shootCharge || 0) + dt * 0.9, 0, 1);
  }
}

function makeCtx(match, dt, player) {
  const players = allPlayers(match);
  const carrier = players.find((p) => p.hasBall) || null;
  const myTeam = player.team === 'home' ? match.home : match.away;
  const oppTeam = player.team === 'home' ? match.away : match.home;
  return {
    ball: match.ball,
    dt,
    hasBall: carrier,
    myTeam,
    oppTeam,
    attackingRight: player.team === 'home', // home attacks right, away attacks left
    ratings: clubRatings(match, player.team),
    onPass: (p, t) => {
      match.stats.passes += 1;
      void p; void t;
    },
    onShot: () => {
      match.stats.shots += 1;
    },
    onTackle: (p) => {
      match.stats.tackles += 1;
      say(match, pick(COMMENTARY.tackle));
      void p;
    },
  };
}

// Control follows the ball: the nearest home outfielder to it, and the
// human never controls the keeper.
function switchControl(match, ball, carrier) {
  if (match.phase !== PHASES.PLAY) return;
  const outfield = match.home.filter((p) => p.role !== 'gk');
  let best = null;
  let bestD = Infinity;
  for (const p of outfield) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (carrier && carrier.team === 'home' && carrier.role !== 'gk') best = carrier;
  if (best && best !== match.controlled) {
    if (match.controlled) match.controlled.controlled = false;
    match.controlled = best;
    best.controlled = true;
  }
}

function takeBall(match, player, ball, audio, silent) {
  const prev = allPlayers(match).find((p) => p.hasBall);
  if (prev) prev.hasBall = false;
  player.hasBall = true;
  ball.lastTouch = player;
  dribbleBall(ball, player);
  if (!silent) playKick(audio, 0.4);
}

// A shot heading for the goal: the keeper dives, and either the gloves
// win or the net ripples. A shot wide of the posts just flies out.
function checkKeeperSave(match, ball, audio) {
  const keeper = ball.vx > 0 ? match.away[0] : match.home[0];
  const goalX = ball.vx > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const midY = PITCH.y + PITCH.h / 2;
  const heading = ball.vx > 0 ? ball.vx > 420 : ball.vx < -420;
  const close = ball.vx > 0
    ? ball.x > goalX - 300
    : ball.x < goalX + 300;
  const onTarget = Math.abs(ball.y - midY) < PITCH.goalHalf + 6 && ball.z < 40;
  if (!heading || !close || !onTarget) return;
  if (keeper.diveTimer > 0) return;
  const saveChance = 0.42;
  if (Math.random() < saveChance) {
    keeper.dive = ball.y > midY ? 1 : -1;
    keeper.diveTimer = 0.6;
    ball.vx = -ball.vx * 0.25;
    ball.vy = (Math.random() - 0.5) * 260;
    ball.vz = 120;
    match.stats.saves += 1;
    playSave(audio);
    say(match, pick(COMMENTARY.save));
    match.excitement = Math.max(match.excitement, 0.65);
  } else {
    keeper.dive = ball.y > midY ? 1 : -1;
    keeper.diveTimer = 0.6;
  }
}

// ---- goals, halves, full time ------------------------------------------

function onGoal(match, side, audio) {
  const scorer = match.ball.lastTouch;
  if (side === 'home') match.scoreHome += 1;
  else match.scoreAway += 1;
  match.stats.goals += 1;
  match.lastScorer = scorer;
  match.goalSide = side;
  match.kickoffTeam = side === 'home' ? 'away' : 'home';
  const club = side === 'home' ? match.homeClub : match.awayClub;
  const gx = side === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  burstConfetti(match, gx, PITCH.y + PITCH.h / 2, [club.primary, club.trim, '#ffffff']);
  match.crowdJump = 1;
  match.excitement = 1;
  for (const p of side === 'home' ? match.home : match.away) {
    if (p.role !== 'gk') p.celebrating = MATCH.goalCelebrationSeconds;
  }
  setPhase(match, PHASES.GOAL, audio);
  playGoal(audio);
  say(match, pick(COMMENTARY.goal));
  say(match, `${club.chant} — ${match.scoreHome}-${match.scoreAway}, ${scorer ? scorer.name : ''} scores!`);
  match.events.push({ type: 'goal', side, score: `${match.scoreHome}-${match.scoreAway}` });
}

function afterGoal(match, audio) {
  match.confetti = [];
  if (match.clock <= 0) {
    endHalf(match, audio);
    return;
  }
  setPhase(match, PHASES.KICKOFF, audio);
  playWhistle(audio, 1);
}

function endHalf(match, audio) {
  playWhistle(audio, match.half === 1 ? 2 : 3, match.half === 2);
  if (match.half === 1) {
    match.half = 2;
    setPhase(match, PHASES.HALFTIME, audio);
    say(match, pick(COMMENTARY.halftime));
    say(match, `Half-time: ${match.homeClub.short} ${match.scoreHome} — ${match.scoreAway} ${match.awayClub.short}`);
  } else {
    endMatch(match, audio);
  }
}

function endMatch(match, audio) {
  match.clockRunning = false;
  say(match, pick(COMMENTARY.fulltime));
  if (match.scoreHome === match.scoreAway) {
    startShootout(match, audio);
    return;
  }
  finishMatch(match, audio);
}

// The winner is decided: cup brackets advance, or the results screen.
function finishMatch(match, audio) {
  const homeWon = match.scoreHome > match.scoreAway;
  if (match.mode.id === 'cup' && match.cup) {
    advanceCup(match, homeWon, audio);
    return;
  }
  match.phase = PHASES.RESULTS;
  match.phaseTimer = 0;
  playWhistle(audio, 3, true);
}

function advanceCup(match, homeWon, audio) {
  const cup = match.cup;
  if (cup.round === 'semi') {
    cup.semiScore = `${match.scoreHome}-${match.scoreAway}`;
    cup.bracket[0].done = true;
    if (homeWon) {
      cup.finalOpponent = cup.bracket[1].away;
      cup.bracket[2].home = match.homeClub;
      cup.bracket[2].away = cup.bracket[1].away;
    } else {
      match.phase = PHASES.RESULTS;
      match.phaseTimer = 0;
      say(match, 'Knocked out in the semi-final. The cup goes on without you.');
      return;
    }
    cup.round = 'final';
    match.awayClub = cup.finalOpponent;
    match.phase = PHASES.CUP;
    match.phaseTimer = 0;
    say(match, `You are in the final! ${match.homeClub.name} vs ${cup.finalOpponent.name}.`);
    void audio;
  } else {
    cup.finalScore = `${match.scoreHome}-${match.scoreAway}`;
    cup.bracket[2].done = true;
    cup.champion = homeWon;
    match.phase = PHASES.RESULTS;
    match.phaseTimer = 0;
    if (homeWon) {
      say(match, pick(COMMENTARY.cupWin));
      burstConfetti(match, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, [match.homeClub.primary, match.homeClub.trim, '#ffffff'], 160);
      playGoal(audio);
    } else {
      say(match, 'Beaten in the final. So close — the cup slips away.');
    }
  }
}

// ---- penalties -----------------------------------------------------------

function startShootout(match, audio) {
  match.shootout = {
    kicks: [],
    homeKicks: 0,
    awayKicks: 0,
    turn: 'home',
    aim: 0.5,
    power: 0,
    state: 'aim',
    timer: 0,
    result: null,
    decided: false,
  };
  match.phase = PHASES.SHOOTOUT;
  match.phaseTimer = 0;
  setupShootoutKick(match);
  say(match, pick(COMMENTARY.shootout));
  playWhistle(audio, 1);
}

function setupShootoutKick(match) {
  const so = match.shootout;
  buildSquads(match);
  const keeper = so.turn === 'home' ? match.away[0] : match.home[0];
  const shooter = so.turn === 'home' ? match.home[3] : match.away[3];
  shooter.x = PITCH.x + PITCH.w * 0.62;
  shooter.y = PITCH.y + PITCH.h / 2;
  shooter.facing = 0;
  keeper.x = PITCH.x + PITCH.w - 8;
  keeper.y = PITCH.y + PITCH.h / 2;
  resetBall(match.ball, shooter.x + 24, shooter.y);
  shooter.hasBall = true;
  match.ball.lastTouch = shooter;
  so.state = 'aim';
  so.timer = 0;
  so.aim = 0.5;
  so.power = 0;
}

function updateShootout(match, input, audio, dt) {
  const so = match.shootout;
  so.timer += dt;
  if (so.state === 'aim') {
    // The aim marker sweeps the goal mouth; the player stops it with a
    // key, then power climbs — release to shoot. The AI takes its kicks.
    if (so.turn === 'home') {
      so.aim = 0.5 + 0.42 * Math.sin(so.timer * 2.4);
      if (input.shootPressed) {
        input.shootPressed = false;
        so.state = 'power';
        so.timer = 0;
      }
    } else {
      if (so.timer > 0.9) {
        so.aim = 0.08 + Math.random() * 0.84;
        so.state = 'power';
        so.timer = 0;
      }
    }
  } else if (so.state === 'power') {
    if (so.turn === 'home') {
      so.power = 0.5 + 0.5 * Math.abs(Math.sin(so.timer * 3.2));
      if (input.shootReleased) {
        input.shootReleased = false;
        takeShootoutKick(match, audio);
      }
    } else if (so.timer > 0.5) {
      so.power = 0.5 + Math.random() * 0.5;
      takeShootoutKick(match, audio);
    }
  } else if (so.state === 'done') {
    stepBall(match.ball, dt, match.weather.ballFriction);
    if (so.timer > 1.6 && !so.decided) {
      nextShootoutKick(match, audio);
    }
  }
}

function takeShootoutKick(match, audio) {
  const so = match.shootout;
  const shooter = so.turn === 'home' ? match.home[3] : match.away[3];
  const keeper = so.turn === 'home' ? match.away[0] : match.home[0];
  const midY = PITCH.y + PITCH.h / 2;
  const aimY = midY + (so.aim - 0.5) * 2 * (PITCH.goalHalf - 10);
  const goalX = PITCH.x + PITCH.w;
  const power = 0.6 + so.power * 0.5;
  kickShoot(match.ball, shooter, goalX, aimY, power);
  playKick(audio, 1);
  // The keeper guesses: he reads the run-up right a little over half
  // the time, and a well-placed kick beats him anyway.
  const keeperSide = Math.random() < 0.58 ? (aimY > midY ? 1 : -1) : (aimY > midY ? -1 : 1);
  const placed = Math.abs(aimY - midY) > 34;
  const scored = !(keeperSide === (aimY > midY ? 1 : -1) && !placed);
  keeper.dive = keeperSide;
  keeper.diveTimer = 0.7;
  so.result = scored ? 'goal' : 'save';
  so.state = 'done';
  so.timer = 0;
  if (so.turn === 'home') {
    so.homeKicks += 1;
    if (scored) match.scoreHome += 1;
  } else {
    so.awayKicks += 1;
    if (scored) match.scoreAway += 1;
  }
  so.kicks.push({ turn: so.turn, scored });
  if (scored) {
    playGoal(audio);
    burstConfetti(match, goalX, midY, [match.homeClub.primary, match.homeClub.trim, '#ffffff'], 50);
    say(match, 'Penalty scored! The crowd roars!');
  } else {
    playSave(audio);
    say(match, 'Saved! The keeper is the hero!');
  }
}

function nextShootoutKick(match, audio) {
  const so = match.shootout;
  const homeTaken = so.kicks.filter((k) => k.turn === 'home').length;
  const awayTaken = so.kicks.filter((k) => k.turn === 'away').length;
  const homeGoals = so.kicks.filter((k) => k.turn === 'home' && k.scored).length;
  const awayGoals = so.kicks.filter((k) => k.turn === 'away' && k.scored).length;
  const homeLeft = MATCH.shootoutKicks - homeTaken;
  const awayLeft = MATCH.shootoutKicks - awayTaken;
  const decided =
    homeGoals > awayGoals + awayLeft || awayGoals > homeGoals + homeLeft ||
    (homeTaken >= MATCH.shootoutKicks && awayTaken >= MATCH.shootoutKicks);
  if (decided) {
    so.decided = true;
    finishMatch(match, audio);
    return;
  }
  so.turn = so.turn === 'home' ? 'away' : 'home';
  setupShootoutKick(match);
}

// ---- shooting practice ---------------------------------------------------

function updatePractice(match, input, audio, dt) {
  const pr = match.practice;
  if (!pr || pr.result) {
    if (pr && pr.result && match.phaseTimer > 1.4) {
      if (pr.shot > pr.total) {
        match.phase = PHASES.RESULTS;
        match.phaseTimer = 0;
        if (pr.scored > match.best.practice) match.best.practice = pr.scored;
        say(match, `Practice done: ${pr.scored} of ${pr.total}. Best: ${match.best.practice}.`);
        return;
      }
      setupPracticeShot(match);
      match.phaseTimer = 0;
    }
    return;
  }
  // Aim with the mouse or the arrow keys, hold shoot to charge, release.
  const keeper = match.away[0];
  const shooter = match.home[3];
  if (input.mouseX != null) {
    shooter.facing = Math.atan2(input.mouseY - shooter.y, input.mouseX - shooter.x);
  }
  if (input.shootHeld) {
    pr.power = clamp(pr.power + dt * 0.9, 0, 1);
  }
  if (input.shootReleased) {
    input.shootReleased = false;
    const midY = PITCH.y + PITCH.h / 2;
    const aimY = input.mouseY != null
      ? clamp(midY + (input.mouseY - midY) * 0.6, midY - PITCH.goalHalf + 8, midY + PITCH.goalHalf - 8)
      : midY + (Math.random() * 80 - 40);
    kickShoot(match.ball, shooter, PITCH.x + PITCH.w, aimY, 0.4 + pr.power * 0.6);
    playKick(audio, 1);
    pr.result = 'flying';
    pr.aimY = aimY;
    // The practice keeper reads the shot like a real one.
    const keeperSide = Math.random() < 0.5 ? (aimY > midY ? 1 : -1) : (aimY > midY ? -1 : 1);
    keeper.dive = keeperSide;
    keeper.diveTimer = 0.7;
    pr.keeperSide = keeperSide;
  }
  if (pr.result === 'flying') {
    const events = stepBall(match.ball, dt, match.weather.ballFriction);
    for (const e of events) if (e === 'post') playPost(audio);
    const scored = goalScored(match.ball);
    if (scored === 'home') {
      pr.scored += 1;
      pr.result = 'goal';
      pr.shot += 1;
      match.phaseTimer = 0;
      playGoal(audio);
      burstConfetti(match, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, [match.homeClub.primary, '#ffffff'], 50);
      say(match, `Shot ${pr.shot - 1} of ${pr.total}: GOAL!`);
    } else if (match.ball.x > PITCH.x + PITCH.w + 4 || Math.abs(match.ball.vx) < 5) {
      pr.result = 'miss';
      pr.shot += 1;
      match.phaseTimer = 0;
      playSave(audio);
      say(match, `Shot ${pr.shot - 1} of ${pr.total}: saved or wide.`);
    }
  }
}
