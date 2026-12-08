// Sounds are synthesised, so the demo needs no audio files and no internet.
// Browsers only allow audio after a tap, so screens call unlock() from a button.
let ctx;
export function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  } catch { return false; }
}
export const soundReady = () => Boolean(ctx && ctx.state === 'running');

function note(freq, start, len, { type = 'sine', gain = 0.18 } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + len + 0.05);
}

// Two soft rising notes: a new IT alert.
export function chime() { note(880, 0, 0.5); note(1318, 0.12, 0.7); }
// A gentle confirmation: status changed.
export function tick() { note(1046, 0, 0.25, { gain: 0.1 }); }
// Three urgent pulses, repeated: a critical alert.
export function alarm(times = 2) {
  for (let r = 0; r < times; r++) for (let i = 0; i < 3; i++) note(988, r * 1.1 + i * 0.22, 0.16, { type: 'square', gain: 0.08 });
}
export function vibrate(pattern) { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } }
