// VOLTA KINGS — main.js
// One job: wire everything together and run the frame loop. It owns the
// canvas, the clock, the menu keys, and the handoff between the menu and
// the match. The game logic lives in match.js, the drawing in render.js,
// the thinking in ai.js — this file only connects them and keeps time.

import { VIEW_W, VIEW_H, CLUBS, MODES, WEATHERS } from './config.js';
import { makeMatch, updateMatch, startMatch, PHASES, say } from './match.js';
import { makeInput, bindInput, endFrameInput } from './input.js';
import { makeAudio, ensureAudio, setMuted, playClick, playWhistle } from './audio.js';
import {
  makeCrowd, drawSky, drawCrowd, drawPitch, drawPlayer, drawBall,
  drawConfetti, drawRain, drawScoreboard, drawTicker, drawControlsHint,
  drawChargeMeter, drawAnnouncement, drawMenu, drawCup, drawResults,
  drawShootout, drawPaused,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const match = makeMatch();
const input = makeInput();
const audio = makeAudio();
const crowd = makeCrowd(20261207);

// The screenshot harness drives the game through the URL: ?shot=kickoff
// stages one moment and holds it, so a screenshot is a real render of
// the game's own code, frozen at its best frame.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const staged = Boolean(shotName);
if (staged) {
  match.homeClub = CLUBS[0];
  match.awayClub = CLUBS[2];
  match.mode = MODES.quick;
  match.weather = WEATHERS.day;
  stageShot(match, shotName);
  // A staged frame never advances the match: the screenshot is the frame.
  match._staged = true;
}

let lastTime = performance.now();
let time = 0;

// ---- menu ---------------------------------------------------------------

const clubList = CLUBS;
const modeList = [MODES.quick, MODES.cup, MODES.practice];
const weatherList = [WEATHERS.day, WEATHERS.dusk, WEATHERS.night, WEATHERS.rain];

function cycle(list, index, dir) {
  return (index + dir + list.length) % list.length;
}

function menuConfirm() {
  ensureAudio(audio);
  playClick(audio, true);
  if (match.phase === PHASES.MENU) {
    if (match.menuIndex < 3) {
      match.menuIndex += 1;
      return;
    }
    // Play: the menu's choices become the match's.
    match.mode = modeList[match.modeIndex];
    match.weather = weatherList[match.weatherIndex];
    match.homeClub = clubList[match.teamIndex];
    const awayPool = clubList.filter((c) => c !== match.homeClub);
    match.awayClub = awayPool[(match.teamIndex + 1) % awayPool.length];
    match.cup = null;
    startMatch(match, audio);
  } else if (match.phase === PHASES.CUP) {
    startMatch(match, audio);
  } else if (match.phase === PHASES.RESULTS) {
    match.phase = PHASES.MENU;
    match.menuIndex = 3;
    match.cup = null;
    say(match, 'Welcome back — pick your club and play again.');
  }
}

function menuMove(dir) {
  ensureAudio(audio);
  playClick(audio);
  if (match.phase !== PHASES.MENU) return;
  match.menuIndex = Math.max(0, Math.min(3, match.menuIndex + dir));
}

function menuAdjust(dir) {
  ensureAudio(audio);
  playClick(audio);
  if (match.phase !== PHASES.MENU) return;
  if (match.menuIndex === 0) {
    match.teamIndex = cycle(clubList, match.teamIndex, dir);
    match.homeClub = clubList[match.teamIndex];
  } else if (match.menuIndex === 1) {
    match.modeIndex = cycle(modeList, match.modeIndex, dir);
    match.mode = modeList[match.modeIndex];
  } else if (match.menuIndex === 2) {
    match.weatherIndex = cycle(weatherList, match.weatherIndex, dir);
    match.weather = weatherList[match.weatherIndex];
  }
}

bindInput(input, {
  canvasRect: () => canvas.getBoundingClientRect(),
  onMute: () => {
    match.muted = !match.muted;
    setMuted(audio, match.muted);
  },
  onPause: () => {
    if (match.phase === PHASES.PLAY || match.phase === PHASES.SHOOTOUT) {
      match.paused = !match.paused;
      ensureAudio(audio);
    }
  },
  onRestart: () => {
    if (match.phase === PHASES.PLAY || match.phase === PHASES.RESULTS || match.paused) {
      match.paused = false;
      startMatch(match, audio);
    }
  },
  onConfirm: () => menuConfirm(),
  onMenuUp: () => menuMove(-1),
  onMenuDown: () => menuMove(1),
  onMenuLeft: () => menuAdjust(-1),
  onMenuRight: () => menuAdjust(1),
  onClick: () => {
    ensureAudio(audio);
    if (match.phase === PHASES.MENU || match.phase === PHASES.RESULTS || match.phase === PHASES.CUP) {
      menuConfirm();
    }
  },
});

// First gesture unlocks audio even before the menu is confirmed.
window.addEventListener('pointerdown', () => ensureAudio(audio), { once: true });
window.addEventListener('keydown', () => ensureAudio(audio), { once: true });

// ---- the frame loop ------------------------------------------------------

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  time += dt;

  // A staged screenshot frame: render once, never advance the match.
  if (match._staged) {
    render(time);
    requestAnimationFrame(frame);
    return;
  }

  if (!match.paused) {
    updateMatch(match, input, audio, dt);
  }
  render(time);
  endFrameInput(input);
  requestAnimationFrame(frame);
}

function render(t) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const phase = match.phase;

  if (phase === PHASES.MENU) {
    drawMenu(ctx, match, crowd, t);
    return;
  }
  if (phase === PHASES.CUP) {
    drawSky(ctx, match, t);
    drawCrowd(ctx, match, crowd, t);
    drawPitch(ctx, match);
    drawCup(ctx, match);
    return;
  }
  if (phase === PHASES.RESULTS) {
    drawSky(ctx, match, t);
    drawCrowd(ctx, match, crowd, t);
    drawPitch(ctx, match);
    drawResults(ctx, match);
    drawTicker(ctx, match);
    return;
  }

  // Every playing phase shares the same scene: sky, crowd, pitch, then
  // the players and the ball, then the overlays that belong to the phase.
  drawSky(ctx, match, t);
  drawCrowd(ctx, match, crowd, t);
  drawPitch(ctx, match);
  const players = [...match.home, ...match.away];
  for (const p of players) drawPlayer(ctx, match, p, t);
  drawBall(ctx, match, t);
  drawConfetti(ctx, match);
  drawRain(ctx, match);
  drawScoreboard(ctx, match);
  drawTicker(ctx, match);
  drawControlsHint(ctx, match);
  drawChargeMeter(ctx, match, input);
  drawAnnouncement(ctx, match, t);
  if (phase === PHASES.SHOOTOUT) drawShootout(ctx, match);
  if (match.paused) drawPaused(ctx);
}

// The game starts on the menu, with the street arena already behind it —
// unless a staged screenshot holds one moment still.
if (!staged) {
  match.phase = PHASES.MENU;
  match.menuIndex = 3;
}
requestAnimationFrame(frame);

// A handle for the screenshot harness and for debugging in the console.
window.__volta = { match, input, audio, stageShot, startMatch };
