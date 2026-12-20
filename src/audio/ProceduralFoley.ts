import type { NoiseEventType } from '../core/EventBus';
import type { AudioEngine } from './AudioEngine';
import type { SampleKey } from './SampleBank';

export type FootstepSurface = 'linoleum' | 'concrete' | 'tile';

export class ProceduralFoley {
  private readonly audio: AudioEngine;
  private noiseBuffer: AudioBuffer | null = null;
  private motorOscA: OscillatorNode | null = null;
  private motorOscB: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private relayOscA: OscillatorNode | null = null;
  private relayOscB: OscillatorNode | null = null;
  private relayGain: GainNode | null = null;
  private lastCrankAt = 0;
  private footstepSurface: FootstepSurface = 'concrete';

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2468ace1;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private resolveTarget(
    target?: AudioNode | null,
    bus: 'sfx' | 'voice' | 'ambience' = 'sfx',
  ): AudioNode | null {
    if (target) return target;
    if (bus === 'voice') return this.audio.getVoiceBus();
    if (bus === 'ambience') return this.audio.getAmbienceBus();
    return this.audio.getSfxBus();
  }

  private playSampleSlice(
    key: SampleKey,
    dest: AudioNode,
    options?: {
      offset?: number;
      duration?: number;
      gain?: number;
      playbackRate?: number;
      fadeIn?: number;
      fadeOut?: number;
    },
  ): boolean {
    const ctx = this.audio.getContext();
    const buffer = this.audio.getSample(key);
    if (!ctx || !buffer) return false;

    const now = ctx.currentTime;
    const rate = options?.playbackRate ?? 1.0;
    const offset = Math.max(0, Math.min(Math.max(0, buffer.duration - 0.02), options?.offset ?? 0));
    const maxPlayable = Math.max(0.02, (buffer.duration - offset) / rate);
    const playDur = options?.duration ? Math.min(options.duration, maxPlayable) : maxPlayable;
    const peakGain = options?.gain ?? 0.5;
    const fadeIn = Math.min(options?.fadeIn ?? 0.008, playDur * 0.25);
    const fadeOut = Math.min(options?.fadeOut ?? 0.06, playDur * 0.45);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(rate, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + fadeIn);
    if (playDur > fadeIn + fadeOut) {
      gain.gain.setValueAtTime(peakGain, now + playDur - fadeOut);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, now + playDur);

    src.connect(gain);
    gain.connect(dest);
    src.start(now, offset);
    src.stop(now + playDur + 0.02);
    return true;
  }

