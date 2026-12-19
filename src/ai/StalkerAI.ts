import * as THREE from 'three/webgpu';
import type { AudioEngine, SpatialSource } from '../audio/AudioEngine';
import type { ProceduralFoley } from '../audio/ProceduralFoley';
import { gameEvents, type NoiseEvent, type NoiseEventType } from '../core/EventBus';
import type { AcousticEmitter } from '../level/FloorFourCorridor';
import type { WorldCollision } from '../level/WorldCollision';
import type { Captions } from '../ui/Captions';
import type { DirectorHint } from './MacroDirector';
import type { GridPoint, NavGrid } from './NavGrid';
import { StalkerVisual } from './StalkerVisual';

export type StalkerState =
  | 'BACKSTAGE'
  | 'PATROL'
  | 'INVESTIGATE_SOUND'
  | 'MIMIC_LURE'
  | 'HUNT'
  | 'RETREAT';

export interface StalkerUpdateInput {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerCrouching: boolean;
  flashlightOn: boolean;
  hint: DirectorHint;
  collision: WorldCollision;
}

export interface ExtendedAcousticEmitter extends AcousticEmitter {
  readonly kind?: 'standard' | 'stalker' | 'mimic';
}

interface PendingMimic {
  type: NoiseEventType;
  triggerAt: number;
}

const VISION_COS_HALF = Math.cos((35 * Math.PI) / 180); // 70-degree forward cone
const CATCH_DISTANCE = 1.1;
const STALKER_RADIUS = 0.28;

const MIMIC_ANCHORS: readonly GridPoint[] = [
  { x: -1.2, z: -6.5 },  // Door 4A
  { x: 1.05, z: -8.5 },  // Door 4B
  { x: 5.2, z: -13.7 },  // Door 4C
  { x: -1.2, z: -11.5 }, // Alcove 1
  { x: 7.4, z: -15.9 },  // Alcove 2
  { x: -3.2, z: -6.5 },  // Apt 4A
];

/**
 * Sensor-constrained Micro AI for the Floor 4 Stalker.
 * Reacts strictly to physical Hearing (NoiseEvents with wall attenuation) and
 * Vision (70-deg cone, flashlight/crouch/alcove range, grid LOS), plus 4-second
 * acoustic mimicry.
 */
export class StalkerAI {
  public readonly visual = new StalkerVisual();
  public readonly position = new THREE.Vector3(10.8, 0, -14.8);
  public readonly stalkerEmitter: ExtendedAcousticEmitter;
  public readonly mimicEmitter: ExtendedAcousticEmitter;

  private readonly navGrid: NavGrid;
  private readonly audio: AudioEngine;
  private readonly foley: ProceduralFoley;
  private readonly captions: Captions;
  private readonly onCatch: () => void;

  private state: StalkerState = 'PATROL';
  private yaw = Math.PI / 2;
  private active = false;
  private seesPlayer = false;
  private huntMemorySec = 0;
  private investigateTimerSec = 0;
  private pathRecalcSec = 0;
  private stepAccum = 0;
  private breathTimerSec = 2.0;

  private path: GridPoint[] = [];
  private pathIndex = 0;
  private targetGoal: GridPoint = { x: 4.5, z: -14.8 };
  private lastKnownPlayerPos: GridPoint = { x: 0, z: -4.0 };

  private spatialSource: SpatialSource | null = null;
  private mimicSource: SpatialSource | null = null;
  private unsubscribeNoise: (() => void) | null = null;

  private pendingMimic: PendingMimic | null = null;
  private nextMimicQueueAt = 0;
  private mimicActiveUntilMs = 0;
  private readonly mimicPos = new THREE.Vector3(1.05, 1.4, -8.5);
  private readonly stalkerAudioPos = new THREE.Vector3(10.8, 1.45, -14.8);
  private readonly tmpResolved = { x: 0, z: 0 };

  constructor(
    navGrid: NavGrid,
    audio: AudioEngine,
    foley: ProceduralFoley,
    captions: Captions,
    onCatch: () => void,
  ) {
    this.navGrid = navGrid;
    this.audio = audio;
    this.foley = foley;
    this.captions = captions;
    this.onCatch = onCatch;

    this.visual.group.visible = false;

    this.stalkerEmitter = {
      id: 'stalker_wet_breath',
      label: 'WET BREATH',
      position: this.stalkerAudioPos,
      intensity: 0.72,
      kind: 'stalker',
      active: () => this.active && this.state !== 'BACKSTAGE',
    };

    this.mimicEmitter = {
      id: 'mimic_echo',
      label: 'MIMIC ECHO',
      position: this.mimicPos,
      intensity: 0.85,
      kind: 'mimic',
      active: () => this.active && performance.now() < this.mimicActiveUntilMs,
    };
  }

