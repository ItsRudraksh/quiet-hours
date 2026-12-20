import * as THREE from 'three/webgpu';
import type { AudioEngine, SpatialSource } from '../audio/AudioEngine';
import type { ProceduralFoley } from '../audio/ProceduralFoley';
import type { BasementBooth } from '../level/BasementBooth';
import type { Captions } from '../ui/Captions';

export type ColdOpenPhase =
  | 'idle'
  | 'awaiting_checkin'
  | 'recording'
  | 'wrong_silence'
  | 'spatial_violation'
  | 'doorknob_threat'
  | 'complete';

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export class ColdOpen {
  private readonly booth: BasementBooth;
  private readonly audio: AudioEngine;
  private readonly foley: ProceduralFoley;
  private readonly captions: Captions;

  private phase: ColdOpenPhase = 'idle';
  private beatElapsed = 0;
  private whisperTriggered = false;
  private latchClickTriggered = false;

  private deckSource: SpatialSource | null = null;
  private doorSource: SpatialSource | null = null;
  private readonly tmpPos = new THREE.Vector3();

  constructor(
    booth: BasementBooth,
    audio: AudioEngine,
    foley: ProceduralFoley,
    captions: Captions,
  ) {
    this.booth = booth;
    this.audio = audio;
    this.foley = foley;
    this.captions = captions;
  }

  public getPhase(): ColdOpenPhase {
    return this.phase;
  }

  public start(): void {
    if (this.phase !== 'idle') return;
    this.phase = 'awaiting_checkin';
    this.beatElapsed = 0;
    this.booth.setCrtState('baseline');
    this.booth.setTapeDeckActive(false);
    this.captions.setPrompt('[E] LOG SHIFT CHECK-IN ON TAPE DECK');
    this.audio.setDreadGainDb(-24, 0.2);
  }

  public handleKeyDown(code: string): void {
    if (code === 'KeyE' && this.phase === 'awaiting_checkin') {
      this.triggerCheckIn();
    }
  }

  private ensureSpatialSources(): void {
    if (!this.deckSource && this.audio.isReady()) {
      this.booth.getTapeDeckWorldPosition(this.tmpPos);
      this.deckSource = this.audio.createSpatialSource(
        this.tmpPos.x,
        this.tmpPos.y,
        this.tmpPos.z,
        { occlusionCutoffHz: 18000, reverbMix: 0.25 },
      );
    }

    if (!this.doorSource && this.audio.isReady()) {
      this.booth.getDoorWorldPosition(this.tmpPos);
      this.doorSource = this.audio.createSpatialSource(
        this.tmpPos.x,
        this.tmpPos.y,
        this.tmpPos.z,
        { occlusionCutoffHz: 2600, reverbMix: 0.42, rolloffFactor: 1.1 },
      );
    }
  }

  private triggerCheckIn(): void {
    this.ensureSpatialSources();
    this.phase = 'recording';
    this.beatElapsed = 0;
    this.whisperTriggered = false;
    this.latchClickTriggered = false;

    this.captions.setPrompt(null);
    this.booth.setTapeDeckActive(true);
    this.booth.setCrtState('recording');

    this.foley.playTapeDeckClunk(this.deckSource?.input);
    this.foley.startReelMotorWhirr(this.deckSource?.input);
    const voDur = this.foley.playVoiceClip('vo_checkin', this.deckSource?.input);
    this.captions.showCaption(
      '[TAPE DECK] "Operator 04. Floor four relays online. Building empty."',
      Math.max(5.0, voDur),
    );
  }

  public update(dt: number, paused: boolean): void {
    if (paused) return;

    this.captions.update(dt);

    if (
      this.phase === 'idle' ||
      this.phase === 'awaiting_checkin' ||
      this.phase === 'complete'
    ) {
      return;
    }

    this.ensureSpatialSources();
    this.beatElapsed += dt;

    // Beat 3 [+5.5s — WRONG SILENCE]
    if (this.phase === 'recording' && this.beatElapsed >= 5.5) {
      this.phase = 'wrong_silence';
      this.booth.setTapeDeckActive(false);
      this.foley.stopReelMotorWhirr();
      this.foley.playTapeDeckClunk(this.deckSource?.input);
      this.audio.setDreadGainDb(-42, 0.03);
      this.booth.setCrtState('mic_live');
      return;
    }

    // Beat 4 [+9.0s — SPATIAL VIOLATION]
    if (this.phase === 'wrong_silence' && this.beatElapsed >= 9.0) {
      this.phase = 'spatial_violation';
      this.foley.playWetBreath(this.doorSource?.input, 2.4);
      this.captions.showCaption('[BEHIND RIGHT — WET BREATHING]', 2.0);
      return;
    }

    // Mimicry whisper slightly after the inhale/exhale at +10.8s
    if (
      this.phase === 'spatial_violation' &&
      !this.whisperTriggered &&
      this.beatElapsed >= 10.8
    ) {
      this.whisperTriggered = true;
      this.foley.playWhisperMimicry(this.doorSource?.input);
      this.captions.showCaption('[BEHIND RIGHT — WHISPER: "...building empty."]', 3.5);
    }

    // Beat 5 [+14.5s — UNANSWERED THREAT]
    if (this.phase === 'spatial_violation' && this.beatElapsed >= 14.5) {
      this.phase = 'doorknob_threat';
      this.booth.setCrtState('alert');
      this.foley.playDoorknobGroan(this.doorSource?.input, 1.2);
      return;
    }

    if (this.phase === 'doorknob_threat') {
      const knobT = this.beatElapsed - 14.5;
      const maxAngle = Math.PI / 4; // 45 degrees

      if (knobT < 1.2) {
        // Depress 45 degrees over 1.2s
        this.booth.doorknobPivot.rotation.x = maxAngle * smoothstep(knobT / 1.2);
      } else if (knobT < 3.2) {
        // Pause 2.0s at 45 degrees
        this.booth.doorknobPivot.rotation.x = maxAngle;
      } else if (knobT < 3.55) {
        // Release silently with metallic latch click at start of release
        if (!this.latchClickTriggered) {
          this.latchClickTriggered = true;
          this.foley.playDoorknobLatchClick(this.doorSource?.input);
          this.captions.showCaption('[BEHIND RIGHT — LATCH CLICK]', 2.2);
        }
        const releaseAlpha = (knobT - 3.2) / 0.35;
        this.booth.doorknobPivot.rotation.x = maxAngle * (1 - smoothstep(releaseAlpha));
      } else {
        this.booth.doorknobPivot.rotation.x = 0;
        this.audio.setDreadGainDb(-32, 1.5);
        this.phase = 'complete';
      }
    }
  }

  public dispose(): void {
    this.deckSource?.dispose();
    this.doorSource?.dispose();
    this.deckSource = null;
    this.doorSource = null;
  }
}
