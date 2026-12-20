/// <reference types="vite/client" />
import * as THREE from 'three/webgpu';
import dreadWorkletUrl from './dread-worklet.ts?worker&url';
import { SampleBank, type SampleKey } from './SampleBank';

export type ReverbZone = 'booth' | 'corridor' | 'lobby';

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
  private ambienceBus: GainNode | null = null;
  private ambienceDuckGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private mixBus: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private convolverReturn: GainNode | null = null;
  private reverbBuffers: Partial<Record<ReverbZone, AudioBuffer>> = {};
  private currentReverbZone: ReverbZone = 'booth';
  private dreadNode: AudioWorkletNode | null = null;
  private readonly sampleBank = new SampleBank();
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainTargetGain = 0.24;
  private rainMuted = false;
  private masterVolume = 0.7;
  private ambienceVolume = 0.8;
  private sfxVolume = 0.85;
  private voiceVolume = 0.9;
  private unlocked = false;
  private workletLoading: Promise<void> | null = null;
  private pulsePhase = 0;
  private heartbeatAccum = 0;

  // Pre-allocated math objects for zero-allocation per-frame listener sync
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();

  public async unlock(
    initialVolume?: number,
    busVolumes?: { ambience?: number; sfx?: number; voice?: number },
  ): Promise<void> {
    if (initialVolume !== undefined) {
      this.masterVolume = Math.min(1, Math.max(0, initialVolume));
    }
    if (busVolumes?.ambience !== undefined) {
      this.ambienceVolume = Math.min(1, Math.max(0, busVolumes.ambience));
    }
    if (busVolumes?.sfx !== undefined) {
      this.sfxVolume = Math.min(1, Math.max(0, busVolumes.sfx));
    }
    if (busVolumes?.voice !== undefined) {
      this.voiceVolume = Math.min(1, Math.max(0, busVolumes.voice));
    }

    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;

      // Mandatory master bus chain:
      // (ambienceBus | sfxBus | voiceBus) -> mixBus -> Brickwall Limiter (-1 dBFS) -> masterGain -> destination
      const mixBus = ctx.createGain();
      mixBus.gain.value = 1.0;

      const ambienceBus = ctx.createGain();
      ambienceBus.gain.value = this.ambienceVolume;
      const ambienceDuckGain = ctx.createGain();
      ambienceDuckGain.gain.value = 1.0;
      ambienceBus.connect(ambienceDuckGain);
      ambienceDuckGain.connect(mixBus);

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.sfxVolume;
      sfxBus.connect(mixBus);

      const voiceBus = ctx.createGain();
      voiceBus.gain.value = this.voiceVolume;
      voiceBus.connect(mixBus);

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

      // Cache 3 zone-specific procedural impulse responses
      this.reverbBuffers = {
        booth: this.createZoneImpulseResponse(ctx, 'booth'),
        corridor: this.createZoneImpulseResponse(ctx, 'corridor'),
        lobby: this.createZoneImpulseResponse(ctx, 'lobby'),
      };

      const convolver = ctx.createConvolver();
      convolver.buffer = this.reverbBuffers[this.currentReverbZone] ?? this.reverbBuffers.booth ?? null;
      const convolverReturn = ctx.createGain();
      convolverReturn.gain.value = this.getZoneReturnGain(this.currentReverbZone);
      convolver.connect(convolverReturn);
      convolverReturn.connect(mixBus);

      this.ambienceBus = ambienceBus;
      this.ambienceDuckGain = ambienceDuckGain;
      this.sfxBus = sfxBus;
      this.voiceBus = voiceBus;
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
    await this.sampleBank.preload(this.ctx);
    this.ensureRainLoop();
  }

  public getSample(key: SampleKey): AudioBuffer | null {
    return this.sampleBank.get(key);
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

  public getAmbienceBus(): GainNode | null {
    return this.ambienceBus ?? this.mixBus;
  }

  public getSfxBus(): GainNode | null {
    return this.sfxBus ?? this.mixBus;
  }

  public getVoiceBus(): GainNode | null {
    return this.voiceBus ?? this.mixBus;
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setAmbienceVolume(volume: number): void {
    this.ambienceVolume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(this.ambienceVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setVoiceVolume(volume: number): void {
    this.voiceVolume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.voiceBus) {
      this.voiceBus.gain.setTargetAtTime(this.voiceVolume, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * Smoothly ducks `ambienceBus` by ~-6 dB (0.5x of current ambienceVolume) for `durationSec`
   * during voice-over playback, then releases over 0.35s without clicks.
   */
  public duckAmbienceForVoice(durationSec: number): void {
    if (!this.ctx || !this.ambienceDuckGain || durationSec <= 0) return;
    const now = this.ctx.currentTime;
    const g = this.ambienceDuckGain.gain;
    const attack = 0.08;
    const release = 0.35;
    const holdEnd = now + attack + durationSec;

    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.5, now + attack);
    g.setValueAtTime(0.5, holdEnd);
    g.linearRampToValueAtTime(1.0, holdEnd + release);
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

    // Softly cut rain_concrete during Cold Open wrong-silence (<= -40 dB)
    this.setRainMuted(db <= -40, db <= -40 ? rampSeconds : Math.max(0.25, rampSeconds));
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
    this.setRainMuted(false, 0.25);

    const clamped = Math.max(0, Math.min(1, menace));
    this.pulsePhase += dt * (0.45 + clamped * 0.9);
    const pulse = Math.sin(this.pulsePhase * Math.PI * 2) * (0.6 + clamped * 1.4);
    const targetDb = -25.5 + clamped * 9.0 + pulse;
    this.setDreadGainDb(targetDb, 0.14);

    // Quiet heartbeat stem only when menace >= 0.45 (never continuous loud combat music)
    if (clamped >= 0.45 && (this.ambienceBus || this.mixBus)) {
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
    const dest = this.ambienceBus ?? this.mixBus;
    if (!this.ctx || !dest) return;
    const ctx = this.ctx;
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
      bus?: 'ambience' | 'sfx' | 'voice';
    },
  ): SpatialSource | null {
    const dryDest =
      options?.bus === 'ambience'
        ? (this.ambienceBus ?? this.mixBus)
        : options?.bus === 'voice'
          ? (this.voiceBus ?? this.mixBus)
          : (this.sfxBus ?? this.mixBus);
    if (!this.ctx || !dryDest || !this.convolver) return null;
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

    // Input -> Wall Occlusion Low-Pass -> HRTF Panner -> (Dry + Concrete Convolver Wet) -> Bus -> MixBus
    occlusionFilter.connect(panner);
    panner.connect(dryGain);
    panner.connect(wetGain);
    dryGain.connect(dryDest);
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
    const dest = this.ambienceBus ?? this.mixBus;
    if (!this.ctx || !dest) return;
    if (this.dreadNode) return;
    if (this.workletLoading) {
      await this.workletLoading;
      return;
    }

    const ctx = this.ctx;

    this.workletLoading = (async () => {
      try {
        await ctx.audioWorklet.addModule(dreadWorkletUrl);
        const node = new AudioWorkletNode(ctx, 'dread-bed-processor', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        node.connect(dest);
        this.dreadNode = node;
      } catch (err) {
        console.error('Failed to initialize dread-worklet AudioWorklet:', err);
      }
    })();

    await this.workletLoading;
  }

  public setReverbZone(zone: ReverbZone): void {
    this.currentReverbZone = zone;
    if (!this.ctx || !this.convolver || !this.convolverReturn) return;
    const buffer = this.reverbBuffers[zone];
    if (buffer && this.convolver.buffer !== buffer) {
      this.convolver.buffer = buffer;
    }
    this.convolverReturn.gain.setTargetAtTime(
      this.getZoneReturnGain(zone),
      this.ctx.currentTime,
      0.04,
    );
  }

  private getZoneReturnGain(zone: ReverbZone): number {
    if (zone === 'corridor') return 0.62;
    if (zone === 'lobby') return 0.48;
    return 0.42;
  }

  private createZoneImpulseResponse(ctx: AudioContext, zone: ReverbZone): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const duration = zone === 'corridor' ? 1.35 : zone === 'lobby' ? 0.85 : 0.35;
    const decayRate = zone === 'corridor' ? 3.8 : zone === 'lobby' ? 5.6 : 12.5;
    // Higher lpCoeff = warmer low-pass rolloff; lower lpCoeff = brighter high tail
    const lpCoeff = zone === 'booth' ? 0.74 : zone === 'corridor' ? 0.48 : 0.32;
    const tapTimes =
      zone === 'corridor'
        ? [0.014, 0.029, 0.047, 0.072, 0.105]
        : zone === 'lobby'
          ? [0.019, 0.036, 0.058, 0.088]
          : [0.005, 0.011, 0.017, 0.024];

    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    let seed =
      zone === 'corridor' ? 0x5f3759df : zone === 'lobby' ? 0x3a91c2b7 : 0x1e4b7a29;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / sampleRate;
        const decay = Math.exp(-t * decayRate);
        const sample = rand();
        lp = lp * lpCoeff + sample * (1 - lpCoeff);
        data[i] = lp * decay * 0.48;
      }
      for (let k = 0; k < tapTimes.length; k += 1) {
        const idx = Math.min(length - 1, Math.floor((tapTimes[k] + ch * 0.0015) * sampleRate));
        data[idx] += (k % 2 === 0 ? 0.34 : -0.27) * Math.exp(-k * 0.42);
      }
    }

    return buffer;
  }

  private ensureRainLoop(): void {
    const dest = this.ambienceBus ?? this.mixBus;
    if (!this.ctx || !dest || this.rainSource) return;
    const buffer = this.sampleBank.get('rain_concrete');
    if (!buffer) return;

    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    if (!this.rainMuted) {
      gain.gain.linearRampToValueAtTime(this.rainTargetGain, now + 0.6);
    }
    gain.connect(dest);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start(now);

    this.rainGain = gain;
    this.rainSource = src;
  }

  private setRainMuted(muted: boolean, rampSeconds: number): void {
    if (this.rainMuted === muted) return;
    this.rainMuted = muted;
    if (!this.ctx || !this.rainGain) return;

    const now = this.ctx.currentTime;
    const g = this.rainGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    if (muted) {
      g.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, rampSeconds));
    } else {
      g.linearRampToValueAtTime(this.rainTargetGain, now + Math.max(0.05, rampSeconds));
    }
  }

  public dispose(): void {
    try {
      this.rainSource?.stop();
    } catch {
      // Ignore if already stopped
    }
    this.rainSource?.disconnect();
    this.rainGain?.disconnect();
    this.rainSource = null;
    this.rainGain = null;
    this.sampleBank.dispose();
    this.dreadNode?.disconnect();
    this.convolver?.disconnect();
    this.convolverReturn?.disconnect();
    this.ambienceBus?.disconnect();
    this.ambienceDuckGain?.disconnect();
    this.ambienceDuckGain = null;
    this.sfxBus?.disconnect();
    this.voiceBus?.disconnect();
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
