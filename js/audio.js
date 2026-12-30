/* Music and sound effects synthesised in code with WebAudio — no audio files. */

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

const SCORE = {
  rio: {
    root: 50, // D
    bass: [0, -1, 0, 0, -1, 0, 3, -1, 4, -1, 3, 0, -1, 0, -2, -1],
    chords: [[0, 3, 4], [5, 7, 9], [3, 4, 5], [4, 6, 7]],
    scale: [0, 2, 4, 5, 7, 9, 11],
    melody: [7, -1, 4, 5, -1, 7, 9, -1, 7, 5, 4, -1, 2, -1, 4, -1,
             9, -1, 7, 5, -1, 4, 2, -1, 4, -1, 2, -1, 0, -1, 2, 4]
  },
  ny: {
    root: 45, // A minor
    bass: [0, 0, -1, 0, 0, -1, 0, 7, 3, -1, 3, -1, 5, -1, 4, 2],
    chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]],
    scale: [0, 2, 3, 5, 7, 8, 10],
    melody: [12, -1, 10, -1, 7, -1, 10, 12, 14, -1, 12, 10, 7, -1, 5, -1,
             7, -1, 10, -1, 12, -1, 15, 12, 10, -1, 7, -1, 5, -1, 3, -1]
  }
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.playing = false;
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
    this.theme = 'rio';
    this.intensity = 0.35; // 0..1 musical energy (speed/flow)
    this.bpm = 148;
    this.coinChain = 0;
    this.coinTime = 0;
  }

  init() {
    if (this.ctx) return true;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    try {
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain();
      this.master.gain.value = this.on ? 0.85 : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.master.connect(comp); comp.connect(ctx.destination);

      // Sidechain chain: every music instrument -> musicBus -> duckBus -> master.
      this.duckBus = ctx.createGain();
      this.duckBus.gain.value = 1;
      this.duckBus.connect(this.master);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.34;
      this.musicBus.connect(this.duckBus);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.72;
      this.sfxBus.connect(this.master);

      // Stereo ping-pong-ish echo bus for leads and power pickups.
      this.delayIn = ctx.createGain();
      this.delayIn.gain.value = 0.22;
      const delay = ctx.createDelay(0.6);
      delay.delayTime.value = (60 / this.bpm) * 0.75;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      this.delayIn.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay);
      lp.connect(this.musicBus);

      const len = Math.floor(ctx.sampleRate * 1.0);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Reusable wave-shaper curve for gritty leads/crashes.
      this.distCurve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = i / 127.5 - 1;
        this.distCurve[i] = Math.tanh(x * 2.4);
      }
      return true;
    } catch (e) {
      this.ctx = null;
      return false;
    }
  }

  resume() {
    if (!this.init()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setOn(v) {
    this.on = v;
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(v ? 0.85 : 0, t + 0.08);
    }
  }

  setTheme(theme, silent = false) {
    if (this.theme !== theme) {
      this.theme = theme === 'ny' ? 'ny' : 'rio';
      this.step = 0;
      if (!silent && this.ctx && this.on) this.citySwitch();
    }
  }

  setPaused(paused) {
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime;
    const g = this.musicBus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(paused ? 0.02 : 0.34, t + 0.12);
  }

  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); }

  startMusic() {
    if (!this.init()) return;
    this.resume();
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.step = 0;
    this.timer = setInterval(() => this._schedule(), 50);
  }

  stopMusic() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  _schedule() {
    if (!this.ctx) return;
    const bpm = this.intensity > 0.35 ? 148 + (this.intensity - 0.35) * 16 : 136;
    const stepDur = 60 / bpm / 4;
    if (this.nextTime < this.ctx.currentTime - 0.35) this.nextTime = this.ctx.currentTime + 0.04;
    const horizon = this.ctx.currentTime + 0.22;
    let guard = 0;
    while (this.nextTime < horizon && guard++ < 16) {
      this._playStep(this.step, this.nextTime, stepDur);
      this.step++;
      this.nextTime += stepDur;
    }
  }

  _playStep(step, t, dur) {
    const m = SCORE[this.theme] || SCORE.rio;
    const i = step % 16;
    const phrase = step % 32;
    const energy = this.intensity;
    const full = energy > 0.45;
    const hot = energy > 0.75;

    if (full) {
      // Four-on-the-floor kick + syncopated kick, clap/snare, offbeat hats.
      if (i % 4 === 0) { this._kick(t, 0.85, this.musicBus); this._duck(t); }
      if (hot && (i === 3 || i === 11)) this._kick(t, 0.42, this.musicBus);
      if (i === 4 || i === 12) this._clap(t, 0.2);
      if (this.theme === 'rio') {
        // Tamborim / surdo rim pattern adds Rio bounce.
        if (i === 3 || i === 6 || i === 9 || i === 14) this._rim(t, i === 9 ? 1500 : 1100);
      }
      if (i % 2 === 0 || hot) this._hat(t, i % 4 === 2 ? 0.055 : 0.028, i % 4 !== 2);
    } else {
      if (i % 8 === 0) this._kick(t, 0.45, this.musicBus);
      if (i % 2 === 1) this._hat(t, 0.022, false);
    }

    const b = m.bass[i];
    if (b >= 0 && (full || i % 4 === 0)) {
      const scaleIdx = ((b % 7) + 7) % 7;
      const oct = Math.floor(b / 7);
      const note = m.root - 12 + m.scale[scaleIdx] + oct * 12;
      this._bass(t, midi(note), dur * 1.7, full ? 0.22 : 0.12);
    }

    // Chord stabs on the offbeats once moving.
    if (full && (i === 2 || i === 6 || i === 10 || (hot && i === 15))) {
      const chord = m.chords[Math.floor(step / 16) % m.chords.length];
      const freqs = chord.map(d => midi(m.root + 12 + m.scale[d % 7] + (d >= 7 ? 12 : 0)));
      this._chord(t, freqs, dur * 1.6, this.theme === 'rio' ? 0.045 : 0.036);
    }

    const l = m.melody[phrase];
    if (l >= 0 && (full || i % 4 === 0)) {
      const note = m.root + 12 + m.scale[l % 7] + Math.floor(l / 7) * 12;
      this._lead(t, midi(note), dur * 2.2, this.theme === 'ny' ? 'sawtooth' : 'triangle', full ? 0.095 : 0.055);
    }
  }

  /* ---------- mix helpers ---------- */
  _duck(t) {
    const g = this.duckBus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(0.62, t + 0.012);
    g.exponentialRampToValueAtTime(1, t + 0.16);
  }

  _env(t, dur, peak, attack = 0.006) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  _osc(t, type, f1, f2, dur, peak, dest = null, attack = 0.006) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), g = this._env(t, dur, peak, attack);
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f1), t);
    if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    o.connect(g); g.connect(dest || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.03);
    return o;
  }

  _noise(t, dur, peak, f1, f2 = null, type = 'bandpass', q = 1, dest = null) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(40, f1), t);
    if (f2 && f2 !== f1) f.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    const g = this._env(t, dur, peak, 0.005);
    src.connect(f).connect(g); g.connect(dest || this.sfxBus);
    src.start(t, Math.random() * 0.6); src.stop(t + dur + 0.03);
  }

  /* ---------- instruments ---------- */
  _kick(t, gain, dest) {
    this._osc(t, 'sine', 165, 44, 0.22, gain, dest, 0.003);
    this._osc(t, 'triangle', 92, 38, 0.12, gain * 0.45, dest, 0.002);
  }
  _clap(t, gain) {
    this._noise(t, 0.13, gain, 1500, 1100, 'bandpass', 1.4, this.musicBus);
    this._noise(t + 0.018, 0.09, gain * 0.7, 2400, 1400, 'bandpass', 1.6, this.musicBus);
  }
  _rim(t, freq) {
    this._osc(t, 'triangle', freq, freq * 0.55, 0.045, 0.055, this.musicBus, 0.001);
  }
  _hat(t, gain, open) {
    this._noise(t, open ? 0.11 : 0.042, gain, 7800, 6500, 'highpass', 0.7, this.musicBus);
  }
  _bass(t, freq, dur, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = this._env(t, dur, gain, 0.008);
    o.type = this.theme === 'ny' ? 'sawtooth' : 'square';
    o.frequency.value = freq;
    f.type = 'lowpass'; f.Q.value = 3.5;
    f.frequency.setValueAtTime(160 + this.intensity * 700, t);
    f.frequency.exponentialRampToValueAtTime(220, t + dur);
    o.connect(f).connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  _chord(t, freqs, dur, gain) {
    for (const fr of freqs) {
      this._osc(t, 'triangle', fr * 0.99, fr, dur, gain, this.musicBus, 0.012);
    }
  }
  _lead(t, freq, dur, type, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = this._env(t, dur, gain, 0.01);
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = 1600 + this.intensity * 2400; f.Q.value = 1.5;
    o.connect(f).connect(g);
    g.connect(this.musicBus);
    g.connect(this.delayIn);
    o.start(t); o.stop(t + dur + 0.03);
  }

  /* ---------- game SFX ---------- */
  jump() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._osc(t, 'sine', 220, 690, 0.17, 0.24, this.sfxBus, 0.004);
    this._noise(t, 0.16, 0.11, 700, 3200, 'bandpass', 1.1);
  }
  land(heavy = 0) {
    if (!this.init()) return;
    const t = this.ctx.currentTime, k = 0.7 + Math.min(0.6, heavy * 0.4);
    this._osc(t, 'sine', 150, 46, 0.13, 0.26 * k);
    this._noise(t, 0.1, 0.12 * k, 600, 180, 'lowpass');
  }
  lane() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.12, 0.16, 900, 3800, 'bandpass', 1.6);
    this._osc(t, 'sine', 260, 420, 0.075, 0.06);
  }
  fastFall() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.22, 0.22, 3600, 420, 'bandpass', 1.2);
    this._osc(t, 'sawtooth', 520, 110, 0.18, 0.09);
  }
  slide() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.34, 0.2, 2400, 520, 'bandpass', 1.3);
    this._osc(t, 'sine', 130, 70, 0.11, 0.15);
  }
  coin(combo) {
    if (!this.init()) return;
    const now = performance.now();
    if (now - this.coinTime < 850) this.coinChain = Math.min(16, this.coinChain + 1);
    else this.coinChain = 0;
    this.coinTime = now;
    // Pentatonic climb on the current multiplier.
    const semis = Math.min(this.coinChain, 14) + ((combo || 1) > 1 ? 2 : 0);
    const base = 880 * Math.pow(2, semis / 12);
    const t = this.ctx.currentTime;
    this._osc(t, 'sine', base, base * 1.01, 0.11, 0.18, this.sfxBus, 0.003);
    this._osc(t + 0.035, 'triangle', base * 1.5, base * 1.5, 0.14, 0.12, this.sfxBus, 0.003);
    if (combo >= 3) this._osc(t + 0.065, 'sine', base * 2, base * 2, 0.16, 0.08);
  }
  nearMiss(chain = 1) {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1.5, 1 + chain * 0.08);
    this._noise(t, 0.24, 0.24, 420, 4200 * k, 'bandpass', 2.2);
    this._osc(t + 0.04, 'triangle', 560 * k, 980 * k, 0.16, 0.14);
  }
  power(kind = 'shield') {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    const arps = {
      magnet: [523, 659, 784, 1046],
      shield: [440, 554, 659, 880, 1108],
      double: [587, 740, 880, 1174, 1479],
      jetpack: [330, 440, 554, 659, 880]
    };
    const notes = arps[kind] || arps.shield;
    notes.forEach((n, i) => {
      const tt = t + i * 0.055;
      this._osc(tt, 'triangle', n, n * 1.005, 0.24, 0.2);
      this._osc(tt, 'sine', n * 2, n * 2, 0.18, 0.08);
    });
    this._noise(t, 0.35, 0.12, 1200, 6000, 'bandpass', 1.5);
    if (kind === 'jetpack') this._osc(t, 'sawtooth', 90, 240, 0.55, 0.14);
  }
  powerEnd(kind) {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._osc(t, 'triangle', 660, 440, 0.14, 0.1);
  }
  shieldBreak() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._osc(t, 'square', 1250, 180, 0.3, 0.2);
    this._osc(t, 'sine', 180, 42, 0.28, 0.32);
    this._noise(t, 0.42, 0.3, 6200, 900, 'highpass');
    for (let i = 0; i < 4; i++) this._osc(t + 0.03 + i * 0.035, 'sine', 1800 + i * 350, 900, 0.09, 0.07);
  }
  mission() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1046].forEach((n, i) => this._osc(t + i * 0.08, 'triangle', n, n, 0.24, 0.17));
  }
  comboUp(mult) {
    if (!this.init()) return;
    const t = this.ctx.currentTime, base = 440 * Math.pow(2, mult / 6);
    this._osc(t, 'triangle', base, base * 1.5, 0.12, 0.13);
    this._osc(t + 0.05, 'triangle', base * 1.5, base * 2, 0.14, 0.12);
  }
  citySwitch() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.8, 0.12, 300, 4200, 'bandpass', 1.5);
    [392, 494, 587, 784].forEach((n, i) => this._osc(t + 0.1 + i * 0.1, 'triangle', n, n, 0.4, 0.13));
  }
  newBest() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    [659, 784, 988, 1318, 1568].forEach((n, i) => {
      this._osc(t + i * 0.065, 'triangle', n, n, 0.28, 0.16);
      this._osc(t + i * 0.065, 'sine', n * 2, n * 2, 0.2, 0.06);
    });
  }
  click() {
    if (!this.init()) return;
    this._osc(this.ctx.currentTime, 'triangle', 640, 480, 0.055, 0.13, this.sfxBus, 0.002);
  }
  crash() {
    if (!this.init()) return;
    const t = this.ctx.currentTime;
    // Heavy layered impact: sub thump, distorted mid crunch, metal debris and glass tail.
    this._osc(t, 'sine', 140, 32, 0.65, 0.55, this.sfxBus, 0.003);
    this._osc(t, 'sawtooth', 210, 38, 0.45, 0.28);
    const ctx = this.ctx, ws = ctx.createWaveShaper();
    ws.curve = this.distCurve;
    ws.connect(this.sfxBus);
    this._osc(t, 'sawtooth', 310, 60, 0.5, 0.28, ws);
    this._noise(t, 0.55, 0.42, 1800, 120, 'lowpass');
    this._noise(t + 0.03, 0.45, 0.24, 5200, 1400, 'highpass');
    for (let i = 0; i < 5; i++) {
      this._osc(t + 0.08 + i * 0.055, 'square', 700 + (i * 173) % 900, 220, 0.07, 0.05);
    }
  }
}
