// audio.js — every sound is synthesized with WebAudio: a two-stroke
// engine buzz that follows your speed, countdown beeps, boost whoosh,
// lap chime and a little finish fanfare. No audio files, no network.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  // Browsers only allow audio after a gesture; main.js calls this on
  // the first key press or tap.
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);

    // Engine: sawtooth + square sub-oscillator through a lowpass, the
    // classic buzzy kart note. Pitch tracks speed in updateEngine().
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    this.engineSub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();
  }

  updateEngine(speedRatio, boosting, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 210 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq / 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(running && !this.muted ? 0.055 : 0, t, 0.09);
  }

  tone(freq, dur, type = 'sine', vol = 0.22, when = 0, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  countdownBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.16);
  }

  boostWhoosh() {
    if (!this.ctx || this.muted) return;
    const dur = 0.45;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(500, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2600, this.ctx.currentTime + dur);
    const gain = this.ctx.createGain();
    gain.gain.value = 0.28;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
  }

  lapChime(finalLap) {
    this.tone(660, 0.16, 'triangle', 0.22);
    this.tone(finalLap ? 1180 : 880, 0.3, 'triangle', 0.22, 0.13);
  }

  bump() {
    this.tone(120, 0.12, 'sine', 0.25, 0, 60);
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.24, i * 0.16));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
