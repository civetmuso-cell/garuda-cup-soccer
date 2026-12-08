// audio.js — every sound is synthesized with WebAudio; no audio files are loaded.
// A short kick thump, a referee whistle, a crowd cheer built from filtered noise,
// and a UI click. The context is created on the first user gesture (browsers require it).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur);
  }

  function noise(dur, vol = 0.3, filterFreq = 1200) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    // Ball struck: pitch rises with power.
    kick(power = 0.5) {
      tone(140 + power * 90, 0.09, 'triangle', 0.35, 60);
      noise(0.06, 0.12, 900);
    },
    // Short referee whistle: one blast, or two for full time.
    whistle(blasts = 1) {
      const play = (delay) => {
        if (!ensure() || muted) return;
        const t = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2350, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.setValueAtTime(0.12, t + 0.28);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t);
        osc.stop(t + 0.34);
      };
      play(0);
      if (blasts > 1) play(0.42);
      if (blasts > 2) play(0.84);
    },
    // The crowd erupts: a swell of noise plus a rising cheer tone.
    cheer() {
      noise(1.4, 0.4, 1000);
      tone(520, 0.5, 'sine', 0.08, 780);
      tone(660, 0.5, 'sine', 0.06, 990);
    },
    click() {
      tone(880, 0.06, 'sine', 0.15);
    },
  };
}
