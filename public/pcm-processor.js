/**
 * AudioWorkletProcessor capturing mono microphone audio, downsampling to 16 kHz,
 * and emitting 16-bit little-endian PCM buffers (~80ms chunks).
 */
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1280; // 80ms @ 16kHz
    this.outBuffer = new Int16Array(this.chunkSamples);
    this.outIndex = 0;
    this.resampleOffset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    const ratio = sampleRate / this.targetSampleRate;
    let pos = this.resampleOffset;

    while (pos < channel.length) {
      const idx0 = Math.floor(pos);
      const idx1 = Math.min(idx0 + 1, channel.length - 1);
      const frac = pos - idx0;
      const sample = channel[idx0] + (channel[idx1] - channel[idx0]) * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.outBuffer[this.outIndex++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.outIndex >= this.chunkSamples) {
        const copy = new Int16Array(this.outBuffer);
        this.port.postMessage(copy.buffer, [copy.buffer]);
        this.outIndex = 0;
      }

      pos += ratio;
    }

    this.resampleOffset = pos - channel.length;
    return true;
  }
}

registerProcessor('pcm-16k-processor', Pcm16kProcessor);
