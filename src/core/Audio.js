/**
 * Fully procedural sound (no audio files): filtered-noise wind with slow gusts, a warm
 * evolving pad that shifts chord per chapter, and soft stone "chimes" on interaction.
 */
export class Ambience {
  constructor() { this.ctx = null; this.on = false; }

  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // reverb from generated impulse
    this.reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 3.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.4; }
    this.reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);

    // wind
    const nb = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const nd = nb.getChannelData(0); let last = 0;
    for (let i = 0; i < nd.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = last * 3.5; }
    const noise = ctx.createBufferSource(); noise.buffer = nb; noise.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 420; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.35;
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.windGain.connect(this.reverb);
    noise.start();

    // pad
    this.padGain = ctx.createGain(); this.padGain.gain.value = 0.06;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    this.padGain.connect(lp); lp.connect(this.master); lp.connect(this.reverb);
    this.voices = [0, 1, 2, 3].map(() => {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sine'; o2.type = 'triangle';
      o2.detune.value = 6;
      const g = ctx.createGain(); g.gain.value = 0.25;
      o1.connect(g); o2.connect(g); g.connect(this.padGain); o1.start(); o2.start();
      return { o1, o2 };
    });
    this.setChapter(0);
  }

  // chords (Hz roots) per chapter: warm, unresolved, rising toward the summit
  static CHORDS = [[130.8, 196, 246.9, 329.6], [146.8, 220, 277.2, 370], [110, 164.8, 220, 277.2], [123.5, 185, 246.9, 311.1], [130.8, 196, 261.6, 392]];

  setChapter(i) {
    if (!this.ctx) return;
    const chord = Ambience.CHORDS[Math.max(0, Math.min(4, i))];
    const t = this.ctx.currentTime;
    this.voices.forEach((v, k) => {
      v.o1.frequency.setTargetAtTime(chord[k], t, 1.2);
      v.o2.frequency.setTargetAtTime(chord[k] * 2, t, 1.2);
    });
  }

  /** flight 0..1 raises wind; called each frame */
  update(flight, t) {
    if (!this.ctx || !this.on) return;
    const now = this.ctx.currentTime;
    const gust = 0.5 + 0.5 * Math.sin(t * 0.23) * Math.sin(t * 0.61);
    this.windGain.gain.setTargetAtTime(0.18 + gust * 0.2 + flight * 0.55, now, 0.4);
    this.windFilter.frequency.setTargetAtTime(300 + gust * 300 + flight * 700, now, 0.5);
  }

  chime(strength = 1) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const notes = [523.3, 587.3, 659.3, 784, 880];
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * strength, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g); g.connect(this.reverb); g.connect(this.master);
    o.start(t); o.stop(t + 2);
  }

  toggle() {
    this.init();
    this.on = !this.on;
    this.ctx.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.6);
    return this.on;
  }
}
