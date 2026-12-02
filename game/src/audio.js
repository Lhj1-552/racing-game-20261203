// Synthesised sound for Ember Circuit: every sound is built with WebAudio
// oscillators and filtered noise, so the game ships no audio files.

export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidGain = null;
    this.started = false;
  }

  // Must be called from a user gesture at least once.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 900;
    this.engineFilter.Q.value = 2;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc1.start();
    this.engineOsc2.start();
    // Skid: looped noise through a bandpass.
    const noiseLen = this.ctx.sampleRate * 1;
    const buffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 950;
    band.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    noise.start();
    this.started = true;
  }

  // Called every frame while racing. `speedRatio` 0..1, `throttle` 0..1.
  updateEngine(speedRatio, throttle, racing) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const rpm = 0.25 + speedRatio * 0.75 + throttle * 0.12;
    const freq = 55 + rpm * 165;
    const target = this.muted || !racing ? 0 : 0.045 + throttle * 0.05 + speedRatio * 0.03;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + rpm * 2400, t, 0.1);
  }

  updateSkid(amount) {
    if (!this.ctx || !this.started) return;
    const target = this.muted ? 0 : Math.min(0.12, Math.max(0, amount) * 0.12);
    this.skidGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  beep(freq, duration, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  countdownBeep(step) {
    // step 3, 2, 1 = low beep, 0 (GO) = high beep.
    this.beep(step === 0 ? 880 : 440, step === 0 ? 0.4 : 0.16);
  }

  thud() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.12);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 320;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.5;
    src.connect(low);
    low.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.05);
      if (this.skidGain) this.skidGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return this.muted;
  }
}
