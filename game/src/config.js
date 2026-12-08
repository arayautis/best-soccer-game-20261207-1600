// VOLTA KINGS — config.js
// One job: every tunable number, every club, every mode, every weather
// preset and every line of commentary the game ships with. Nothing here
// touches the canvas or the network; the other modules read these tables
// and the match plays out of them.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch lives inside the crowd ring. Goals sit on the left and right
// edges so the play reads left-to-right, like a TV broadcast.
export const PITCH = {
  x: 96,
  y: 96,
  w: 1088,
  h: 528,
  goalDepth: 34,
  goalHalf: 62,
  lineWidth: 3,
  stripeCount: 12,
};

// Physics, tuned by play-testing: the ball should travel, not teleport.
export const PHYSICS = {
  ballRadius: 9,
  ballFriction: 0.985, // per frame at 60fps, on dry grass
  ballRainFriction: 0.978, // rain makes the ball skid and die sooner
  ballBounce: 0.62, // off the street walls that keep play flowing
  ballMaxSpeed: 980,
  passSpeed: 620,
  throughBallSpeed: 760,
  shootSpeed: 940,
  shootChargeMax: 1.6, // holding shoot charges the shot up to this
  playerRadius: 15,
  playerAccel: 1500,
  playerMaxSpeed: 235,
  sprintMultiplier: 1.38,
  staminaDrain: 26, // per second of sprinting
  staminaRegen: 15, // per second while not sprinting
  staminaTiredBelow: 25, // under this, top speed drops hard
  tackleRange: 34,
  tackleCooldown: 0.9,
  stealChance: 0.62, // a clean tackle wins the ball this often
  gkDiveSpeed: 520,
  gkReach: 46,
};

// A match is two short halves so a full game fits a coffee break.
export const MATCH = {
  halfSeconds: 120,
  halves: 2,
  halftimeSeconds: 6,
  goalCelebrationSeconds: 3.2,
  shootoutKicks: 5,
  maxPlayersPerTeam: 5, // 1 keeper + 4 outfield, street rules
};

// The four clubs of the Volta Kings street league. Each has a home kit,
// an away kit, a personality (pace / passing / shooting / defence) and a
// chant the crowd sings when they score. All names are invented.
export const CLUBS = [
  {
    id: 'rimba',
    name: 'Rimba Rovers',
    short: 'RIM',
    city: 'Rimba District',
    primary: '#1fae59',
    secondary: '#0b3d20',
    trim: '#f5d90a',
    skinTones: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d'],
    ratings: { pace: 82, passing: 78, shooting: 74, defence: 80 },
    chant: 'RIM-BA! RIM-BA! ROVERS!',
    motto: 'Run the jungle, own the street.',
    star: 'Bima "Si Kilat" Santoso',
  },
  {
    id: 'pelabuhan',
    name: 'Pelabuhan Pirates',
    short: 'PEL',
    city: 'Old Harbour',
    primary: '#2563eb',
    secondary: '#0f2a5c',
    trim: '#ffffff',
    skinTones: ['#8d5524', '#c68642', '#e0ac69', '#a0663a'],
    ratings: { pace: 76, passing: 84, shooting: 79, defence: 77 },
    chant: 'SAIL! SAIL! PIRATES!',
    motto: 'Pass it like the tide comes in.',
    star: 'Dimas "Sang Nakhoda" Prasetyo',
  },
  {
    id: 'kota',
    name: 'Kota Kings',
    short: 'KOT',
    city: 'Kota Centre',
    primary: '#dc2626',
    secondary: '#4c0519',
    trim: '#fbbf24',
    skinTones: ['#6b4226', '#8d5524', '#c68642', '#e0ac69'],
    ratings: { pace: 80, passing: 76, shooting: 86, defence: 74 },
    chant: 'KINGS! KINGS! KOTA!',
    motto: 'Shoot first, apologise never.',
    star: 'Raka "Si Meriam" Wijaya',
  },
  {
    id: 'pantai',
    name: 'Pantai Surfers',
    short: 'PAN',
    city: 'Pantai Beach',
    primary: '#0d9488',
    secondary: '#134e4a',
    trim: '#fde68a',
    skinTones: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d'],
    ratings: { pace: 86, passing: 80, shooting: 76, defence: 72 },
    chant: 'WAVE! WAVE! SURFERS!',
    motto: 'Ride the pace, catch the wave.',
    star: 'Sinta "Ombak" Maharani',
  },
];

