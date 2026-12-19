/// <reference types="vite/client" />
import * as THREE from 'three/webgpu';
import dreadWorkletUrl from './dread-worklet.ts?worker&url';

export interface SpatialSource {
  readonly input: AudioNode;
  readonly panner: PannerNode;
  readonly occlusionFilter: BiquadFilterNode;
  setPosition: (x: number, y: number, z: number) => void;
  setOcclusionCutoff: (hz: number, rampSeconds?: number) => void;
  setReverbMix: (wet: number) => void;
  dispose: () => void;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private mixBus: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private convolverReturn: GainNode | null = null;
  private dreadNode: AudioWorkletNode | null = null;
  private masterVolume = 0.7;
  private unlocked = false;
  private workletLoading: Promise<void> | null = null;
  private pulsePhase = 0;
  private heartbeatAccum = 0;

  // Pre-allocated math objects for zero-allocation per-frame listener sync
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();

  public async unlock(initialVolume?: number): Promise<void> {
    if (initialVolume !== undefined) {
      this.masterVolume = Math.min(1, Math.max(0, initialVolume));
    }

    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;

      // Mandatory master bus chain: MixBus -> Brickwall Limiter (-1 dBFS) -> MasterGain -> destination
      const mixBus = ctx.createGain();
      mixBus.gain.value = 1.0;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.0;
      limiter.knee.value = 0.0;
      limiter.ratio.value = 20.0;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.05;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.masterVolume;

      mixBus.connect(limiter);
      limiter.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Shared cramped-concrete impulse response ConvolverNode
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createConcreteImpulseResponse(ctx);
      const convolverReturn = ctx.createGain();
      convolverReturn.gain.value = 0.55;
      convolver.connect(convolverReturn);
      convolverReturn.connect(mixBus);

      this.mixBus = mixBus;
      this.limiter = limiter;
      this.masterGain = masterGain;
      this.convolver = convolver;
      this.convolverReturn = convolverReturn;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.unlocked = true;
    await this.ensureDreadWorklet();
  }

  public isReady(): boolean {
    return this.unlocked && this.ctx !== null;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getMixBus(): GainNode | null {
    return this.mixBus;
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setDreadGainDb(db: number, rampSeconds = 0.03): void {
    if (!this.ctx || !this.dreadNode) return;
    const gainParam = this.dreadNode.parameters.get('gain');
    if (!gainParam) return;
    const linear = Math.pow(10, db / 20);
    const now = this.ctx.currentTime;
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(gainParam.value, now);
    gainParam.linearRampToValueAtTime(linear, now + Math.max(0.005, rampSeconds));
  }

  /**
   * Subtly modulates low-end dread-worklet tension pulse and quiet heartbeat stem
   * from MacroDirector `menace` (0..1), preserving wrong-silence moments.
   */
  public updateMenaceAudio(menace: number, dt: number, wrongSilence = false): void {
    if (!this.ctx || !this.unlocked) return;
    if (wrongSilence) {
      this.setDreadGainDb(-96, 0.02);
      return;
    }

    const clamped = Math.max(0, Math.min(1, menace));
    this.pulsePhase += dt * (0.45 + clamped * 0.9);
    const pulse = Math.sin(this.pulsePhase * Math.PI * 2) * (0.6 + clamped * 1.4);
    const targetDb = -25.5 + clamped * 9.0 + pulse;
    this.setDreadGainDb(targetDb, 0.14);

    // Quiet heartbeat stem only when menace >= 0.45 (never continuous loud combat music)
    if (clamped >= 0.45 && this.mixBus) {
      const bpm = 52 + (clamped - 0.45) * 62;
      const interval = 60 / bpm;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        const level = 0.035 + (clamped - 0.45) * 0.09;
        this.playQuietHeartbeat(level);
      }
    } else {
      this.heartbeatAccum = 0;
    }
  }

  private playQuietHeartbeat(level: number): void {
    if (!this.ctx || !this.mixBus) return;
    const ctx = this.ctx;
    const dest = this.mixBus;
    const now = ctx.currentTime;

    const triggerLub = (offset: number, peak: number, f0: number): void => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now + offset);
      osc.frequency.exponentialRampToValueAtTime(36, now + offset + 0.11);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(peak, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.13);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    };

