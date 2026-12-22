// Procedural Web Audio: engine hum that follows speed, countdown beeps,
// pickup/boost/hit effects and a finish fanfare. No audio files, starts only
// after a user gesture, M mutes everything.

let ctx = null, master = null, engineOsc = null, engineGain = null;
export let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 720;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
  } catch { ctx = null; }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function engine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(58 + speedRatio * 190, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.05 : 0, t, 0.09);
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.14, freq = 1400, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  beep: () => tone(440, 0.16, 'square', 0.10),
  go: () => tone(880, 0.42, 'square', 0.12),
  pickup: () => { tone(660, 0.09, 'sine', 0.16); tone(990, 0.14, 'sine', 0.16, null, 0.07); },
  boost: () => { noise(0.5, 0.16, 900); tone(300, 0.45, 'sawtooth', 0.06, 760); },
  rocket: () => { noise(0.4, 0.13, 2100); tone(1200, 0.35, 'sawtooth', 0.05, 420); },
  spin: () => tone(700, 0.5, 'triangle', 0.16, 160),
  bump: () => noise(0.12, 0.18, 320),
  lap: () => { tone(784, 0.12, 'sine', 0.15); tone(1046, 0.2, 'sine', 0.15, null, 0.11); },
  fanfare: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.17, null, i * 0.15)),
  click: () => tone(520, 0.06, 'sine', 0.10),
};