  public spawnOnFloor4(): void {
    this.active = true;
    this.state = 'PATROL';
    this.position.set(10.8, 0, -14.8);
    this.stalkerAudioPos.set(10.8, 1.45, -14.8);
    this.yaw = Math.PI / 2;
    this.seesPlayer = false;
    this.huntMemorySec = 0;
    this.investigateTimerSec = 0;
    this.pathRecalcSec = 0;
    this.pendingMimic = null;
    this.nextMimicQueueAt = 0;
    this.mimicActiveUntilMs = 0;
    this.targetGoal = { x: 10.8, z: -14.8 };
    this.path = this.navGrid.findPath({ x: this.position.x, z: this.position.z }, this.targetGoal);
    this.pathIndex = 0;

    this.visual.group.position.copy(this.position);
    this.visual.group.rotation.y = this.yaw;
    this.visual.group.visible = true;

    if (!this.unsubscribeNoise) {
      this.unsubscribeNoise = gameEvents.onNoise(this.handleNoiseEvent);
    }
  }

  public deactivate(): void {
    this.active = false;
    this.visual.group.visible = false;
    this.pendingMimic = null;
    this.mimicActiveUntilMs = 0;
    if (this.unsubscribeNoise) {
      this.unsubscribeNoise();
      this.unsubscribeNoise = null;
    }
  }

  /**
   * 04:30 Climax: places the Stalker motionless behind Unit 4B's jammed interior fire door.
   */
  public setStationaryAt4B(x: number, z: number, yaw: number): void {
    this.deactivate();
    this.state = 'BACKSTAGE';
    this.seesPlayer = false;
    this.position.set(x, 0, z);
    this.stalkerAudioPos.set(x, 1.45, z);
    this.yaw = yaw;
    this.visual.group.position.copy(this.position);
    this.visual.group.rotation.y = this.yaw;
    this.visual.group.visible = true;
    this.visual.update(0.016, 0, 0, false);
  }

  public getState(): StalkerState {
    return this.state;
  }

  public isSeesPlayer(): boolean {
    return this.seesPlayer;
  }

  public isActive(): boolean {
    return this.active;
  }

  private ensureAudioSources(): void {
    if (!this.audio.isReady()) return;
    if (!this.spatialSource) {
      this.spatialSource = this.audio.createSpatialSource(
        this.position.x,
        1.45,
        this.position.z,
        { occlusionCutoffHz: 1800, reverbMix: 0.45, rolloffFactor: 1.15 },
      );
    }
    if (!this.mimicSource) {
      this.mimicSource = this.audio.createSpatialSource(
        this.mimicPos.x,
        1.4,
        this.mimicPos.z,
        { occlusionCutoffHz: 2400, reverbMix: 0.62, rolloffFactor: 1.05 },
      );
    }
  }

  private readonly handleNoiseEvent = (ev: NoiseEvent): void => {
    if (!this.active) return;

    const nx = ev.position[0];
    const nz = ev.position[2];
    const dist = Math.hypot(nx - this.position.x, nz - this.position.z);

    // Physical wall/door attenuation for hearing
    const clearPath = this.navGrid.hasLineOfSight(
      { x: this.position.x, z: this.position.z },
      { x: nx, z: nz },
    );
    const effectiveRadius = clearPath ? ev.radius : ev.radius * 0.58;

    if (dist <= effectiveRadius && this.state !== 'RETREAT') {
      if (!(this.state === 'HUNT' && this.seesPlayer)) {
        this.state = 'INVESTIGATE_SOUND';
        this.targetGoal = this.navGrid.findNearestWalkable(nx, nz);
        this.investigateTimerSec = 7.0;
        this.pathRecalcSec = 0;
      }
    }

    // Buffer player NoiseEvent for 4-second acoustic mimicry (skip decoy chimes)
    const now = performance.now();
    if (ev.type !== 'decoy' && !this.pendingMimic && now >= this.nextMimicQueueAt && this.state !== 'RETREAT') {
      this.pendingMimic = {
        type: ev.type,
        triggerAt: now + 4000,
      };
      this.nextMimicQueueAt = now + 7500;
    }
  };

