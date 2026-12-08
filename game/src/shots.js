// VOLTA KINGS — shots.js
// One job: staged scenes for the screenshots. Each shot is a real frame
// of the game — the same render code, the same match object, the same
// physics — with the players, the ball, the score and the clock placed
// deterministically from a fixed seed, so the screenshots are identical
// every run and show the game at its best: kickoff, open play, a goal,
// and the full-time screen. Nothing here is edited or composited; the
// screenshots are renders of the game's own code.

import { PITCH, MATCH, mulberry32, clamp } from './config.js';
import { buildSquads, PHASES } from './match.js';
import { dribbleBall, resetBall } from './physics.js';

// Place the outfielders in a believable open-play shape: the home side
// building an attack down the right, the away side dropped into shape.
function openPlayShape(match, rnd) {
  const spots = [
    // home: gk, df, df, fw, fw
    [0.06, 0.5], [0.3, 0.3], [0.28, 0.68], [0.58, 0.32], [0.52, 0.62],
    // away: gk, df, df, fw, fw
    [0.94, 0.5], [0.72, 0.28], [0.7, 0.7], [0.42, 0.45], [0.38, 0.58],
  ];
  const players = [...match.home, ...match.away];
  players.forEach((p, i) => {
    const [fx, fy] = spots[i];
    p.x = PITCH.x + PITCH.w * fx + (rnd() - 0.5) * 24;
    p.y = PITCH.y + PITCH.h * fy + (rnd() - 0.5) * 24;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.stamina = 55 + rnd() * 45;
  });
}

function giveBall(match, player, x, y) {
  for (const p of [...match.home, ...match.away]) p.hasBall = false;
  resetBall(match.ball, x, y);
  player.hasBall = true;
  player.facing = 0;
  dribbleBall(match.ball, player);
  match.ball.lastTouch = player;
}

