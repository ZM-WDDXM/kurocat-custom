import purrLoopUrl from './assets/purr-loop.wav';

/**
 * Real purr playback: a hand-trimmed seamless loop of an actual cat purring
 * recording (9.6s, normalized, crossfaded seam), driven by the same smooth
 * petting-intensity envelope as before. A barely-audible slow breathing swell
 * keeps the loop from feeling mechanical during long petting sessions.
 */
class CatAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private graphReady = false;
  private loading = false;
  private masterGain: GainNode | null = null;
  private currentIntensity = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.setPurrIntensity(0);
    }
  }

  /**
   * Kicks off the (async) sample load the first time purring is wanted.
   * Returns true only once the looping graph is live.
   */
  private ensurePurrGraph(): boolean {
    if (!this.enabled) return false;
    if (this.graphReady) return true;
    if (this.loading) return false;

    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;

    this.loading = true;
    void this.buildPurrGraph(new AC()).finally(() => {
      this.loading = false;
    });
    return false;
  }

  private async buildPurrGraph(ctx: AudioContext): Promise<void> {
    try {
      const res = await fetch(purrLoopUrl);
      if (!res.ok) throw new Error(`purr loop fetch failed: ${res.status}`);
      const bytes = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(bytes);

      // Looping source of the real recording
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      // Very subtle slow breathing swell (~0.6 Hz, ±5%) so the loop breathes
      const breathGain = ctx.createGain();
      breathGain.gain.value = 1.0;
      const breathLfo = ctx.createOscillator();
      breathLfo.type = 'sine';
      breathLfo.frequency.value = 0.6;
      const breathDepth = ctx.createGain();
      breathDepth.gain.value = 0.05;
      breathLfo.connect(breathDepth);
      breathDepth.connect(breathGain.gain);

      // Master output gain (starts silent, ramps smoothly during petting)
      const master = ctx.createGain();
      master.gain.value = 0;

      src.connect(breathGain);
      breathGain.connect(master);
      master.connect(ctx.destination);

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      src.start();
      breathLfo.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.graphReady = true;
      // Apply whatever intensity was requested while the sample was loading
      this.applyIntensity(this.currentIntensity);
    } catch (err) {
      console.warn('[CatAudio] purr sample unavailable, purring disabled:', err);
    }
  }

  private applyIntensity(target: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Volume stays at the quieter level; the envelope is back to the previous
    // responsive feel (fast swell in, gentle release) instead of the 5s ramp.
    const targetGain = target * 0.045;
    const timeConst = target > 0.01 ? 0.14 : 0.22;
    this.masterGain.gain.setTargetAtTime(targetGain, now, timeConst);
  }

  /**
   * Smoothly drives real purr playback (0 = silent, 1 = full cozy purr).
   */
  public setPurrIntensity(intensity: number): void {
    const target = this.enabled ? Math.max(0, Math.min(1, intensity)) : 0;
    if (target <= 0.01 && !this.graphReady && !this.loading) return;
    if (Math.abs(target - this.currentIntensity) < 0.005 && this.graphReady) return;
    this.currentIntensity = target;

    if (target > 0.01 && !this.graphReady) {
      this.ensurePurrGraph();
      return;
    }
    if (!this.graphReady) return;

    if (target > 0.01 && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.applyIntensity(target);
  }
}

export const catAudio = new CatAudio();
