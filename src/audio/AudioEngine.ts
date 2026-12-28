/**
 * Procedural Web Audio synthesizer for GT V8 engine note, drift tire screech,
 * impact thuds, countdown tones, lap chimes, and a 136-BPM synthwave racing soundtrack.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;

  private muted = false;
  private musicEnabled = true;
  private musicMode: 'menu' | 'race' = 'menu';
  private started = false;

  private seqTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicBus && this.ctx) {
      const target = enabled ? (this.musicMode === 'race' ? 0.34 : 0.18) : 0;
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMusicIntensity(mode: 'menu' | 'race'): void {
    this.musicMode = mode;
    if (this.musicBus && this.ctx) {
      const target = this.musicEnabled ? (mode === 'race' ? 0.34 : 0.18) : 0;
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
    }
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.36;
      master.connect(ctx.destination);
      this.masterGain = master;

      const musicBus = ctx.createGain();
      musicBus.gain.value = this.musicEnabled ? (this.musicMode === 'race' ? 0.34 : 0.18) : 0;
      musicBus.connect(master);
      this.musicBus = musicBus;

      // Dual-oscillator GT V8 engine synth
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 460;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 62;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 124;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineGain = engineGain;

      // Shared white-noise buffer for tire screech & percussion
      const bufSize = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuf;

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1350;
      screechFilter.Q.value = 4.5;

      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;

      noiseSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      noiseSrc.start();

      this.screechGain = screechGain;
      this.started = true;

      // Start procedural 136-BPM synthwave soundtrack scheduler
      this.nextStepTime = ctx.currentTime + 0.05;
      this.stepIndex = 0;
      this.seqTimerId = window.setInterval(this.scheduleMusicSteps, 45);
    } catch {
      // Ignore Web Audio blocks in restricted headless contexts
    }
  }

  private readonly scheduleMusicSteps = (): void => {
    if (!this.ctx || !this.musicBus || this.ctx.state !== 'running') return;
    if (this.muted || !this.musicEnabled) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
      return;
    }

    const stepDuration = 60 / 136 / 4; // 136 BPM 16th note (~0.1103s)
    const lookahead = 0.16;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.triggerMusicStep(this.stepIndex, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 64; // 4-bar loop (16 steps/bar)
    }
  };

  private triggerMusicStep(step: number, t: number, stepDur: number): void {
    if (!this.ctx || !this.musicBus) return;
    const bar = Math.floor(step / 16); // 0..3: F#m -> D -> A -> E
    const barStep = step % 16;

    // Chord root & arpeggio frequencies (F#2, D2, A2, E2)
    const bassRoots = [92.5, 73.42, 110.0, 82.41];
    const arpChords: number[][] = [
      [369.99, 440.0, 554.37, 739.99], // F#m
      [293.66, 369.99, 440.0, 587.33], // D
      [440.0, 554.37, 659.25, 880.0], // A
      [329.63, 415.3, 493.88, 659.25], // E
    ];

    const root = bassRoots[bar];
    const chord = arpChords[bar];

    // 1. Driving 16th-note Synthwave Bassline (ducks on beat 1)
    const bassOsc = this.ctx.createOscillator();
    const bassFilter = this.ctx.createBiquadFilter();
    const bassGain = this.ctx.createGain();
    bassOsc.type = 'sawtooth';
    // Alternate octave jump on syncopated 16ths for energetic groove
    const octaveBoost = barStep % 4 === 2 || barStep % 4 === 3 ? 2 : 1;
    bassOsc.frequency.setValueAtTime(root * octaveBoost, t);

    bassFilter.type = 'lowpass';
    bassFilter.Q.value = 3.2;
    bassFilter.frequency.setValueAtTime(this.musicMode === 'race' ? 740 : 420, t);
    bassFilter.frequency.exponentialRampToValueAtTime(160, t + stepDur * 0.9);

    const bassLevel = barStep % 4 === 0 ? 0.14 : 0.24;
    bassGain.gain.setValueAtTime(bassLevel, t);
    bassGain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.95);

    bassOsc.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(this.musicBus);
    bassOsc.start(t);
    bassOsc.stop(t + stepDur);

    // 2. Warm Pad Chord Swell at start of each bar
    if (barStep === 0) {
      for (let i = 0; i < 3; i++) {
        const padOsc = this.ctx.createOscillator();
        const padGain = this.ctx.createGain();
        padOsc.type = 'triangle';
        padOsc.frequency.setValueAtTime(chord[i] * 0.5, t);
        padGain.gain.setValueAtTime(0.001, t);
        padGain.gain.linearRampToValueAtTime(0.075, t + 0.18);
        padGain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 15.5);
        padOsc.connect(padGain);
        padGain.connect(this.musicBus);
        padOsc.start(t);
        padOsc.stop(t + stepDur * 16);
      }
    }

    // 3. Punchy Four-on-the-Floor Kick (every beat)
    if (barStep % 4 === 0) {
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(135, t);
      kickOsc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      kickGain.gain.setValueAtTime(this.musicMode === 'race' ? 0.52 : 0.28, t);
      kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      kickOsc.connect(kickGain);
      kickGain.connect(this.musicBus);
      kickOsc.start(t);
      kickOsc.stop(t + 0.18);
    }

    // Race-mode high-energy percussion + melodic synth lead arpeggio
    if (this.musicMode === 'race') {
      // 4. Snare on beats 2 & 4
      if ((barStep === 4 || barStep === 12) && this.noiseBuffer) {
        const snrSrc = this.ctx.createBufferSource();
        snrSrc.buffer = this.noiseBuffer;
        const snrFilter = this.ctx.createBiquadFilter();
        snrFilter.type = 'highpass';
        snrFilter.frequency.value = 950;
        const snrGain = this.ctx.createGain();
        snrGain.gain.setValueAtTime(0.24, t);
        snrGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        snrSrc.connect(snrFilter);
        snrFilter.connect(snrGain);
        snrGain.connect(this.musicBus);
        snrSrc.start(t);
        snrSrc.stop(t + 0.14);
      }

      // 5. Crisp off-beat / 16th hi-hat
      if (barStep % 2 === 1 && this.noiseBuffer) {
        const hatSrc = this.ctx.createBufferSource();
        hatSrc.buffer = this.noiseBuffer;
        const hatFilter = this.ctx.createBiquadFilter();
        hatFilter.type = 'highpass';
        hatFilter.frequency.value = 6500;
        const hatGain = this.ctx.createGain();
        const openHat = barStep % 4 === 2;
        hatGain.gain.setValueAtTime(openHat ? 0.11 : 0.06, t);
        hatGain.gain.exponentialRampToValueAtTime(0.001, t + (openHat ? 0.09 : 0.04));
        hatSrc.connect(hatFilter);
        hatFilter.connect(hatGain);
        hatGain.connect(this.musicBus);
        hatSrc.start(t);
        hatSrc.stop(t + 0.1);
      }

      // 6. Heroic 8th-note Synthwave Arpeggio Lead
      if (barStep % 2 === 0) {
        const pattern = [0, 2, 1, 3, 2, 3, 1, 2];
        const noteFreq = chord[pattern[(barStep / 2) % pattern.length]];
        const leadOsc = this.ctx.createOscillator();
        const leadFilter = this.ctx.createBiquadFilter();
        const leadGain = this.ctx.createGain();
        leadOsc.type = 'square';
        leadOsc.frequency.setValueAtTime(noteFreq, t);
        leadFilter.type = 'lowpass';
        leadFilter.frequency.setValueAtTime(2400, t);
        leadFilter.frequency.exponentialRampToValueAtTime(750, t + stepDur * 1.8);
        leadGain.gain.setValueAtTime(0.09, t);
        leadGain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.85);
        leadOsc.connect(leadFilter);
        leadFilter.connect(leadGain);
        leadGain.connect(this.musicBus);
        leadOsc.start(t);
        leadOsc.stop(t + stepDur * 1.9);
      }
    }
  }

  public updateTelemetry(rpm: number, driftIntensity: number, active: boolean): void {
    if (!this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.screechGain) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const normRpm = Math.max(0, Math.min(1, (rpm - 900) / 7200));
    const baseFreq = 46 + normRpm * 145;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.09 + normRpm * 0.12, now, 0.05);

    this.screechGain.gain.setTargetAtTime(driftIntensity * 0.14, now, 0.04);
  }

  public playCountdownTone(isGo: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.22));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.45 : 0.24));
  }

  public playImpact(strength: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    gain.gain.setValueAtTime(Math.min(0.45, strength * 0.38), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playLapChime(isFinish: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = isFinish ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public dispose(): void {
    if (this.seqTimerId !== null) {
      clearInterval(this.seqTimerId);
      this.seqTimerId = null;
    }
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
