// Synthesised sound: radial engine, slipstream, radio squelch and chimes.
// No audio files — everything is oscillators and filtered noise, so the
// game stays a handful of text files that play offline.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Browsers only allow audio after a gesture; call from the first input. */
  ensure() {
    if (this.ctx || this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(ctx.destination);

      // Engine: two detuned saws through a low-pass, pitch follows throttle.
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();

      // Slipstream: looped noise, gain follows airspeed.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
      this.wind = ctx.createBufferSource();
      this.wind.buffer = buffer;
      this.wind.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 700;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
      this.wind.start();
    } catch (e) { this.ctx = null; }
  }

  /** Called every frame while flying. */
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 55 + throttle * 95 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.14, speed / 700) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(400 + speed * 9, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, freq, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  gate()    { this.tone(880, 0.18); this.tone(1318, 0.3, 'sine', 0.14, 0.09); }
  drop()    { this.tone(520, 0.35, 'sine', 0.1); }
  splash()  { this.noiseBurst(0.5, 900, 0.2); }
  success() { [659, 880, 1108].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.15, i * 0.11)); }
  thud()    { this.noiseBurst(0.35, 180, 0.5); this.tone(58, 0.4, 'sine', 0.4); }
  crash()   { this.noiseBurst(1.1, 500, 0.6); this.tone(44, 1.0, 'sine', 0.5); }
  thunder() { this.noiseBurst(1.6, 140, 0.45); }
  warning() { this.tone(1175, 0.14, 'square', 0.06); }
  radio()   { this.noiseBurst(0.07, 2400, 0.08); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