    triggerLub(0, level, 58);
    triggerLub(0.16, level * 0.65, 52);
  }

  public syncListener(camera: THREE.Camera): void {
    if (!this.ctx || !this.unlocked) return;

    camera.getWorldPosition(this.tmpPos);
    camera.getWorldQuaternion(this.tmpQuat);
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.tmpQuat).normalize();
    this.tmpUp.set(0, 1, 0).applyQuaternion(this.tmpQuat).normalize();

    const listener = this.ctx.listener;
    if (listener.positionX) {
      const t = this.ctx.currentTime;
      listener.positionX.setValueAtTime(this.tmpPos.x, t);
      listener.positionY.setValueAtTime(this.tmpPos.y, t);
      listener.positionZ.setValueAtTime(this.tmpPos.z, t);
      listener.forwardX.setValueAtTime(this.tmpForward.x, t);
      listener.forwardY.setValueAtTime(this.tmpForward.y, t);
      listener.forwardZ.setValueAtTime(this.tmpForward.z, t);
      listener.upX.setValueAtTime(this.tmpUp.x, t);
      listener.upY.setValueAtTime(this.tmpUp.y, t);
      listener.upZ.setValueAtTime(this.tmpUp.z, t);
    } else {
      listener.setPosition(this.tmpPos.x, this.tmpPos.y, this.tmpPos.z);
      listener.setOrientation(
        this.tmpForward.x,
        this.tmpForward.y,
        this.tmpForward.z,
        this.tmpUp.x,
        this.tmpUp.y,
        this.tmpUp.z,
      );
    }
  }

  public createSpatialSource(
    x: number,
    y: number,
    z: number,
    options?: {
      occlusionCutoffHz?: number;
      reverbMix?: number;
      rolloffFactor?: number;
    },
  ): SpatialSource | null {
    if (!this.ctx || !this.mixBus || !this.convolver) return null;
    const ctx = this.ctx;

    const occlusionFilter = ctx.createBiquadFilter();
    occlusionFilter.type = 'lowpass';
    occlusionFilter.frequency.value = options?.occlusionCutoffHz ?? 18000;
    occlusionFilter.Q.value = 0.7;

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 0.9;
    panner.maxDistance = 18;
    panner.rolloffFactor = options?.rolloffFactor ?? 1.25;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1.0;

    const wetGain = ctx.createGain();
    wetGain.gain.value = options?.reverbMix ?? 0.35;

    // Input -> Wall Occlusion Low-Pass -> HRTF Panner -> (Dry + Concrete Convolver Wet) -> MixBus
    occlusionFilter.connect(panner);
    panner.connect(dryGain);
    panner.connect(wetGain);
    dryGain.connect(this.mixBus);
    wetGain.connect(this.convolver);

    return {
      input: occlusionFilter,
      panner,
      occlusionFilter,
      setPosition: (nx: number, ny: number, nz: number) => {
        const t = ctx.currentTime;
        panner.positionX.setValueAtTime(nx, t);
        panner.positionY.setValueAtTime(ny, t);
        panner.positionZ.setValueAtTime(nz, t);
      },
      setOcclusionCutoff: (hz: number, rampSeconds = 0.04) => {
        occlusionFilter.frequency.setTargetAtTime(hz, ctx.currentTime, rampSeconds);
      },
      setReverbMix: (wet: number) => {
        wetGain.gain.setTargetAtTime(Math.max(0, Math.min(1, wet)), ctx.currentTime, 0.02);
      },
      dispose: () => {
        occlusionFilter.disconnect();
        panner.disconnect();
        dryGain.disconnect();
        wetGain.disconnect();
      },
    };
  }

  private async ensureDreadWorklet(): Promise<void> {
    if (!this.ctx || !this.mixBus) return;
    if (this.dreadNode) return;
    if (this.workletLoading) {
      await this.workletLoading;
      return;
    }

    const ctx = this.ctx;
    const mixBus = this.mixBus;

    this.workletLoading = (async () => {
      try {
        await ctx.audioWorklet.addModule(dreadWorkletUrl);
        const node = new AudioWorkletNode(ctx, 'dread-bed-processor', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        node.connect(mixBus);
        this.dreadNode = node;
      } catch (err) {
        console.error('Failed to initialize dread-worklet AudioWorklet:', err);
      }
    })();

    await this.workletLoading;
  }

  private createConcreteImpulseResponse(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const duration = 0.65; // Cramped basement concrete booth tail
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Deterministic PRNG for reproducible early reflections + diffuse concrete tail
    let seed = 0x5f3759df;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / sampleRate;
        const decay = Math.exp(-t * 7.2);
        // Darken tail via simple 1-pole low-pass
        lp = lp * 0.62 + rand() * 0.38;
        data[i] = lp * decay * 0.5;
      }
      // Distinct early reflections for cramped 4m x 3.5m concrete walls
      const tapTimes = [0.008, 0.014, 0.021, 0.031];
      for (let k = 0; k < tapTimes.length; k += 1) {
        const idx = Math.min(length - 1, Math.floor((tapTimes[k] + ch * 0.0015) * sampleRate));
        data[idx] += (k % 2 === 0 ? 0.35 : -0.28) * Math.exp(-k * 0.45);
      }
    }

    return buffer;
  }

  public dispose(): void {
    this.dreadNode?.disconnect();
    this.convolver?.disconnect();
    this.convolverReturn?.disconnect();
    this.mixBus?.disconnect();
    this.limiter?.disconnect();
    this.masterGain?.disconnect();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
