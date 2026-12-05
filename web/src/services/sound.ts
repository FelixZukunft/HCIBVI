/**
 * S-1/S-2: Web Audio tones that mirror every cue. LEFT = low tone, RIGHT = high tone
 * (CENTER sends a cue to both phones, so both tones play together). Tone length = vibration length.
 */
import type { Role } from '../../../shared/protocol';

export const TONE_HZ: Record<Role, number> = { LEFT: 330, RIGHT: 880 };

export class TonePlayer {
  private ctx: AudioContext | null = null;

  constructor(private onStateChange: () => void = () => {}) {}

  /** Browsers only start audio after a user gesture; call this from any click/keypress. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.ctx.onstatechange = () => this.onStateChange();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      /* no audio device */
    }
  }

  get blocked(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  play(role: Role, durationMs: number, volume: number): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || volume <= 0) return;
    if (ctx.state === 'running') return this.tone(ctx, role, durationMs, volume);
    // Resuming is async. Only wait for it during a user gesture (e.g. the L/C/R key that
    // triggered this cue) – otherwise tones would pile up and all play at the next click.
    if (navigator.userActivation?.isActive) {
      ctx.resume().then(() => ctx.state === 'running' && this.tone(ctx, role, durationMs, volume), () => {});
    }
  }

  private tone(ctx: AudioContext, role: Role, durationMs: number, volume: number): void {
    const t0 = ctx.currentTime + 0.01;
    const dur = Math.max(0.08, durationMs / 1000);
    const gain = ctx.createGain();
    const peak = 0.35 * Math.min(1, Math.max(0, volume));
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.015);
    gain.gain.setValueAtTime(peak, t0 + dur - 0.06);
    gain.gain.linearRampToValueAtTime(0, t0 + dur);
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = TONE_HZ[role];
    osc.connect(gain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => gain.disconnect();
  }
}
