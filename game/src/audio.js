// All sound is synthesised with WebAudio: granite rumble while a stone slides,
// brush swishes while sweeping, a bright clack on collisions, crowd-ish noise
// swells for a big end, and a short aurora arpeggio on the title / win screens.
// No audio files, no network.
export function createAudio() {
  let ctx = null, master = null, rumble = null, rumbleGain = null, brush = null, brushGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ctx.destination);
    // Looping filtered noise = stone rumble; a second band = brush swish.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
    const mk = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return g;
    };
    rumbleGain = mk('lowpass', 240, 0.6);
    brushGain = mk('bandpass', 2600, 0.8);
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.18, when = 0, slideTo = null) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.85; return muted; },
    get muted() { return muted; },
    // speed 0..4 m/s of the fastest moving stone; sweeping 0..1 brush intensity.
    slide(speed, sweeping) {
      if (!ctx) return;
      const t = ctx.currentTime;
      rumbleGain.gain.setTargetAtTime(Math.min(0.5, speed * 0.16), t, 0.08);
      brushGain.gain.setTargetAtTime(sweeping * 0.22, t, 0.05);
    },
    clack(strength) {
      const v = Math.min(0.5, 0.08 + strength * 0.22);
      tone(2100 + Math.random() * 500, 0.09, 'triangle', v);
      tone(340, 0.16, 'sine', v * 0.9, 0, 180);
    },
    release() { tone(520, 0.14, 'sine', 0.10, 0, 760); },
    chargeTick(p) { tone(300 + p * 620, 0.05, 'square', 0.035); },
    score(points) {
      const base = [523, 659, 784, 1046];
      for (let i = 0; i < Math.min(4, 1 + points); i++) tone(base[i], 0.34, 'triangle', 0.16, i * 0.11);
    },
    concede() { tone(392, 0.3, 'triangle', 0.13); tone(311, 0.42, 'triangle', 0.13, 0.16); },
    fanfare() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', 0.17, i * 0.13)); },
    click() { tone(880, 0.06, 'sine', 0.08); },
  };
}
