let ac, eng, engGain, sir, sirGain;
function ctx() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function burst(dur, vol, cutoff) {
  const a = ctx(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol; s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
function tone(freq, dur, vol, type = 'sine', slide = 0) {
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq; if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
}
export const sfx = {
  init: ctx,
  shot(kind) { kind === 'shotgun' ? burst(0.35, 0.5, 1800) : kind === 'rifle' ? burst(0.18, 0.35, 3500) : kind === 'npc' ? burst(0.15, 0.12, 1500) : burst(0.2, 0.3, 2800); },
  hurt() { tone(160, 0.2, 0.25, 'sawtooth', -80); },
  cash() { tone(880, 0.1, 0.15, 'square'); setTimeout(() => tone(1320, 0.15, 0.15, 'square'), 90); },
  click() { tone(300, 0.04, 0.1, 'square'); },
  reload() { tone(220, 0.07, 0.12, 'square'); setTimeout(() => tone(330, 0.07, 0.12, 'square'), 350); },
  honk() { tone(380, 0.35, 0.18, 'square'); },
  engine(speed) { // speed 0..1, null stops
    const a = ctx(); if (!a) return;
    if (speed == null) { if (engGain) engGain.gain.value = 0; return; }
    if (!eng) { eng = a.createOscillator(); engGain = a.createGain(); eng.type = 'sawtooth'; engGain.gain.value = 0; eng.connect(engGain).connect(a.destination); eng.start(); }
    eng.frequency.value = 45 + speed * 70; engGain.gain.value = 0.03 + speed * 0.03;
  },
  siren(on, t = 0) {
    const a = ctx(); if (!a) return;
    if (!sir) { sir = a.createOscillator(); sirGain = a.createGain(); sir.type = 'triangle'; sirGain.gain.value = 0; sir.connect(sirGain).connect(a.destination); sir.start(); }
    sirGain.gain.value = on ? 0.025 : 0; if (on) sir.frequency.value = 700 + 250 * Math.sin(t * 5);
  },
};
