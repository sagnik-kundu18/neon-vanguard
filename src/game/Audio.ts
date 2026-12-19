import { GameSettings, WeaponId } from './types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: GameSettings = {
    musicVolume: 0.45,
    sfxVolume: 0.72,
    musicMuted: false,
    sfxMuted: false,
    haptics: true,
    autoFireDesktop: false,
  };

  private musicTimer: number | null = null;
  private step = 0;
  private musicActive = false;
  private isBossWave = false;
  private isOverdrive = false;
  private lastShotAt = 0;
  private lastHitAt = 0;
  private lastGemAt = 0;

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (this.ctx && this.sfxGain && this.musicGain) {
      const sfxTarget = settings.sfxMuted ? 0 : settings.sfxVolume * 0.4;
      const musTarget = settings.musicMuted ? 0 : settings.musicVolume * 0.24;
      this.sfxGain.gain.setTargetAtTime(sfxTarget, this.ctx.currentTime, 0.02);
      this.musicGain.gain.setTargetAtTime(musTarget, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.6);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applySettings(this.settings);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMusicState(active: boolean, bossWave: boolean, overdrive: boolean): void {
    this.musicActive = active;
    this.isBossWave = bossWave;
    this.isOverdrive = overdrive;

    if (active && this.musicTimer === null) {
      this.scheduleNextBeat();
    } else if (!active && this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleNextBeat(): void {
    if (!this.musicActive) {
      this.musicTimer = null;
      return;
    }

    const bpm = this.isOverdrive ? 96 : this.isBossWave ? 132 : 116;
    const stepMs = (60 / bpm / 2) * 1000; // eighth-note pulse

    this.playSynthwaveStep(this.step);
    this.step = (this.step + 1) % 32;

    this.musicTimer = window.setTimeout(() => this.scheduleNextBeat(), stepMs);
  }

  private playSynthwaveStep(step: number): void {
    if (!this.ctx || !this.musicGain || this.settings.musicMuted || this.settings.musicVolume <= 0.01) {
      return;
    }
    const t = this.ctx.currentTime;

    // Driving dark synthwave bassline (A minor -> F -> G -> E)
    const roots = [55.0, 55.0, 43.65, 49.0];
    const bar = Math.floor(step / 8);
    const root = roots[bar % roots.length];
    const octave = step % 2 === 0 ? 1 : 2;
    const pitchDrop = this.isOverdrive ? 0.75 : 1.0;

    // Bass synth pulse
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(root * octave * pitchDrop, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.isBossWave ? 620 : 380, t);
    filter.frequency.exponentialRampToValueAtTime(110, t + 0.16);
    filter.Q.value = this.isBossWave ? 5.2 : 2.5;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.23);

    // Subtle kick on quarter notes
    if (step % 2 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(this.isBossWave ? 150 : 125, t);
      kOsc.frequency.exponentialRampToValueAtTime(36, t + 0.11);
      kGain.gain.setValueAtTime(this.isBossWave ? 0.55 : 0.35, t);
      kGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      kOsc.connect(kGain);
      kGain.connect(this.musicGain);
      kOsc.start(t);
      kOsc.stop(t + 0.16);
    }

    // Tension arpeggio during Boss Waves
    if (this.isBossWave && step % 2 === 1) {
      const arpNotes = [220, 261.63, 329.63, 392.0];
      const aOsc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      aOsc.type = 'square';
      aOsc.frequency.setValueAtTime(arpNotes[step % arpNotes.length] * pitchDrop, t);
      aGain.gain.setValueAtTime(0.0001, t);
      aGain.gain.linearRampToValueAtTime(0.11, t + 0.008);
      aGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      aOsc.connect(aGain);
      aGain.connect(this.musicGain);
      aOsc.start(t);
      aOsc.stop(t + 0.16);
    }
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || this.settings.sfxMuted || this.settings.sfxVolume <= 0.01) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    volume: number
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.sfxMuted || this.settings.sfxVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  public playShoot(weapon: WeaponId): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotAt < 0.04) return;
    this.lastShotAt = now;
    const j = 0.94 + Math.random() * 0.12;
    switch (weapon) {
      case 'pulse':
        this.tone('triangle', 860 * j, 190 * j, 0.08, 0.2);
        break;
      case 'scatter':
        this.noise(0.11, 'lowpass', 1400, 180, 1.0, 0.24);
        this.tone('sawtooth', 320 * j, 95, 0.1, 0.18);
        break;
      case 'railgun':
        this.tone('sawtooth', 1400 * j, 220, 0.19, 0.26);
        this.tone('sine', 420 * j, 110, 0.22, 0.2);
        break;
      case 'swarm':
        this.noise(0.14, 'bandpass', 2200, 480, 2.0, 0.2);
        this.tone('triangle', 520 * j, 820 * j, 0.1, 0.12);
        break;
    }
  }

  public playHit(isCrit: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!isCrit && now - this.lastHitAt < 0.045) return;
    this.lastHitAt = now;
    if (isCrit) {
      this.tone('triangle', 1120, 1680, 0.09, 0.19);
      this.tone('sine', 560, 280, 0.08, 0.12);
    } else {
      this.tone('square', 280 + Math.random() * 90, 120, 0.04, 0.08);
    }
  }

  public playShieldDeflect(): void {
    this.tone('sine', 960, 1480, 0.07, 0.16);
  }

  public playExplode(tier: 'small' | 'heavy' | 'boss'): void {
    if (tier === 'boss') {
      this.noise(0.6, 'lowpass', 980, 60, 0.8, 0.52);
      this.tone('sawtooth', 190, 26, 0.58, 0.42);
      this.tone('sine', 95, 20, 0.65, 0.45, 0.08);
    } else if (tier === 'heavy') {
      this.noise(0.32, 'lowpass', 740, 90, 1.0, 0.36);
      this.tone('sawtooth', 165, 42, 0.28, 0.28);
    } else {
      this.noise(0.15, 'lowpass', 1250, 140, 1.1, 0.2);
      this.tone('triangle', 220 + Math.random() * 50, 58, 0.13, 0.16);
    }
  }

  public playDash(): void {
    this.noise(0.19, 'bandpass', 1900, 320, 1.9, 0.34);
    this.tone('sine', 540, 210, 0.13, 0.14);
  }

  public playOverdrive(): void {
    const notes = [220, 329.63, 440, 659.25, 880];
    notes.forEach((f, i) => {
      this.tone('sawtooth', f, f * 1.18, 0.32, 0.16, i * 0.045);
    });
    this.noise(0.45, 'bandpass', 600, 3200, 1.4, 0.28);
  }

  public playLevelUp(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.04, 0.24, 0.22, i * 0.06);
    });
  }

  public playPickup(kind: 'xp' | 'shard' | 'health'): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (kind === 'xp' && now - this.lastGemAt < 0.05) return;
    if (kind === 'xp') {
      this.lastGemAt = now;
      this.tone('sine', 780 + Math.random() * 240, 1180, 0.06, 0.09);
    } else if (kind === 'shard') {
      this.tone('triangle', 660, 1320, 0.11, 0.16);
      this.tone('sine', 990, 1580, 0.12, 0.12, 0.04);
    } else {
      [440, 554, 659].forEach((f, i) => this.tone('triangle', f, f * 1.05, 0.14, 0.18, i * 0.05));
    }
  }

  public playPlayerHit(): void {
    this.noise(0.24, 'lowpass', 520, 80, 1.4, 0.42);
    this.tone('sawtooth', 180, 48, 0.24, 0.3);
  }

  public playSniperCharge(): void {
    this.tone('sine', 980, 1420, 0.22, 0.08);
  }

  public playBossPhase(): void {
    [165, 155, 146].forEach((f, i) => {
      this.tone('sawtooth', f, f * 0.85, 0.36, 0.24, i * 0.12);
    });
  }

  public playUiClick(): void {
    this.tone('triangle', 620, 840, 0.05, 0.11);
  }

  public playGameOver(): void {
    [392, 349.23, 293.66, 220, 146.83].forEach((f, i) => {
      this.tone('sawtooth', f, f * 0.84, 0.26, 0.2, i * 0.11);
    });
  }

  public dispose(): void {
    this.setMusicState(false, false, false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