// Squad templates: role, home spot (fractions of the pitch, attack to the
// right for the home side), number and a street nickname each. The away
// side mirrors them. Keepers are always AI; the human plays outfield.
export const SQUAD_TEMPLATE = [
  { role: 'gk', homeX: 0.045, homeY: 0.5, number: 1, name: 'Gatot' },
  { role: 'df', homeX: 0.24, homeY: 0.28, number: 4, name: 'Joko' },
  { role: 'df', homeX: 0.24, homeY: 0.72, number: 3, name: 'Agus' },
  { role: 'fw', homeX: 0.46, homeY: 0.35, number: 9, name: 'Bima' },
  { role: 'fw', homeX: 0.46, homeY: 0.65, number: 10, name: 'Raka' },
];

// How the game is played: three ways in, one cup to lift.
export const MODES = {
  quick: {
    id: 'quick',
    name: 'Quick Match',
    blurb: 'One match, two 2-minute halves. Draw? Penalties decide it.',
    halves: 2,
    cup: false,
  },
  cup: {
    id: 'cup',
    name: 'Volta Cup',
    blurb: 'Semi-final then final. Lift the cup or go home.',
    halves: 2,
    cup: true,
  },
  practice: {
    id: 'practice',
    name: 'Shooting Practice',
    blurb: 'Ten shots, one keeper, no clock. Beat your best.',
    halves: 0,
    cup: false,
  },
};

// Day, dusk, night under the floodlights, and rain on the street.
export const WEATHERS = {
  day: {
    id: 'day',
    name: 'Sunny Day',
    sky: '#7ec8e3',
    grassA: '#3aa655',
    grassB: '#35994e',
    crowd: '#e8e4d8',
    light: 1.0,
    rain: false,
    ballFriction: PHYSICS.ballFriction,
  },
  dusk: {
    id: 'dusk',
    name: 'Golden Dusk',
    sky: '#e8975a',
    grassA: '#2f8f46',
    grassB: '#2b8440',
    crowd: '#d8cbb8',
    light: 0.92,
    rain: false,
    ballFriction: PHYSICS.ballFriction,
  },
  night: {
    id: 'night',
    name: 'Night Floodlights',
    sky: '#101a33',
    grassA: '#2b7a3e',
    grassB: '#276f39',
    crowd: '#232c44',
    light: 0.85,
    rain: false,
    ballFriction: PHYSICS.ballFriction,
  },
  rain: {
    id: 'rain',
    name: 'Street Rain',
    sky: '#5b6b7a',
    grassA: '#2f8f46',
    grassB: '#2b8440',
    crowd: '#5a6470',
    light: 0.9,
    rain: true,
    ballFriction: PHYSICS.ballRainFriction,
  },
};

// The crowd's voice: short lines the ticker prints as the match turns.
export const COMMENTARY = {
  kickoff: [
    'And we are underway at the Volta street arena!',
    'The crowd is on its feet — this one matters.',
    'Both teams out, the street is buzzing tonight.',
  ],
  goal: [
    'GOAL! The net ripples and the crowd erupts!',
    'GOAL! A finish to remember — the street goes wild!',
    'GOAL! Top corner, no chance for the keeper!',
    'GOAL! The chant rolls around the arena!',
  ],
  save: [
    'What a save! The keeper flies across his line!',
    'Denied! The keeper reads it all the way!',
    'Huge stop — the crowd gasps, then roars!',
  ],
  nearMiss: [
    'Inches wide! The crowd holds its breath!',
    'Off the post! So close to a goal!',
    'Just over the bar — the groan says it all!',
  ],
  tackle: [
    'A crunching tackle wins it back!',
    'Brilliant interception — the break is on!',
    'He nicks it away and the crowd loves it!',
  ],
  halftime: [
    'Half-time. Catch your breath — the second half is coming.',
    'The whistle blows for half-time. What a half!',
  ],
  fulltime: [
    'Full time! What a street battle that was!',
    'The final whistle — the arena is on its feet!',
  ],
  shootout: [
    'Penalties. Five kicks each. Nerves of steel needed.',
    'It comes down to this — spot kicks under the lights.',
  ],
  cupWin: [
    'CHAMPIONS! The Volta Cup is theirs!',
    'They lift the cup and the street erupts!',
  ],
};

// Crowd chants tied to the moment, drawn from the club that scores.
export function chantFor(club, moment) {
  if (moment === 'goal') return club.chant;
  if (moment === 'save') return 'OOOH! WHAT A SAVE!';
  return 'VOL-TA! VOL-TA! KINGS!';
}

// Formation spots as pitch fractions, mirrored for the away side.
export function homeSpot(template, attackingRight) {
  const x = attackingRight ? template.homeX : 1 - template.homeX;
  return { fx: x, fy: template.homeY };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// A tiny seeded RNG so staged screenshots are identical every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
