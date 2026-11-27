/**
 * Lightweight Web Audio API volume monitor that detects active speakers
 * across local and remote MediaStreams without modifying audio output.
 */
export class AudioActivityMonitor {
  private audioCtx: AudioContext | null = null;
  private sources = new Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; data: Uint8Array<ArrayBuffer> }>();
  private intervalId: number | null = null;
  private onActiveChange: (activeIds: Set<string>) => void;

  constructor(onActiveChange: (activeIds: Set<string>) => void) {
    this.onActiveChange = onActiveChange;
  }

  start(): void {
    if (this.intervalId !== null) return;
    this.intervalId = window.setInterval(() => this.sample(), 220);
  }

  setStream(id: string, stream: MediaStream | null): void {
    this.removeStream(id);
    if (!stream || stream.getAudioTracks().length === 0) return;

    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }

      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      this.sources.set(id, {
        analyser,
        source,
        data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
      });
    } catch {
      // Browser autoplay or AudioContext restriction; fail silently without disrupting call
    }
  }

  removeStream(id: string): void {
    const existing = this.sources.get(id);
    if (existing) {
      try {
        existing.source.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.sources.delete(id);
    }
  }

  private sample(): void {
    const active = new Set<string>();
    for (const [id, entry] of this.sources.entries()) {
      entry.analyser.getByteFrequencyData(entry.data);
      let sum = 0;
      for (let i = 0; i < entry.data.length; i += 1) {
        sum += entry.data[i];
      }
      const average = sum / entry.data.length;
      if (average > 18) {
        active.add(id);
      }
    }
    this.onActiveChange(active);
  }

  dispose(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    for (const id of Array.from(this.sources.keys())) {
      this.removeStream(id);
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }
}
