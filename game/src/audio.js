// Procedural sound only: every effect is an oscillator through the Web Audio API,
// so the game ships no audio files. Created lazily on the first user gesture;
// headless runs (screenshots) simply stay silent.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const start = ctx.currentTime + when;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    } catch {
      // Audio is decoration; a failure here must never break the game.
    }
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    confirm() { tone(660, 0.09, 'sine', 0.08); },
    scanTick() { tone(880, 0.05, 'sine', 0.04); },
    scanDone() { tone(523, 0.12, 'sine', 0.09); tone(784, 0.18, 'sine', 0.09, 0.1); },
    harvest() { tone(1175, 0.04, 'triangle', 0.03); },
    hit() { tone(110, 0.25, 'sawtooth', 0.12); tone(70, 0.3, 'square', 0.08, 0.02); },
    flareWarn() { tone(440, 0.15, 'square', 0.06); tone(440, 0.15, 'square', 0.06, 0.22); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.09, i * 0.13)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.08, i * 0.16)); },
  };
}
