// Tactile Web Audio API sound effects (zero external dependencies)
const SFX_STORAGE_KEY = 'pscf_sfx_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(SFX_STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(SFX_STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (!this.muted) this.click();
    return this.muted;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click() {
    this.tone(540, 0.065, 'triangle', 0.08);
  }

  public token() {
    this.tone(660, 0.07, 'sine', 0.1);
    this.tone(880, 0.09, 'sine', 0.08, 0.045);
  }

  public cardFlip() {
    this.tone(330, 0.08, 'triangle', 0.09);
    this.tone(523.25, 0.12, 'sine', 0.11, 0.07);
    this.tone(659.25, 0.14, 'sine', 0.11, 0.14);
    this.tone(783.99, 0.22, 'sine', 0.12, 0.21);
  }

  public upgrade() {
    this.tone(440, 0.09, 'triangle', 0.1);
    this.tone(554.37, 0.09, 'triangle', 0.1, 0.07);
    this.tone(659.25, 0.11, 'triangle', 0.11, 0.14);
    this.tone(880, 0.24, 'sine', 0.13, 0.21);
  }

  public turnNotify() {
    this.tone(523.25, 0.1, 'sine', 0.09);
    this.tone(659.25, 0.18, 'sine', 0.1, 0.09);
  }

  public error() {
    this.tone(210, 0.14, 'sawtooth', 0.07);
    this.tone(165, 0.18, 'sawtooth', 0.07, 0.09);
  }

  public victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.25, 'triangle', 0.12, i * 0.1));
  }
}

export const sfx = new SoundEngine();
