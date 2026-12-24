import type { VoiceClipId } from './types';

const ALL_CLIPS: VoiceClipId[] = [
  'dest_xosh',
  'dest_xosh_bravo',
  'dest_xosh_biji',
  'dest_xosh_zor',
  'dest_xosh_round',
  'wrong_try',
];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private buffers = new Map<VoiceClipId, AudioBuffer>();
  private loading = new Map<VoiceClipId, Promise<AudioBuffer | null>>();
  private activeVoice: AudioBufferSourceNode | null = null;
  private muted = false;
  private lastVoiceTime = 0;
  private lastError: string | null = null;
  private ready = false;
  private onStatusChange?: (ready: boolean, error: string | null) => void;

  constructor(onStatusChange?: (ready: boolean, error: string | null) => void) {
    this.onStatusChange = onStatusChange;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getError(): string | null {
    return this.lastError;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (next && this.activeVoice) {
      try {
        this.activeVoice.stop();
      } catch {
        // Ignore already-stopped node
      }
      this.activeVoice = null;
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public preloadAll(): void {
    void this.loadClip('dest_xosh').then((buf) => {
      if (buf) {
        this.ready = true;
        this.lastError = null;
        this.onStatusChange?.(true, null);
      }
      // Warm remaining phrases softly in the background after primary "دەست خۆش!" is cached
      ALL_CLIPS.filter((id) => id !== 'dest_xosh').forEach((id, idx) => {
        setTimeout(() => {
          void this.loadClip(id);
        }, 250 * (idx + 1));
      });
    });
  }

  private async loadClip(clipId: VoiceClipId): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(clipId);
    if (existing) return existing;

    const inFlight = this.loading.get(clipId);
    if (inFlight) return inFlight;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(`/api/voice/${clipId}`);
        if (!res.ok) {
          let message = 'Kurdish voice unavailable';
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep default message
          }
          if (clipId === 'dest_xosh') {
            this.lastError = message;
            this.onStatusChange?.(this.ready, message);
          }
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        const ctx = this.unlock();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.buffers.set(clipId, decoded);
        if (clipId === 'dest_xosh') {
          this.ready = true;
          this.lastError = null;
          this.onStatusChange?.(true, null);
        }
        return decoded;
      } catch {
        if (clipId === 'dest_xosh') {
          this.lastError = 'Could not load Kurdish voice audio.';
          this.onStatusChange?.(this.ready, this.lastError);
        }
        return null;
      } finally {
        this.loading.delete(clipId);
      }
    })();

    this.loading.set(clipId, promise);
    return promise;
  }

  public async playVoice(clipId: VoiceClipId, options?: { force?: boolean; minGapMs?: number }): Promise<boolean> {
    if (this.muted) return false;
    const ctx = this.unlock();
    if (!ctx) return false;

    const nowMs = performance.now();
    const minGap = options?.minGapMs ?? 240;
    if (!options?.force && nowMs - this.lastVoiceTime < minGap) {
      return false;
    }

    let buffer = this.buffers.get(clipId) ?? null;
    if (!buffer) {
      // Load right away (if this was a manual preview or first tap)
      buffer = await this.loadClip(clipId);
      if (!buffer || this.muted) return false;
    }

    if (this.activeVoice) {
      try {
        this.activeVoice.stop();
      } catch {
        // Already ended
      }
      this.activeVoice = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1.0, ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);

    src.onended = () => {
      if (this.activeVoice === src) {
        this.activeVoice = null;
      }
    };

    this.lastVoiceTime = nowMs;
    this.activeVoice = src;
    src.start(0);
    return true;
  }

  public playBounce(intensity = 0.5): void {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.1, Math.min(1, intensity));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 120 + clamped * 55;
    osc.frequency.setValueAtTime(baseFreq * 1.35, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.085);

    gain.gain.setValueAtTime(0.055 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playCorrectPop(combo: number): void {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright ceramic pop
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(320, now);
    pop.frequency.exponentialRampToValueAtTime(840, now + 0.06);
    popGain.gain.setValueAtTime(0.16, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    pop.connect(popGain);
    popGain.connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.09);

    // Ascending pentatonic chime scaled with combo
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = notes[Math.min(Math.max(0, combo - 1), notes.length - 1)];

    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(freq, now + 0.02);
    chimeGain.gain.setValueAtTime(0.12, now + 0.02);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 0.02);
    chime.stop(now + 0.3);
  }

  public playBonusSparkle(): void {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [659.25, 880, 1174.66, 1318.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playWrong(): void {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(125, now + 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playRoundClear(): void {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  public destroy(): void {
    if (this.activeVoice) {
      try {
        this.activeVoice.stop();
      } catch {
        // Ignore
      }
      this.activeVoice = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