  /** Mechanical tape-deck transport button clunk */
  public playTapeDeckClunk(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    if (
      this.playSampleSlice('tape_deck_play', dest, {
        duration: 0.9,
        gain: 0.45,
        fadeIn: 0.004,
        fadeOut: 0.12,
      })
    ) {
      return;
    }

    const now = ctx.currentTime;

    // Low-mid plastic/chassis thud
    const thudOsc = ctx.createOscillator();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(165, now);
    thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.065);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.32, now + 0.004);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    thudOsc.connect(thudGain);
    thudGain.connect(dest);
    thudOsc.start(now);
    thudOsc.stop(now + 0.09);

    // Metallic latch snap
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = this.getNoiseBuffer(ctx);
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.setValueAtTime(2400, now);
    snapFilter.Q.value = 2.2;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.linearRampToValueAtTime(0.22, now + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(dest);
    snapSrc.start(now);
    snapSrc.stop(now + 0.04);
  }

  /** Subtle reel motor whirr while tape deck is active */
  public startReelMotorWhirr(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    this.stopReelMotorWhirr();
    const now = ctx.currentTime;

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(0.028, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 94;

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 188.6;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(motorGain);
    motorGain.connect(dest);

    oscA.start(now);
    oscB.start(now);

    this.motorOscA = oscA;
    this.motorOscB = oscB;
    this.motorGain = motorGain;
  }

  public stopReelMotorWhirr(): void {
    const ctx = this.audio.getContext();
    if (!ctx || !this.motorGain || !this.motorOscA || !this.motorOscB) return;

    const now = ctx.currentTime;
    const gain = this.motorGain;
    const oscA = this.motorOscA;
    const oscB = this.motorOscB;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscA.stop(now + 0.14);
    oscB.stop(now + 0.14);

    this.motorOscA = null;
    this.motorOscB = null;
    this.motorGain = null;
  }

  /** Close-mic wet breathing (filtered noise envelopes) */
  public playWetBreath(target?: AudioNode | null, durationSec = 2.6): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target, 'voice');
    if (!ctx || !dest) return;

    const breathBuf = this.audio.getSample('stalker_breathing');
    if (breathBuf) {
      const maxOffset = Math.max(0, breathBuf.duration - durationSec);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      if (
        this.playSampleSlice('stalker_breathing', dest, {
          offset,
          duration: durationSec,
          gain: 0.42,
          fadeIn: 0.16,
          fadeOut: 0.25,
        })
      ) {
        return;
      }
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    // Dual-band throat/mouth formant shaping
    const throatFilter = ctx.createBiquadFilter();
    throatFilter.type = 'bandpass';
    throatFilter.frequency.setValueAtTime(520, now);
    throatFilter.frequency.linearRampToValueAtTime(760, now + durationSec * 0.45);
    throatFilter.frequency.linearRampToValueAtTime(410, now + durationSec);
    throatFilter.Q.value = 3.6;

    const wetAirFilter = ctx.createBiquadFilter();
    wetAirFilter.type = 'bandpass';
    wetAirFilter.frequency.setValueAtTime(2100, now);
    wetAirFilter.frequency.linearRampToValueAtTime(1450, now + durationSec);
    wetAirFilter.Q.value = 2.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    // Slow ragged inhale
    env.gain.linearRampToValueAtTime(0.14, now + durationSec * 0.36);
    env.gain.linearRampToValueAtTime(0.04, now + durationSec * 0.48);
    // Heavy damp exhale
    env.gain.linearRampToValueAtTime(0.24, now + durationSec * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(throatFilter);
    src.connect(wetAirFilter);
    throatFilter.connect(env);
    wetAirFilter.connect(env);
    env.connect(dest);

    src.start(now);
    src.stop(now + durationSec + 0.05);
  }

  /** Eerie whispered formant mimicry cue ("...building empty.") */
  public playWhisperMimicry(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target, 'voice');
    if (!ctx || !dest) return;

    if (
      this.playSampleSlice('tape_rewind_voice', dest, {
        duration: 1.85,
        gain: 0.34,
        playbackRate: 0.85,
        fadeIn: 0.08,
        fadeOut: 0.25,
      })
    ) {
      return;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    // Two parallel formant filters to evoke unvoiced whispered vowels/sibilants
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 7.5;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 9.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);

    // 4 syllable cadence: "buil - ding - emp - ty"
    const syllables: Array<{ start: number; dur: number; f1Hz: number; f2Hz: number; peak: number }> = [
      { start: 0.05, dur: 0.34, f1Hz: 460, f2Hz: 1750, peak: 0.16 },
      { start: 0.42, dur: 0.30, f1Hz: 390, f2Hz: 2100, peak: 0.13 },
      { start: 0.88, dur: 0.36, f1Hz: 580, f2Hz: 1920, peak: 0.18 },
      { start: 1.28, dur: 0.55, f1Hz: 360, f2Hz: 2450, peak: 0.14 },
    ];

    for (const syl of syllables) {
      const t0 = now + syl.start;
      const tMid = t0 + syl.dur * 0.35;
      const tEnd = t0 + syl.dur;

      f1.frequency.setValueAtTime(syl.f1Hz, t0);
      f2.frequency.setValueAtTime(syl.f2Hz, t0);

      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(syl.peak, tMid);
      env.gain.exponentialRampToValueAtTime(0.002, tEnd);
    }

    const totalEnd = now + 2.0;
    env.gain.setValueAtTime(0.0001, totalEnd);

    src.connect(f1);
    src.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(dest);

    src.start(now);
    src.stop(totalEnd + 0.05);
  }

  /** Slow metallic doorknob depression groan (~1.2s) */
  public playDoorknobGroan(target?: AudioNode | null, durationSec = 1.2): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    if (
      this.playSampleSlice('door_creak_handle', dest, {
        duration: durationSec,
        gain: 0.32,
        playbackRate: 0.88,
        fadeIn: 0.08,
        fadeOut: 0.22,
      })
    ) {
      return;
    }

    const now = ctx.currentTime;

    // Metallic friction resonance
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(142, now);
    osc.frequency.linearRampToValueAtTime(118, now + durationSec * 0.6);
    osc.frequency.linearRampToValueAtTime(131, now + durationSec);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.linearRampToValueAtTime(510, now + durationSec);
    bp.Q.value = 6.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.18);
    env.gain.linearRampToValueAtTime(0.055, now + durationSec * 0.85);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(bp);
    bp.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + durationSec + 0.04);
  }

  /** Sharp metallic doorknob latch release click */
  public playDoorknobLatchClick(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2950, now);
    hp.Q.value = 4.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.05);

    // Subtle brass spring ring
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(840, now);
    ring.frequency.exponentialRampToValueAtTime(420, now + 0.055);
    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(0.08, now);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    ring.connect(ringGain);
    ringGain.connect(dest);
    ring.start(now);
    ring.stop(now + 0.07);
  }

  /** Heavy metal stairwell door hinge creak (~1.4s) */
  public playDoorCreak(target?: AudioNode | null, durationSec = 1.4): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    if (
      this.playSampleSlice('door_creak_handle', dest, {
        duration: durationSec,
        gain: 0.42,
        fadeIn: 0.04,
        fadeOut: 0.22,
      })
    ) {
      return;
    }

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(192, now + durationSec * 0.35);
    osc.frequency.linearRampToValueAtTime(144, now + durationSec * 0.72);
    osc.frequency.linearRampToValueAtTime(98, now + durationSec);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.linearRampToValueAtTime(860, now + durationSec * 0.4);
    bp.frequency.linearRampToValueAtTime(340, now + durationSec);
    bp.Q.value = 8.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.14);
    gain.gain.linearRampToValueAtTime(0.09, now + durationSec * 0.78);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + durationSec + 0.04);

    // Heavy bolt clunk at start
    const clunk = ctx.createOscillator();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(110, now);
    clunk.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    const clunkGain = ctx.createGain();
    clunkGain.gain.setValueAtTime(0.26, now);
    clunkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    clunk.connect(clunkGain);
    clunkGain.connect(dest);
    clunk.start(now);
    clunk.stop(now + 0.11);
  }

  public setFootstepSurface(surface: FootstepSurface): void {
    this.footstepSurface = surface;
  }

  /**
   * Plays a decoded narrative voice-over clip through `voiceBus` (or spatial `target`)
   * and triggers smooth ambience ducking. Returns playback duration in seconds (0 if unavailable).
   */
  public playVoiceClip(key: SampleKey, target?: AudioNode | null): number {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target, 'voice');
    const buffer = this.audio.getSample(key);
    if (!ctx || !dest || !buffer) return 0;

    const duration = buffer.duration;
    const played = this.playSampleSlice(key, dest, {
      duration,
      gain: 0.92,
      fadeIn: 0.015,
      fadeOut: 0.08,
    });
    if (!played) return 0;

    this.audio.duckAmbienceForVoice(duration);
    return duration;
  }

  /** Subtle mechanical UI click on `sfxBus` for menus and buttons */
  public playUiClick(): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(null, 'sfx');
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Subtle dry paper rustle on `sfxBus` for opening/closing diegetic documents */
  public playPaperRustle(): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(null, 'sfx');
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(2650, now + 0.14);
    bp.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now, Math.random() * 1.5);
    src.stop(now + 0.2);
  }

  /** Procedural concrete/linoleum/tile footstep synced to stride cadence */
  public playPlayerFootstep(
    mode: 'crouch' | 'walk' | 'sprint',
    target?: AudioNode | null,
    surface?: FootstepSurface,
  ): void {
    this.playFootstep(mode, target, surface);
  }

  /** Procedural concrete/linoleum/tile footstep synced to stride cadence */
  public playFootstep(
    mode: 'crouch' | 'walk' | 'sprint',
    target?: AudioNode | null,
    surface?: FootstepSurface,
  ): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const activeSurface = surface ?? this.footstepSurface;
    let outNode: AudioNode = dest;
    if (activeSurface === 'linoleum') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;
      lp.Q.value = 0.7;
      lp.connect(dest);
      outNode = lp;
    } else if (activeSurface === 'tile') {
      const hs = ctx.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.value = 2200;
      hs.gain.value = 4.5;
      hs.connect(dest);
      outNode = hs;
    }

    const footBuf = this.audio.getSample('footsteps_concrete');
    if (footBuf) {
      const sliceDur = 0.35;
      const maxOffset = Math.max(0, footBuf.duration - sliceDur);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      const playbackRate = 0.94 + Math.random() * 0.12; // ±6% jitter
      const gain = mode === 'sprint' ? 0.52 : mode === 'walk' ? 0.28 : 0.12;
      if (
        this.playSampleSlice('footsteps_concrete', outNode, {
          offset,
          duration: sliceDur,
          gain,
          playbackRate,
          fadeIn: 0.005,
          fadeOut: 0.07,
        })
      ) {
        return;
      }
    }

    const now = ctx.currentTime;
    const vol = mode === 'sprint' ? 0.24 : mode === 'walk' ? 0.12 : 0.045;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // Heel thud
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.065);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(vol, now + 0.004);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(thudGain);
    thudGain.connect(outNode);
    osc.start(now);
    osc.stop(now + 0.09);

    // Grit scuff
    const scuff = ctx.createBufferSource();
    scuff.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((mode === 'sprint' ? 1600 : 1150) * pitchJitter, now);
    bp.Q.value = 1.6;
    const scuffGain = ctx.createGain();
    scuffGain.gain.setValueAtTime(0.0001, now);
    scuffGain.gain.linearRampToValueAtTime(vol * 0.55, now + 0.008);
    scuffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    scuff.connect(bp);
    bp.connect(scuffGain);
    scuffGain.connect(outNode);
    scuff.start(now);
    scuff.stop(now + 0.085);
  }

  /** Mechanical flashlight toggle click */
  public playFlashlightClick(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.03);
  }

  /** Hand-crank dynamo whirr + gear ratchet (throttled for smooth hold) */
  public playDynamoCrank(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    if (now - this.lastCrankAt < 0.14) return;
    this.lastCrankAt = now;

    // Dynamo coil whirr sweep
    const whirr = ctx.createOscillator();
    whirr.type = 'sawtooth';
    whirr.frequency.setValueAtTime(210, now);
    whirr.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    whirr.frequency.exponentialRampToValueAtTime(260, now + 0.17);

    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(640, now);
    lp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    whirr.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    whirr.start(now);
    whirr.stop(now + 0.19);

    // Ratchet pawl click
    const click = ctx.createBufferSource();
    click.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2600;
    hp.Q.value = 4.0;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.16, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    click.connect(hp);
    hp.connect(clickGain);
    clickGain.connect(dest);
    click.start(now);
    click.stop(now + 0.025);
  }

  /** Continuous relay calibration electrical hum */
  public startRelayHum(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest || this.relayGain) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.12);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 60;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 180.5;

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(gain);
    gain.connect(dest);

    oscA.start(now);
    oscB.start(now);

    this.relayOscA = oscA;
    this.relayOscB = oscB;
    this.relayGain = gain;
  }

  public stopRelayHum(): void {
    const ctx = this.audio.getContext();
    if (!ctx || !this.relayGain || !this.relayOscA || !this.relayOscB) return;

    const now = ctx.currentTime;
    const gain = this.relayGain;
    const oscA = this.relayOscA;
    const oscB = this.relayOscB;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    oscA.stop(now + 0.12);
    oscB.stop(now + 0.12);

    this.relayOscA = null;
    this.relayOscB = null;
    this.relayGain = null;
  }

  /** Audible gasp when breath-hold runs out */
  public playBreathGasp(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target, 'voice');
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.frequency.linearRampToValueAtTime(1180, now + 0.16);
    bp.frequency.linearRampToValueAtTime(520, now + 0.42);
    bp.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.08);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.48);
  }

  /** Heavy dragging footstep for the Floor 4 Stalker */
  public playStalkerStep(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const footBuf = this.audio.getSample('footsteps_concrete');
    if (footBuf) {
      const sliceDur = 0.45;
      const maxOffset = Math.max(0, footBuf.duration - sliceDur);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      if (
        this.playSampleSlice('footsteps_concrete', dest, {
          offset,
          duration: sliceDur,
          gain: 0.55,
          playbackRate: 0.72 + Math.random() * 0.08,
          fadeIn: 0.008,
          fadeOut: 0.1,
        })
      ) {
        return;
      }
    }

    const now = ctx.currentTime;
    const thump = ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(92, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.26, now + 0.014);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    thump.connect(thumpGain);
    thumpGain.connect(dest);
    thump.start(now);
    thump.stop(now + 0.2);

    // Wet scrape tail
    const scrape = ctx.createBufferSource();
    scrape.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(840, now);
    bp.frequency.linearRampToValueAtTime(420, now + 0.16);
    bp.Q.value = 1.9;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    scrape.connect(bp);
    bp.connect(sGain);
    sGain.connect(dest);
    scrape.start(now);
    scrape.stop(now + 0.21);
  }

  /**
   * 4-second acoustic mimicry: distorted, pitch-shifted echo of a buffered
   * player NoiseEvent replayed from an adjacent doorway or room.
   */
  public playMimicryEcho(target: AudioNode | null, type: NoiseEventType): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target, 'voice');
    if (!ctx || !dest) return;

    const rewindBuf = this.audio.getSample('tape_rewind_voice');
    if (rewindBuf) {
      const sliceDur = 0.55;
      const maxOffset = Math.max(0, rewindBuf.duration - sliceDur);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      const rate =
        type === 'crank' ? 1.15 :
        type === 'gasp' ? 1.05 :
        type === 'sprint' ? 0.92 :
        type === 'door' ? 0.82 : 0.96;
      if (
        this.playSampleSlice('tape_rewind_voice', dest, {
          offset,
          duration: sliceDur,
          gain: 0.36,
          playbackRate: rate,
          fadeIn: 0.02,
          fadeOut: 0.14,
        })
      ) {
        return;
      }
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type === 'crank' || type === 'relay' ? 'sawtooth' : 'triangle';

    // Uncanny pitch-shifted hollow contour
    const baseFreq =
      type === 'crank' ? 310 :
      type === 'gasp' ? 480 :
      type === 'sprint' ? 190 :
      type === 'door' ? 145 : 220;

    osc.frequency.setValueAtTime(baseFreq * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.34);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(920, now);
    formant.frequency.linearRampToValueAtTime(540, now + 0.36);
    formant.Q.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.45);

    // Ghostly breath-filtered noise tail
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(1350, now);
    nFilter.Q.value = 3.2;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now + 0.04);
    nGain.gain.linearRampToValueAtTime(0.11, now + 0.12);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.55);
  }

  /** Deep 45 Hz sub-bass impact for Stalker catch (no cheap jump-scare scream) */
  public playSubBassImpact(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(54, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.65);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.55, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    sub.connect(subGain);
    subGain.connect(dest);
    sub.start(now);
    sub.stop(now + 0.82);
  }

  /** Rhythmic metallic ping for Magnetic Acoustic Decoy Chime */
  public playDecoyPing(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const freqs = [1480, 2210, 3120];
    const gains = [0.16, 0.1, 0.055];

    for (let i = 0; i < freqs.length; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gains[i], now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  }

  /** Weak muffled rhythmic tapping behind a jammed fire door or booth glass */
  public playDoorTap(target?: AudioNode | null, surface: 'metal' | 'glass' = 'metal'): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const key: SampleKey = surface === 'glass' ? 'door_knock_glass' : 'door_knock_metal';
    if (
      this.playSampleSlice(key, dest, {
        duration: 0.65,
        gain: 0.42,
        playbackRate: 0.96 + Math.random() * 0.08,
        fadeIn: 0.004,
        fadeOut: 0.12,
      })
    ) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.09);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Heavy rubber compliance stamp on clipboard */
  public playStampThud(target?: AudioNode | null): void {
    const ctx = this.audio.getContext();
    const dest = this.resolveTarget(target);
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.08);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public dispose(): void {
    this.stopReelMotorWhirr();
    this.stopRelayHum();
  }
}
