import * as THREE from 'three/webgpu';
import type { ProceduralFoley } from '../audio/ProceduralFoley';
import { gameEvents } from '../core/EventBus';
import type { WorldCollision } from '../level/WorldCollision';
import { DEFAULT_KEYBINDS, type Keybinds } from '../persistence/SettingsStore';

export const STAND_EYE_HEIGHT = 1.62;
export const CROUCH_EYE_HEIGHT = 1.04;
export const PLAYER_RADIUS = 0.32;

const WALK_SPEED = 2.25;
const CROUCH_SPEED = 1.25;
const SPRINT_SPEED = 4.0;
const MAX_BREATH_HOLD_SEC = 7.0;

export class PlayerController {
  public readonly position = new THREE.Vector3(-0.35, STAND_EYE_HEIGHT, 0.85);
  public yaw = -0.22;
  public pitch = -0.06;

  private currentEyeHeight = STAND_EYE_HEIGHT;
  private bobPhase = 0;
  private strideAccum = 0;
  private breathHoldSec = 0;
  private breathExhausted = false;
  private isCrouching = false;
  private isSprinting = false;
  private isHoldingBreath = false;
  private movingLastTick = false;

  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly moveVec = new THREE.Vector3();
  private readonly tmpResolved = { x: 0, z: 0 };

  public setPose(x: number, z: number, yaw: number, pitch = 0): void {
    this.position.set(x, this.currentEyeHeight, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.bobPhase = 0;
    this.strideAccum = 0;
  }

  public getCrouching(): boolean {
    return this.isCrouching;
  }

  public getSprinting(): boolean {
    return this.isSprinting;
  }

  public getBreathRemaining(): number {
    return Math.max(0, MAX_BREATH_HOLD_SEC - this.breathHoldSec);
  }

  public getBreathHolding(): boolean {
    return this.isHoldingBreath;
  }

  public isMoving(): boolean {
    return this.movingLastTick;
  }

  public applyCameraTransform(camera: THREE.Camera, bobOffset = 0): void {
    camera.position.set(this.position.x, this.currentEyeHeight + bobOffset, this.position.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  public update(
    dt: number,
    keys: ReadonlySet<string>,
    collision: WorldCollision,
    camera: THREE.Camera,
    foley: ProceduralFoley,
    options: {
      headBob: boolean;
      speedScale: number;
      keybinds?: Keybinds;
      analogMoveX?: number;
      analogMoveY?: number;
      analogCrouch?: boolean;
    },
  ): void {
    const binds = options.keybinds ?? DEFAULT_KEYBINDS;

    // Posture toggles (held)
    this.isCrouching =
      keys.has(binds.crouch) ||
      keys.has('ControlLeft') ||
      keys.has('ControlRight') ||
      Boolean(options.analogCrouch);

    const wantsSprint =
      (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !this.isCrouching;

    // Breath-hold logic ([Space])
    const wantsHoldBreath = keys.has('Space');
    if (wantsHoldBreath && !this.breathExhausted) {
      this.isHoldingBreath = true;
      this.breathHoldSec += dt;
      if (this.breathHoldSec >= MAX_BREATH_HOLD_SEC) {
        this.breathHoldSec = MAX_BREATH_HOLD_SEC;
        this.breathExhausted = true;
        this.isHoldingBreath = false;
        foley.playBreathGasp();
        gameEvents.emitNoise(
          [this.position.x, this.currentEyeHeight, this.position.z],
          10,
          'gasp',
        );
      }
    } else {
      this.isHoldingBreath = false;
      this.breathHoldSec = Math.max(0, this.breathHoldSec - dt * 1.4);
      if (this.breathHoldSec <= 0.8) {
        this.breathExhausted = false;
      }
    }

    // Smooth camera eye-height lerp
    const targetEye = this.isCrouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    const eyeLerp = Math.min(1, dt * 10);
    this.currentEyeHeight += (targetEye - this.currentEyeHeight) * eyeLerp;
    this.position.y = this.currentEyeHeight;

    // Movement input (keyboard + optional analog stick / touch pad)
    let inputForward = options.analogMoveY ?? 0;
    let inputRight = options.analogMoveX ?? 0;
    if (keys.has(binds.forward) || keys.has('ArrowUp')) inputForward += 1;
    if (keys.has(binds.backward) || keys.has('ArrowDown')) inputForward -= 1;
    if (keys.has(binds.right) || keys.has('ArrowRight')) inputRight += 1;
    if (keys.has(binds.left) || keys.has('ArrowLeft')) inputRight -= 1;

    inputForward = Math.max(-1, Math.min(1, inputForward));
    inputRight = Math.max(-1, Math.min(1, inputRight));

    const inputMag = Math.hypot(inputForward, inputRight);
    const moving = inputMag > 0.05;
    this.movingLastTick = moving;
    this.isSprinting = moving && wantsSprint && options.speedScale >= 0.99;

    const baseSpeed = this.isCrouching
      ? CROUCH_SPEED
      : this.isSprinting
        ? SPRINT_SPEED
        : WALK_SPEED;
    const analogScale = Math.min(1, inputMag);
    const effectiveSpeed = baseSpeed * options.speedScale * analogScale;

    let bobOffset = 0;

    if (moving) {
      this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.moveVec
        .set(0, 0, 0)
        .addScaledVector(this.forwardVec, inputForward)
        .addScaledVector(this.rightVec, inputRight)
        .normalize()
        .multiplyScalar(effectiveSpeed * dt);

      const nextX = this.position.x + this.moveVec.x;
      const nextZ = this.position.z + this.moveVec.z;
      collision.resolve(nextX, nextZ, PLAYER_RADIUS, this.tmpResolved);

      const movedDist = Math.hypot(
        this.tmpResolved.x - this.position.x,
        this.tmpResolved.z - this.position.z,
      );
      this.position.x = this.tmpResolved.x;
      this.position.z = this.tmpResolved.z;

      if (options.headBob && movedDist > 0.0001) {
        const bobFreq = this.isSprinting ? 13.5 : this.isCrouching ? 6.5 : 9.2;
        const bobAmp = this.isSprinting ? 0.048 : this.isCrouching ? 0.018 : 0.03;
        this.bobPhase += dt * bobFreq;
        bobOffset = Math.sin(this.bobPhase) * bobAmp;
      }

      // Stride-synced footsteps + NoiseEvent emission
      const strideLength = this.isSprinting ? 1.05 : this.isCrouching ? 0.95 : 1.15;
      this.strideAccum += movedDist;
      if (this.strideAccum >= strideLength) {
        this.strideAccum -= strideLength;
        const mode = this.isSprinting ? 'sprint' : this.isCrouching ? 'crouch' : 'walk';
        foley.playFootstep(mode);
        const radius = this.isSprinting ? 14 : this.isCrouching ? 3.5 : 7;
        gameEvents.emitNoise(
          [this.position.x, this.position.y, this.position.z],
          radius,
          this.isSprinting ? 'sprint' : 'footstep',
        );
      }
    } else {
      this.bobPhase = 0;
    }

    this.applyCameraTransform(camera, bobOffset);
  }
}
