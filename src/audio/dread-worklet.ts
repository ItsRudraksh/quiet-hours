// Ambient AudioWorklet global declarations for strict TypeScript without modifying tsconfig.json
interface AudioParamDescriptor {
  name: string;
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  automationRate?: 'a-rate' | 'k-rate';
}

declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean;
}

declare function registerProcessor(
  name: string,
  processorCtor: {
    new (): AudioWorkletProcessor;
    parameterDescriptors?: AudioParamDescriptor[];
  },
): void;

declare const sampleRate: number;

const TWO_PI = Math.PI * 2;
const BASELINE_GAIN = 0.0631; // -24 dB

class DreadBedProcessor extends AudioWorkletProcessor {
  private phase45 = 0;
  private phase62 = 0;
  private phase60 = 0;
  private phaseLfo = 0;
  private hissState = 0;
  private rngState = 0x13579bdf;

  public static get parameterDescriptors(): AudioParamDescriptor[] {
    return [
      {
        name: 'gain',
        defaultValue: BASELINE_GAIN,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate',
      },
    ];
  }

  private nextNoise(): number {
    // Fast xorshift32 PRNG in [-1, 1]
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return (this.rngState / 2147483648) - 1;
  }

  public process(
    _inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean {
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const left = output[0];
    const right = output[1] ?? left;
    const gainParam = parameters.gain;
    const sr = sampleRate > 0 ? sampleRate : 48000;

    const inc45 = TWO_PI * 45 / sr;
    const inc62 = TWO_PI * 62 / sr;
    const inc60 = TWO_PI * 60 / sr;
    const incLfo = TWO_PI * 0.11 / sr;

    for (let i = 0; i < left.length; i += 1) {
      const g = gainParam.length > 1 ? gainParam[i] : gainParam[0];

      // Slow organic sub-bass drift
      const lfo = Math.sin(this.phaseLfo);
      const sub45 = Math.sin(this.phase45) * 0.42;
      const sub62 = Math.sin(this.phase62 + lfo * 0.18) * 0.32;

      // 60 Hz fluorescent ballast hum + subtle 120 Hz & 180 Hz harmonics
      const hum60 =
        Math.sin(this.phase60) * 0.16 +
        Math.sin(this.phase60 * 2) * 0.05 +
        Math.sin(this.phase60 * 3) * 0.025;

      // Subtle tape hiss (1-pole low-passed noise)
      const white = this.nextNoise();
      this.hissState = this.hissState * 0.72 + white * 0.28;
      const hiss = this.hissState * 0.09;

      const sample = (sub45 + sub62 + hum60 + hiss) * g;
      left[i] = sample;
      if (right !== left) {
        // Tiny stereo decorrelation for tape hiss without phase-cancelling sub-bass
        right[i] = (sub45 + sub62 + hum60 - hiss * 0.85) * g;
      }

      this.phase45 += inc45;
      if (this.phase45 >= TWO_PI) this.phase45 -= TWO_PI;

      this.phase62 += inc62;
      if (this.phase62 >= TWO_PI) this.phase62 -= TWO_PI;

      this.phase60 += inc60;
      if (this.phase60 >= TWO_PI) this.phase60 -= TWO_PI;

      this.phaseLfo += incLfo;
      if (this.phaseLfo >= TWO_PI) this.phaseLfo -= TWO_PI;
    }

    return true;
  }
}

registerProcessor('dread-bed-processor', DreadBedProcessor);