  private triggerMimicryEcho(playerPos: THREE.Vector3, type: NoiseEventType): void {
    this.ensureAudioSources();

    // Pick an adjacent doorway/room anchor 3m..15m away from the player
    let bestAnchor = MIMIC_ANCHORS[0];
    let bestScore = Infinity;
    for (const anchor of MIMIC_ANCHORS) {
      const d = Math.hypot(anchor.x - playerPos.x, anchor.z - playerPos.z);
      if (d >= 3.0 && d <= 15.0) {
        const score = Math.abs(d - 6.5);
        if (score < bestScore) {
          bestScore = score;
          bestAnchor = anchor;
        }
      }
    }

    this.mimicPos.set(bestAnchor.x, 1.4, bestAnchor.z);
    this.mimicActiveUntilMs = performance.now() + 2800;

    if (this.mimicSource) {
      this.mimicSource.setPosition(bestAnchor.x, 1.4, bestAnchor.z);
      const los = this.navGrid.hasLineOfSight(
        { x: playerPos.x, z: playerPos.z },
        bestAnchor,
      );
      this.mimicSource.setOcclusionCutoff(los ? 16000 : 950, 0.02);
      this.foley.playMimicryEcho(this.mimicSource.input, type);
    }

    this.captions.showCaption('[CORRIDOR — MIMICRY ECHO]', 3.0);
  }

  private evaluateVision(input: StalkerUpdateInput): boolean {
    const dx = input.playerPos.x - this.position.x;
    const dz = input.playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    const inAlcove =
      input.playerCrouching &&
      this.navGrid.isInDarkAlcove(input.playerPos.x, input.playerPos.z);

    const maxRange = input.flashlightOn ? 14.0 : inAlcove ? 2.0 : 5.0;
    if (dist > maxRange) return false;

    if (dist > 0.05) {
      // Stalker forward vector in Three.js (rotation.y = yaw, local +Z forward when yaw=0 -> sin(yaw), cos(yaw))
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
      if (dot < VISION_COS_HALF) return false;
    }

    return this.navGrid.hasLineOfSight(
      { x: this.position.x, z: this.position.z },
      { x: input.playerPos.x, z: input.playerPos.z },
    );
  }