// Each shot sets the match to one moment and leaves it there. The main
// loop keeps rendering (crowd, ticker, rain) but the phase timer is held
// so the moment never advances past the frame we want.
export function stageShot(match, name) {
  const rnd = mulberry32(20261207);
  buildSquads(match);
  match.homeClub = match.homeClub;
  match.controlled = match.home[3];
  match.controlled.controlled = true;

  switch (name) {
    case 'kickoff': {
      match.phase = PHASES.KICKOFF;
      match.phaseTimer = 0.4;
      match.scoreHome = 0;
      match.scoreAway = 0;
      match.half = 1;
      match.clock = MATCH.halfSeconds;
      match.ticker = 'And we are underway at the Volta street arena!';
      match.tickerTimer = 4;
      break;
    }
    case 'play': {
      match.phase = PHASES.PLAY;
      match.phaseTimer = 0;
      match.scoreHome = 1;
      match.scoreAway = 0;
      match.half = 2;
      match.clock = 72;
      match.clockRunning = false;
      openPlayShape(match, rnd);
      const carrier = match.home[3];
      giveBall(match, carrier, PITCH.x + PITCH.w * 0.58, PITCH.y + PITCH.h * 0.42);
      carrier.facing = -0.3;
      const chaser = match.away[3];
      chaser.x = carrier.x - 46;
      chaser.y = carrier.y + 30;
      chaser.facing = 0;
      match.ticker = 'Rimba Rovers building down the right — the crowd is on its feet!';
      match.tickerTimer = 4;
      match.excitement = 0.55;
      break;
    }
    case 'goal': {
      match.phase = PHASES.GOAL;
      match.phaseTimer = 0.9;
      match.scoreHome = 2;
      match.scoreAway = 1;
      match.half = 2;
      match.clock = 34;
      match.clockRunning = false;
      openPlayShape(match, rnd);
      const scorer = match.home[4];
      scorer.x = PITCH.x + PITCH.w - 190;
      scorer.y = PITCH.y + PITCH.h / 2 - 30;
      scorer.celebrating = 2.4;
      scorer.facing = 0;
      match.home[3].celebrating = 2.4;
      match.home[3].x = scorer.x - 60;
      match.home[3].y = scorer.y + 50;
      match.lastScorer = scorer;
      match.goalSide = 'home';
      match.ball.x = PITCH.x + PITCH.w + 12;
      match.ball.y = PITCH.y + PITCH.h / 2 + 6;
      match.ball.vx = 40;
      match.ball.vy = 0;
      match.ball.lastTouch = scorer;
      const keeper = match.away[0];
      keeper.dive = 1;
      keeper.diveTimer = 0.5;
      keeper.x = PITCH.x + PITCH.w - 10;
      keeper.y = PITCH.y + PITCH.h / 2 + 44;
      for (let i = 0; i < 110; i++) {
        match.confetti.push({
          x: PITCH.x + PITCH.w - 40 + (rnd() - 0.5) * 260,
          y: PITCH.y + 40 + rnd() * 200,
          vx: (rnd() - 0.5) * 120,
          vy: 40 + rnd() * 120,
          rot: rnd() * Math.PI,
          vr: (rnd() - 0.5) * 8,
          color: ['#1fae59', '#f5d90a', '#ffffff', '#e63946'][(rnd() * 4) | 0],
          size: 4 + rnd() * 5,
          life: 2.5,
        });
      }
      match.crowdJump = 1;
      match.excitement = 1;
      match.ticker = 'GOAL! A finish to remember — the street goes wild!';
      match.tickerTimer = 4;
      break;
    }
    case 'results': {
      match.phase = PHASES.RESULTS;
      match.phaseTimer = 0;
      match.scoreHome = 3;
      match.scoreAway = 1;
      match.half = 2;
      match.clock = 0;
      match.clockRunning = false;
      match.stats = { passes: 47, shots: 9, tackles: 12, saves: 3, goals: 4 };
      match.ticker = 'Full time! What a street battle that was!';
      match.tickerTimer = 4;
      break;
    }
    case 'shootout': {
      match.phase = PHASES.SHOOTOUT;
      match.phaseTimer = 0;
      match.scoreHome = 2;
      match.scoreAway = 2;
      match.half = 2;
      match.clock = 0;
      match.shootout = {
        kicks: [
          { turn: 'home', scored: true },
          { turn: 'away', scored: true },
          { turn: 'home', scored: false },
        ],
        homeKicks: 2,
        awayKicks: 1,
        turn: 'away',
        aim: 0.72,
        power: 0.65,
        state: 'aim',
        timer: 1.2,
        result: null,
        decided: false,
      };
      const shooter = match.away[3];
      shooter.x = PITCH.x + PITCH.w * 0.62;
      shooter.y = PITCH.y + PITCH.h / 2;
      const keeper = match.home[0];
      keeper.x = PITCH.x + 8;
      keeper.y = PITCH.y + PITCH.h / 2;
      giveBall(match, shooter, shooter.x + 24, shooter.y);
      match.ticker = 'Penalties. Five kicks each. Nerves of steel needed.';
      match.tickerTimer = 4;
      match.excitement = 0.75;
      break;
    }
    case 'menu':
    default: {
      match.phase = PHASES.MENU;
      match.menuIndex = 3;
      match.ticker = 'Welcome to Volta Kings — pick your club and play.';
      match.tickerTimer = 4;
      break;
    }
  }
  match.paused = false;
  void clamp;
}

// The four screenshots the entry ships, in order — the first by name is
// the cover, so the kickoff frame leads.
export const SHOT_LIST = [
  { name: '1-play.jpg', query: '?shot=play&seed=1' },
  { name: '2-kickoff.jpg', query: '?shot=kickoff&seed=1' },
  { name: '3-goal.jpg', query: '?shot=goal&seed=1' },
  { name: '4-results.jpg', query: '?shot=results&seed=1' },
];
