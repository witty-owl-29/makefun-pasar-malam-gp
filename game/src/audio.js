// audio.js — WebAudio sound for PASAR MALAM GP: engine hum, item pickup, turbo boost,
// rocket hit, countdown beeps. Everything is synthesized; no audio files are loaded.
// The context is created lazily on the first user gesture so browsers never block it.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudioOnFirstGesture() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  // Engine: a low sawtooth through a muffling filter, pitch follows kart speed.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(master);
  engineOsc.start();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

// Called every frame while racing: speed01 is 0..1 of top speed.
export function updateEngineSound(speed01, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0, t, 0.1);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export function playCountdownBeep(final) {
  tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.16);
}

export function playItemPickup() {
  tone(660, 0.12, 'triangle', 0.22);
  setTimeout(() => tone(990, 0.16, 'triangle', 0.22), 80);
}

export function playTurboBoost() {
  noiseBurst(0.7, 0.3, 1400);
  tone(220, 0.6, 'sawtooth', 0.12, 720);
}

export function playShieldUp() {
  tone(520, 0.35, 'sine', 0.2, 1040);
}

export function playOilDrop() {
  tone(300, 0.25, 'sine', 0.18, 90);
}

export function playRocketLaunch() {
  noiseBurst(0.5, 0.25, 2200);
  tone(400, 0.45, 'sawtooth', 0.1, 1400);
}

export function playSpinHit() {
  noiseBurst(0.35, 0.32, 500);
  tone(180, 0.4, 'square', 0.16, 60);
}

export function playLapChime() {
  tone(784, 0.16, 'triangle', 0.22);
  setTimeout(() => tone(1046, 0.24, 'triangle', 0.22), 130);
}

export function playFinishFanfare() {
  [523, 659, 784, 1046].forEach((f, i) =>
    setTimeout(() => tone(f, 0.34, 'triangle', 0.24), i * 150));
}
