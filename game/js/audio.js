// audio.js — every sound is synthesized live with WebAudio. No audio files,
// no network, nothing to load: a few oscillators and a noise buffer do it all.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, vol, low) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = low || 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0);
}

export function sfx(name) {
  if (!ctx) return;
  switch (name) {
    case 'chop': noise(0.09, 0.5, 700); tone(140, 0.08, 'square', 0.25, 90); break;
    case 'pickup': tone(620, 0.09, 'sine', 0.35, 940); break;
    case 'craft': tone(520, 0.12, 'triangle', 0.4); setTimeout(() => tone(780, 0.16, 'triangle', 0.4), 90); break;
    case 'eat': tone(300, 0.07, 'sine', 0.4, 520); break;
    case 'hurt': tone(180, 0.22, 'sawtooth', 0.4, 70); noise(0.12, 0.3, 500); break;
    case 'hit': noise(0.07, 0.45, 900); tone(220, 0.06, 'square', 0.2, 160); break;
    case 'wolfDie': tone(320, 0.3, 'sawtooth', 0.35, 60); break;
    case 'howl': tone(440, 0.9, 'sine', 0.16, 660); setTimeout(() => tone(660, 0.8, 'sine', 0.12, 520), 350); break;
    case 'night': tone(196, 1.2, 'sine', 0.14, 185); break;
    case 'dawn': tone(392, 0.25, 'triangle', 0.3, 523); setTimeout(() => tone(523, 0.3, 'triangle', 0.3, 659), 180); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.35), i * 140)); break;
    default: break;
  }
}
