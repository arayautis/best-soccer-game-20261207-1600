// VOLTA KINGS — audio.js
// One job: every sound the game makes, synthesized live with WebAudio.
// No audio files ship in the repo: the kick thump, the referee's whistle,
// the crowd's roar and the goal horn are all built from oscillators and
// filtered noise at run time. The crowd has a mood — it swells when the
// ball nears a goal and erupts when it crosses the line.

export function makeAudio() {
  return {
    ctx: null,
    master: null,
    muted: false,
    crowdGain: null,
    crowdSource: null,
    crowdLevel: 0.12, // 0..1, the match module drives this
    crowdTarget: 0.12,
    enabled: false,
  };
}

// Browsers only let audio start after a user gesture; call this from the
// first key or click and the game stays silent before that, by design.
export function ensureAudio(audio) {
  if (audio.enabled) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.9;
    audio.master.connect(audio.ctx.destination);
    startCrowdBed(audio);
    audio.enabled = true;
    return true;
  } catch {
    return false;
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master && audio.ctx) {
    audio.master.gain.setTargetAtTime(muted ? 0 : 0.9, audio.ctx.currentTime, 0.05);
  }
}

// The crowd bed: looped brown noise through a low-pass filter, its level
// following crowdTarget. It never stops — it breathes with the match.
function startCrowdBed(audio) {
  const ctx = audio.ctx;
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start();
  audio.crowdSource = source;
  audio.crowdGain = gain;
}

// Each frame the match tells the crowd how excited to be; the bed follows.
export function updateCrowd(audio, dt) {
  if (!audio.enabled || !audio.crowdGain) return;
  audio.crowdLevel += (audio.crowdTarget - audio.crowdLevel) * Math.min(1, dt * 2.5);
  const g = 0.03 + audio.crowdLevel * 0.22;
  audio.crowdGain.gain.setTargetAtTime(g, audio.ctx.currentTime, 0.1);
}

// A short thump: a sine that drops from 160 Hz to 55 Hz in 90 ms.
export function playKick(audio, power = 1) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(52, t + 0.09);
  gain.gain.setValueAtTime(0.5 * power, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + 0.14);
}

// The referee's whistle: two blasts of a 2.2 kHz square-ish tone with a
// little vibrato, the way a real pea whistle warbles.
export function playWhistle(audio, blasts = 1, long = false) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const blow = (start, dur) => {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2250;
    lfo.type = 'sine';
    lfo.frequency.value = 32;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
    gain.gain.setValueAtTime(0.16, start + dur - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    lfo.start(start);
    lfo.stop(start + dur + 0.02);
  };
  let t = ctx.currentTime;
  for (let i = 0; i < blasts; i++) {
    blow(t, long ? 0.7 : 0.28);
    t += long ? 0.85 : 0.4;
  }
}

// A goal: the crowd erupts (a burst of noise) and a low horn sounds
// three times, the way the street arena celebrates.
export function playGoal(audio) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  audio.crowdTarget = 1;
  // Crowd eruption: a swell of filtered noise, fast attack, slow decay.
  const len = ctx.sampleRate * 1.6;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    const env = Math.min(1, i / (ctx.sampleRate * 0.08)) * Math.exp(-i / (ctx.sampleRate * 0.55));
    data[i] = last * 3.5 * env;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0.9;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start(t);
  // The horn: a sawtooth chord at 196 + 247 Hz, three short blasts.
  for (let i = 0; i < 3; i++) {
    const start = t + i * 0.34;
    for (const freq of [196, 247]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.11, start + 0.03);
      g.gain.setValueAtTime(0.11, start + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(g);
      g.connect(audio.master);
      osc.start(start);
      osc.stop(start + 0.32);
    }
  }
  // The bed settles back to a happy buzz after the eruption.
  window.setTimeout(() => {
    audio.crowdTarget = 0.45;
  }, 2600);
}

// A save: a sharp gasp — a quick noise swell that falls away fast.
export function playSave(audio) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const len = ctx.sampleRate * 0.5;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3 * Math.exp(-i / (ctx.sampleRate * 0.12));
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1200;
  const gain = ctx.createGain();
  gain.gain.value = 0.5;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start(t);
  audio.crowdTarget = Math.max(audio.crowdTarget, 0.5);
}

// A post: a metallic ping — a high triangle wave with a fast decay.
export function playPost(audio) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1180, t);
  osc.frequency.exponentialRampToValueAtTime(760, t + 0.18);
  gain.gain.setValueAtTime(0.22, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + 0.24);
}

// UI clicks: a soft blip for menu moves, a brighter one for confirms.
export function playClick(audio, bright = false) {
  if (!audio.enabled) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = bright ? 880 : 620;
  gain.gain.setValueAtTime(0.14, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + 0.08);
}
