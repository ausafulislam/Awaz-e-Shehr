import type { AudioLevelCallback, AudioLevelSource } from '@/types/awaz';

/**
 * Real-time microphone RMS & frequency level source.
 * Only started after user explicitly taps Start and grants permission.
 * Never records, stores, or transmits audio.
 */
export class MicLevelSource implements AudioLevelSource {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId = 0;
  private subscribers = new Set<AudioLevelCallback>();
  private stopped = false;

  async start(): Promise<void> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('UNSUPPORTED_BROWSER');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioContextCtor();
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    source.connect(this.analyser);

    const timeBuffer = new Uint8Array(this.analyser.fftSize);
    const freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
    let smoothed = 0;

    const tick = () => {
      if (this.stopped || !this.analyser) return;
      this.analyser.getByteTimeDomainData(timeBuffer);
      this.analyser.getByteFrequencyData(freqBuffer);

      let sumSquares = 0;
      for (let i = 0; i < timeBuffer.length; i++) {
        const normalized = (timeBuffer[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / timeBuffer.length);
      const boosted = Math.min(1, rms * 3.4);
      const alpha = boosted > smoothed ? 0.38 : 0.14;
      smoothed += (boosted - smoothed) * alpha;

      this.subscribers.forEach((cb) => cb(smoothed, freqBuffer));
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  subscribe(callback: AudioLevelCallback): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  stop(): void {
    this.stopped = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.subscribers.clear();
  }
}

/**
 * Generates a realistic speech-like syllable envelope with natural pauses
 * for the agent speaking state or when mic access is unavailable.
 */
export class SimulatedSpeechSource implements AudioLevelSource {
  private timerId: ReturnType<typeof setInterval> | null = null;
  private subscribers = new Set<AudioLevelCallback>();
  private phase = 0;
  private burstRemaining = 0;
  private pauseRemaining = 0;
  private currentLevel = 0;

  constructor(private mode: 'speech' | 'gentle' = 'speech') {
    this.startLoop();
  }

  private startLoop() {
    const freqBuffer = new Uint8Array(128);
    this.timerId = setInterval(() => {
      this.phase += 0.34;
      let target = 0;

      if (this.mode === 'gentle') {
        target = 0.22 + 0.14 * Math.sin(this.phase * 0.7);
      } else {
        if (this.pauseRemaining > 0) {
          this.pauseRemaining--;
          target = 0.04;
        } else {
          if (this.burstRemaining <= 0) {
            if (Math.random() < 0.25) {
              this.pauseRemaining = 3 + Math.floor(Math.random() * 5);
            } else {
              this.burstRemaining = 4 + Math.floor(Math.random() * 8);
            }
          }
          if (this.burstRemaining > 0) {
            this.burstRemaining--;
            target = 0.35 + Math.random() * 0.55;
          }
        }
      }

      const alpha = target > this.currentLevel ? 0.45 : 0.2;
      this.currentLevel += (target - this.currentLevel) * alpha;

      for (let i = 0; i < freqBuffer.length; i++) {
        const bell = Math.exp(-Math.pow((i - 16) / 26, 2));
        const jitter = 0.7 + 0.3 * Math.sin(this.phase * 1.3 + i * 0.35);
        freqBuffer[i] = Math.min(255, Math.round(this.currentLevel * 240 * bell * jitter));
      }

      this.subscribers.forEach((cb) => cb(this.currentLevel, freqBuffer));
    }, 50);
  }

  subscribe(callback: AudioLevelCallback): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.subscribers.clear();
  }
}
