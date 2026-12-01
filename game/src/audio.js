// Synthesised sound effects for EMBERFALL: no audio files, everything is a
// small WebAudio oscillator/noise burst, so the game stays fully offline.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const Ctor = window.AudioContext ?? window.webkitAudioContext;
        context = new Ctor();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, gain, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    unlock() {
      ensure();
    },
    chop() { noise(0.08, 0.25, 900); tone(140, 0.08, 'square', 0.12, 70); },
    pickup() { tone(520, 0.09, 'sine', 0.18, 780); },
    craft() { tone(330, 0.12, 'triangle', 0.2, 495); tone(495, 0.14, 'triangle', 0.16, 660); },
    eat() { tone(300, 0.1, 'sine', 0.2, 240); tone(420, 0.12, 'sine', 0.16, 520); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.25, 90); noise(0.15, 0.2, 600); },
    swing() { noise(0.12, 0.12, 2400); },
    howl() { tone(620, 1.1, 'sine', 0.1, 880); tone(880, 0.9, 'sine', 0.07, 620); },
    fire() { noise(0.4, 0.15, 500); tone(180, 0.3, 'triangle', 0.1, 120); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.2), i * 140)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sawtooth', 0.12), i * 170)); },
  };
}
