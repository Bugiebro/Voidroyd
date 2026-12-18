import type { GameEventType } from '../game/types.ts';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playEvent(type: GameEventType): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (type === 'punch') {
      this.tone(ctx, 'triangle', 170, 65, now, 0.09, 0.14);
    } else if (type === 'block_place') {
      this.tone(ctx, 'square', 320, 440, now, 0.05, 0.07);
    } else if (type === 'block_break') {
      this.tone(ctx, 'sawtooth', 140, 55, now, 0.1, 0.09);
    } else if (type === 'bomb_explode') {
      this.tone(ctx, 'sawtooth', 130, 34, now, 0.28, 0.2);
      this.tone(ctx, 'triangle', 95, 28, now + 0.02, 0.25, 0.16);
    } else if (type === 'jump') {
      this.tone(ctx, 'sine', 240, 460, now, 0.08, 0.08);
    } else if (type === 'dash') {
      this.tone(ctx, 'triangle', 480, 210, now, 0.12, 0.11);
    } else if (type === 'heal') {
      this.tone(ctx, 'sine', 440, 660, now, 0.16, 0.1);
      this.tone(ctx, 'sine', 660, 880, now + 0.07, 0.16, 0.08);
    } else if (type === 'rune_spin') {
      this.tone(ctx, 'triangle', 392, 587, now, 0.12, 0.11);
      this.tone(ctx, 'triangle', 587, 784, now + 0.08, 0.14, 0.11);
      this.tone(ctx, 'sine', 784, 1046, now + 0.16, 0.2, 0.12);
    } else if (type === 'pickup') {
      this.tone(ctx, 'sine', 520, 760, now, 0.07, 0.07);
    } else if (type === 'ko') {
      this.tone(ctx, 'sawtooth', 220, 58, now, 0.3, 0.16);
    } else if (type === 'revive') {
      this.tone(ctx, 'sine', 330, 990, now, 0.32, 0.15);
    } else if (type === 'void_rise') {
      this.tone(ctx, 'sawtooth', 110, 82, now, 0.45, 0.14);
    } else if (type === 'shard_throw') {
      this.tone(ctx, 'triangle', 620, 940, now, 0.09, 0.1);
    } else if (type === 'void_bounce') {
      this.tone(ctx, 'sine', 180, 740, now, 0.24, 0.15);
    }
  }

  public playCaseTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.tone(ctx, 'square', 680, 520, ctx.currentTime, 0.025, 0.045);
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const soundEngine = new SoundEngine();