  public update(input: StalkerUpdateInput): void {
    if (!this.active) return;

    const { dt, elapsed, hint } = input;
    this.ensureAudioSources();

    const now = performance.now();
    if (this.pendingMimic && now >= this.pendingMimic.triggerAt) {
      const mimicType = this.pendingMimic.type;
      this.pendingMimic = null;
      this.triggerMimicryEcho(input.playerPos, mimicType);
    }

    // 1. Vision sensor check
    this.seesPlayer = this.state !== 'RETREAT' && this.evaluateVision(input);
    const distToPlayer = Math.hypot(
      input.playerPos.x - this.position.x,
      input.playerPos.z - this.position.z,
    );

    if (this.seesPlayer) {
      this.state = 'HUNT';
      this.lastKnownPlayerPos = { x: input.playerPos.x, z: input.playerPos.z };
      this.targetGoal = this.navGrid.findNearestWalkable(
        input.playerPos.x,
        input.playerPos.z,
      );
      this.huntMemorySec = 5.5;
    } else if (this.state === 'HUNT') {
      this.huntMemorySec -= dt;
      if (this.huntMemorySec <= 0) {
        this.state = 'INVESTIGATE_SOUND';
        this.targetGoal = this.navGrid.findNearestWalkable(
          this.lastKnownPlayerPos.x,
          this.lastKnownPlayerPos.z,
        );
        this.investigateTimerSec = 5.0;
      }
    }

    // Catch check in HUNT state
    if (this.state === 'HUNT' && distToPlayer < CATCH_DISTANCE) {
      this.onCatch();
      return;
    }

    // 2. MacroDirector high-level hints (when not actively hunting)
    if (hint.directive === 'BACKSTAGE_RETREAT') {
      if (this.state !== 'RETREAT' && this.state !== 'BACKSTAGE') {
        this.state = 'RETREAT';
        this.targetGoal = this.navGrid.findNearestWalkable(
          hint.targetCenter.x,
          hint.targetCenter.z,
        );
        this.pathRecalcSec = 0;
      }
    } else if (this.state === 'BACKSTAGE' || this.state === 'RETREAT') {
      this.state = 'PATROL';
      this.targetGoal = this.navGrid.findNearestWalkable(
        hint.targetCenter.x,
        hint.targetCenter.z,
      );
      this.pathRecalcSec = 0;
    } else if (this.state === 'PATROL' || this.state === 'MIMIC_LURE') {
      this.state = hint.directive === 'MIMIC_LURE' ? 'MIMIC_LURE' : 'PATROL';
      const distGoal = Math.hypot(
        this.targetGoal.x - this.position.x,
        this.targetGoal.z - this.position.z,
      );
      if (distGoal < 0.75) {
        this.targetGoal = this.navGrid.findNearestWalkable(
          hint.targetCenter.x,
          hint.targetCenter.z,
        );
        this.pathRecalcSec = 0;
      }
    } else if (this.state === 'INVESTIGATE_SOUND') {
      this.investigateTimerSec -= dt;
      const distGoal = Math.hypot(
        this.targetGoal.x - this.position.x,
        this.targetGoal.z - this.position.z,
      );
      if (this.investigateTimerSec <= 0 || distGoal < 0.65) {
        this.state = 'PATROL';
        this.targetGoal = this.navGrid.findNearestWalkable(
          hint.targetCenter.x,
          hint.targetCenter.z,
        );
        this.pathRecalcSec = 0;
      }
    }

    // 3. Pathfinding & movement
    this.pathRecalcSec -= dt;
    if (this.pathRecalcSec <= 0 || this.pathIndex >= this.path.length) {
      this.pathRecalcSec = this.state === 'HUNT' ? 0.35 : 0.9;
      this.path = this.navGrid.findPath(
        { x: this.position.x, z: this.position.z },
        this.targetGoal,
      );
      this.pathIndex = 0;
    }

    const moveSpeed =
      this.state === 'HUNT'
        ? 2.55
        : this.state === 'RETREAT'
          ? 2.45
          : this.state === 'INVESTIGATE_SOUND'
            ? 1.65
            : this.state === 'BACKSTAGE'
              ? 0
              : 1.35;

    let actualSpeed = 0;
    if (moveSpeed > 0 && this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex];
      const dx = wp.x - this.position.x;
      const dz = wp.z - this.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.28) {
        this.pathIndex += 1;
        if (this.state === 'RETREAT' && this.pathIndex >= this.path.length) {
          this.state = 'BACKSTAGE';
        }
      } else {
        const step = Math.min(dist, moveSpeed * dt);
        const nx = this.position.x + (dx / dist) * step;
        const nz = this.position.z + (dz / dist) * step;
        input.collision.resolve(nx, nz, STALKER_RADIUS, this.tmpResolved);
        this.position.x = this.tmpResolved.x;
        this.position.z = this.tmpResolved.z;
        actualSpeed = moveSpeed;

        // Smooth facing toward travel direction
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 6.5);
      }
    }

    this.visual.group.position.copy(this.position);
    this.visual.group.rotation.y = this.yaw;
    this.visual.update(dt, actualSpeed, elapsed, this.state === 'HUNT');

    this.stalkerAudioPos.set(this.position.x, 1.45, this.position.z);

    // 4. Spatial HRTF wet breathing + dragging footsteps
    if (this.spatialSource) {
      this.spatialSource.setPosition(this.position.x, 1.45, this.position.z);
      const los = this.navGrid.hasLineOfSight(
        { x: input.playerPos.x, z: input.playerPos.z },
        { x: this.position.x, z: this.position.z },
      );
      this.spatialSource.setOcclusionCutoff(los ? 16000 : 680, 0.06);

      if (actualSpeed > 0.1) {
        this.stepAccum += actualSpeed * dt;
        if (this.stepAccum >= 1.15) {
          this.stepAccum = 0;
          this.foley.playStalkerStep(this.spatialSource.input);
        }
      }

      this.breathTimerSec -= dt;
      if (this.breathTimerSec <= 0 && this.state !== 'BACKSTAGE') {
        this.breathTimerSec = this.state === 'HUNT' ? 2.6 : 4.8;
        this.foley.playWetBreath(this.spatialSource.input, 2.2);
      }
    }
  }

  public dispose(): void {
    this.deactivate();
    this.spatialSource?.dispose();
    this.mimicSource?.dispose();
    this.visual.dispose();
  }
}
