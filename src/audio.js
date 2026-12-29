/* Fully synthesized WebAudio soundscape. No audio files. */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.noiseBuf = null;
    this.engine = null;
    this.ring = null;
    this.ambienceGain = null;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.enabled ? 0.62 : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.22;
    this.master.connect(comp); comp.connect(c.destination);
    // white noise buffer
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._ambience();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.62 : 0, this.ctx.currentTime, 0.03);
  }

  _tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, vol = 0.2, when = 0, attack = 0.004, curve = 'exp' }) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _noise({ dur = 0.2, vol = 0.3, when = 0, type = 'bandpass', f0 = 1200, f1 = null, q = 0.8, attack = 0.003, curve = 'exp' }) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const flt = c.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t);
    if (f1 != null) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  _ambience() {
    const c = this.ctx;
    // low wind bed
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 330; flt.Q.value = 0.4;
    const g = c.createGain(); g.gain.value = 0.065;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.09;
    const lg = c.createGain(); lg.gain.value = 0.025;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
    src.connect(flt); flt.connect(g); g.connect(this.master); src.start();
    this.ambienceGain = g;
  }

  /* ------------------------------- vehicle engine ------------------------------ */
  engineStart() {
    if (!this.ctx || this.engine) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.value = 0.0001;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 260; flt.Q.value = 1.4;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 48;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 24;
    const og = c.createGain(); og.gain.value = 0.5;
    o1.connect(og); o2.connect(og); og.connect(flt); flt.connect(g); g.connect(this.master);
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 160;
    const ng = c.createGain(); ng.gain.value = 0.3;
    n.connect(nf); nf.connect(ng); ng.connect(g);
    const lfo = c.createOscillator(); lfo.frequency.value = 6.2; const lg = c.createGain(); lg.gain.value = 0.016;
    lfo.connect(lg); lg.connect(g.gain);
    g.gain.setTargetAtTime(0.085, t, 0.4);
    o1.start(); o2.start(); n.start(); lfo.start();
    this.engine = { g, flt, o1, o2, lfo, nodes: [o1, o2, n, lfo] };
  }

  engineUpdate(speed = 12) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime, e = this.engine;
    e.o1.frequency.setTargetAtTime(44 + speed * 1.15, t, 0.15);
    e.o2.frequency.setTargetAtTime(22 + speed * 0.58, t, 0.15);
    e.lfo.frequency.setTargetAtTime(5 + speed * 0.22, t, 0.2);
    e.flt.frequency.setTargetAtTime(230 + speed * 8, t, 0.2);
  }

  engineStop() {
    if (!this.ctx || !this.engine) return;
    const e = this.engine, t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(0.0001, t, 0.25);
    setTimeout(() => { try { e.nodes.forEach(n => n.stop()); } catch {} }, 1200);
    this.engine = null;
  }

  /* ---------------------------------- weapons ---------------------------------- */
  gunshot() {
    if (!this.ctx) return;
    this._noise({ dur: 0.16, vol: 0.55, type: 'bandpass', f0: 1500, f1: 220, q: 0.55 });
    this._noise({ dur: 0.06, vol: 0.35, type: 'highpass', f0: 3000, q: 0.5 });
    this._noise({ dur: 0.22, vol: 0.28, type: 'lowpass', f0: 700, f1: 120, q: 0.5 });
    this._tone({ type: 'sine', f0: 155, f1: 44, dur: 0.14, vol: 0.5 });
  }

  enemyShot(dist = 14) {
    if (!this.ctx) return;
    const v = Math.max(0.12, Math.min(0.4, 9 / Math.max(6, dist)));
    this._noise({ dur: 0.15, vol: v, type: 'bandpass', f0: 1000, f1: 180, q: 0.7 });
    this._tone({ type: 'sine', f0: 120, f1: 42, dur: 0.13, vol: v * 0.8 });
  }

  whiz() {
    if (!this.ctx) return;
    this._noise({ dur: 0.11, vol: 0.2, type: 'bandpass', f0: 2600, f1: 800, q: 3.5 });
  }

  emptyClick() {
    this._tone({ type: 'square', f0: 900, f1: 500, dur: 0.03, vol: 0.1 });
    this._noise({ dur: 0.025, vol: 0.12, type: 'highpass', f0: 2500, q: 1 });
  }

  hitmarker(head = false) {
    this._tone({ type: 'triangle', f0: head ? 1450 : 1000, f1: head ? 1000 : 760, dur: 0.05, vol: 0.16 });
    this._noise({ dur: 0.02, vol: 0.1, type: 'highpass', f0: 3000, q: 1 });
  }

  killConfirm() {
    this._tone({ type: 'triangle', f0: 620, f1: 880, dur: 0.12, vol: 0.16 });
    this._tone({ type: 'sine', f0: 1320, dur: 0.16, vol: 0.1, when: 0.07 });
  }

  impact() {
    this._noise({ dur: 0.05, vol: 0.12, type: 'bandpass', f0: 2200, q: 1.2 });
  }

  /* Mission-end musical hit: low ominous fall on death, open fifth swell on victory. */
  stinger(win = false) {
    if (!this.ctx) return;
    if (win) {
      this._tone({ type: 'triangle', f0: 220, dur: 1.6, vol: 0.14, attack: 0.05, curve: 'lin' });
      this._tone({ type: 'triangle', f0: 330, dur: 1.6, vol: 0.11, when: 0.12, attack: 0.05, curve: 'lin' });
      this._tone({ type: 'sine', f0: 440, dur: 1.8, vol: 0.1, when: 0.24, attack: 0.05, curve: 'lin' });
      this._tone({ type: 'sine', f0: 660, dur: 1.9, vol: 0.08, when: 0.38, attack: 0.06, curve: 'lin' });
    } else {
      this._tone({ type: 'sawtooth', f0: 180, f1: 46, dur: 1.8, vol: 0.16, attack: 0.02 });
      this._tone({ type: 'sine', f0: 90, f1: 30, dur: 2.2, vol: 0.3, attack: 0.03 });
      this._noise({ dur: 1.4, vol: 0.14, type: 'lowpass', f0: 500, f1: 80, q: 0.6, attack: 0.05 });
    }
  }

  reloadEvent(kind) {
    if (!this.ctx) return;
    switch (kind) {
      case 'magOut': this._tone({ type: 'square', f0: 520, f1: 260, dur: 0.05, vol: 0.13 }); this._noise({ dur: 0.08, vol: 0.12, type: 'bandpass', f0: 1400, q: 1.5 }); break;
      case 'magIn': this._tone({ type: 'square', f0: 190, f1: 110, dur: 0.07, vol: 0.22 }); this._noise({ dur: 0.06, vol: 0.2, type: 'bandpass', f0: 900, q: 1.2 }); this._tone({ type: 'sine', f0: 120, f1: 70, dur: 0.08, vol: 0.16 }); break;
      case 'bolt': this._noise({ dur: 0.07, vol: 0.2, type: 'bandpass', f0: 1900, q: 1.4 }); this._tone({ type: 'square', f0: 700, f1: 420, dur: 0.04, vol: 0.1, when: 0.06 }); break;
      case 'boltBack': this._tone({ type: 'square', f0: 640, f1: 520, dur: 0.04, vol: 0.12 }); this._noise({ dur: 0.05, vol: 0.14, type: 'bandpass', f0: 2200, q: 1.4 }); break;
      case 'inspect': this._noise({ dur: 0.08, vol: 0.12, type: 'bandpass', f0: 1300, q: 1 }); break;
      case 'cloth': this._noise({ dur: 0.2, vol: 0.1, type: 'bandpass', f0: 700, q: 0.6, attack: 0.06 }); break;
    }
  }

  pickup() {
    if (!this.ctx) return;
    this._noise({ dur: 0.22, vol: 0.16, type: 'bandpass', f0: 800, f1: 1600, q: 0.7, attack: 0.05 });
    this._noise({ dur: 0.07, vol: 0.16, type: 'bandpass', f0: 1700, q: 1.3, when: 0.2 });
    this._tone({ type: 'square', f0: 360, f1: 200, dur: 0.06, vol: 0.12, when: 0.22 });
  }

  /* -------------------------------- world events ------------------------------- */
  explosion(big = true) {
    if (!this.ctx) return;
    const s = big ? 1 : 0.5;
    this._noise({ dur: 0.95 * s + 0.3, vol: 0.95 * s, type: 'lowpass', f0: 3200, f1: 90, q: 0.6, attack: 0.006 });
    this._noise({ dur: 0.12, vol: 0.55 * s, type: 'highpass', f0: 1800, q: 0.5 });
    this._tone({ type: 'sine', f0: 110, f1: 28, dur: 1.15, vol: 0.95 * s, attack: 0.008 });
    this._tone({ type: 'sawtooth', f0: 70, f1: 32, dur: 0.4, vol: 0.25 * s });
  }

  crash() {
    this.explosion(true);
    for (let i = 0; i < 5; i++) {
      const when = 0.3 + i * 0.18 + Math.random() * 0.1;
      this._noise({ dur: 0.12, vol: 0.22, type: 'bandpass', f0: 500 + Math.random() * 1400, q: 2.5, when });
      this._tone({ type: 'square', f0: 180 + Math.random() * 300, f1: 70, dur: 0.1, vol: 0.1, when });
    }
  }

  artillery() {
    if (!this.ctx) return;
    this._noise({ dur: 1.3, vol: 0.24, type: 'lowpass', f0: 260, f1: 45, q: 0.5, attack: 0.02 });
    this._tone({ type: 'sine', f0: 66, f1: 26, dur: 1.0, vol: 0.3, attack: 0.02 });
  }

  distantBurst() {
    if (!this.ctx) return;
    const n = 4 + ((Math.random() * 5) | 0);
    for (let i = 0; i < n; i++) {
      this._noise({ dur: 0.11, vol: 0.07 + Math.random() * 0.05, type: 'bandpass', f0: 800 + Math.random() * 500, q: 0.8, when: i * 0.085 + Math.random() * 0.02 });
    }
  }

  startRinging(level = 0.05) {
    if (!this.ctx || this.ring) return;
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.0001;
    const o1 = c.createOscillator(); o1.frequency.value = 4300;
    const o2 = c.createOscillator(); o2.frequency.value = 6350;
    const g2 = c.createGain(); g2.gain.value = 0.3;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.master);
    o1.start(); o2.start();
    g.gain.setTargetAtTime(level, c.currentTime, 0.08);
    this.ring = { g, nodes: [o1, o2] };
  }

  stopRinging(fade = 2.5) {
    if (!this.ctx || !this.ring) return;
    const r = this.ring, t = this.ctx.currentTime;
    r.g.gain.cancelScheduledValues(t);
    r.g.gain.setTargetAtTime(0.0001, t + 0.15, Math.max(0.2, fade / 3));
    setTimeout(() => { try { r.nodes.forEach(n => n.stop()); } catch {} }, (fade + 1.5) * 1000);
    this.ring = null;
  }

  hurt() {
    this._noise({ dur: 0.16, vol: 0.32, type: 'lowpass', f0: 520, f1: 140, q: 0.7 });
    this._tone({ type: 'sine', f0: 90, f1: 45, dur: 0.22, vol: 0.35 });
  }

  step(hard = false) {
    this._noise({ dur: 0.07, vol: hard ? 0.14 : 0.085, type: 'lowpass', f0: hard ? 480 : 320, f1: 120, q: 0.8 });
    if (hard) this._noise({ dur: 0.035, vol: 0.05, type: 'bandpass', f0: 1900, q: 2 });
  }

  radioBeep() {
    this._tone({ type: 'square', f0: 1320, dur: 0.05, vol: 0.07 });
    this._tone({ type: 'square', f0: 1660, dur: 0.07, vol: 0.06, when: 0.07 });
  }

  staticBurst(dur = 0.35) {
    this._noise({ dur, vol: 0.12, type: 'bandpass', f0: 2400, q: 0.5, attack: 0.02 });
  }

  horn() {
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 98, dur: 0.8, vol: 0.16, attack: 0.15, curve: 'lin' });
    this._tone({ type: 'sawtooth', f0: 147, dur: 0.8, vol: 0.1, attack: 0.15, curve: 'lin' });
    this._noise({ dur: 0.8, vol: 0.08, type: 'lowpass', f0: 700, q: 0.5, attack: 0.2, curve: 'lin' });
  }

  alarm() {
    for (let i = 0; i < 2; i++) {
      this._tone({ type: 'square', f0: 720, dur: 0.13, vol: 0.09, when: i * 0.34 });
      this._tone({ type: 'square', f0: 960, dur: 0.13, vol: 0.09, when: i * 0.34 + 0.16 });
    }
  }

  uiClick() { this._tone({ type: 'triangle', f0: 600, f1: 900, dur: 0.07, vol: 0.14 }); }
  heal() { this._tone({ type: 'sine', f0: 520, f1: 760, dur: 0.18, vol: 0.12 }); this._tone({ type: 'sine', f0: 780, dur: 0.22, vol: 0.08, when: 0.1 }); }
}
