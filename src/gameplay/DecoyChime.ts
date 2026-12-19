import * as THREE from 'three/webgpu';
import type { AudioEngine, SpatialSource } from '../audio/AudioEngine';
import type { ProceduralFoley } from '../audio/ProceduralFoley';
import { gameEvents } from '../core/EventBus';
import type { AcousticEmitter } from '../level/FloorFourCorridor';
import type { WorldCollision } from '../level/WorldCollision';

const MAX_CHARGES = 3;
const CHIME_DURATION_SEC = 6.0;
const PING_INTERVAL_SEC = 0.85;
const DECOY_NOISE_RADIUS = 20;
const DECOY_RADIUS = 0.08;
const GRAVITY = 12.0;

interface ActiveChime {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  remainingSec: number;
  pingCooldownSec: number;
  landed: boolean;
  source: SpatialSource | null;
  emitter: AcousticEmitter;
}

/**
 * [Q] Tossable Magnetic Acoustic Decoy Chime.
 * 3 charges per shift. Launches a small glowing amber cylinder along camera
 * forward with simple bounce/stop collision; emits rhythmic metallic pings
 * for 6.0s (NoiseEvent radius 20m, type 'decoy') to pull the Stalker away.
 */
export class DecoyChimeManager {
  public readonly group = new THREE.Group();
  private readonly audio: AudioEngine;
  private readonly foley: ProceduralFoley;
  private readonly geo: THREE.CylinderGeometry;
  private readonly activeChimes: ActiveChime[] = [];
  private charges = MAX_CHARGES;

  constructor(audio: AudioEngine, foley: ProceduralFoley) {
    this.audio = audio;
    this.foley = foley;
    this.group.name = 'decoy_chimes';
    this.geo = new THREE.CylinderGeometry(0.042, 0.042, 0.13, 10);
  }

  public getCharges(): number {
    return this.charges;
  }

  public resetForShift(): void {
    this.charges = MAX_CHARGES;
    for (const c of this.activeChimes) {
      this.group.remove(c.mesh);
      c.mat.dispose();
      c.source?.dispose();
    }
    this.activeChimes.length = 0;
  }

  public getActiveEmitters(): AcousticEmitter[] {
    return this.activeChimes.map((c) => c.emitter);
  }

  public toss(camera: THREE.PerspectiveCamera, emittersOut?: AcousticEmitter[]): boolean {
    if (this.charges <= 0) return false;
    this.charges -= 1;

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const startPos = camera.position.clone().addScaledVector(forward, 0.45);
    startPos.y = Math.max(0.25, startPos.y - 0.12);

    const velocity = forward.multiplyScalar(6.4);
    velocity.y += 1.4;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: new THREE.Color(0xff9f33),
      emissiveIntensity: 2.0,
      roughness: 0.3,
      metalness: 0.65,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.copy(startPos);
    mesh.rotation.z = Math.PI / 2;
    this.group.add(mesh);

    const source = this.audio.isReady()
      ? this.audio.createSpatialSource(startPos.x, startPos.y, startPos.z, {
          occlusionCutoffHz: 12000,
          reverbMix: 0.48,
          rolloffFactor: 1.0,
        })
      : null;

    const chime: ActiveChime = {
      mesh,
      mat,
      position: startPos,
      velocity,
      remainingSec: CHIME_DURATION_SEC,
      pingCooldownSec: 0.12, // Immediate first ping right after toss
      landed: false,
      source,
      emitter: {
        id: `decoy_chime_${performance.now()}`,
        label: 'DECOY CHIME',
        position: startPos,
        intensity: 0.95,
        active: () => chime.remainingSec > 0,
      },
    };

    this.activeChimes.push(chime);
    if (emittersOut) {
      emittersOut.push(chime.emitter);
    }

    // Immediate toss NoiseEvent so AI & tests detect it immediately
    gameEvents.emitNoise(
      [startPos.x, startPos.y, startPos.z],
      DECOY_NOISE_RADIUS,
      'decoy',
    );
    this.foley.playDecoyPing(source?.input);
    return true;
  }

  public update(dt: number, collision: WorldCollision): void {
    for (let i = this.activeChimes.length - 1; i >= 0; i -= 1) {
      const c = this.activeChimes[i];
      c.remainingSec -= dt;

      if (c.remainingSec <= 0) {
        this.group.remove(c.mesh);
        c.mat.dispose();
        c.source?.dispose();
        this.activeChimes.splice(i, 1);
        continue;
      }

      // Simple ballistic + bounce/stop collision
      if (!c.landed) {
        c.velocity.y -= GRAVITY * dt;
        const nextX = c.position.x + c.velocity.x * dt;
        const nextZ = c.position.z + c.velocity.z * dt;
        const resolved = collision.resolve(nextX, nextZ, DECOY_RADIUS);

        // If collided with a wall, damp & bounce back slightly
        if (Math.abs(resolved.x - nextX) > 1e-4) c.velocity.x *= -0.35;
        if (Math.abs(resolved.z - nextZ) > 1e-4) c.velocity.z *= -0.35;

        c.position.x = resolved.x;
        c.position.z = resolved.z;
        c.position.y += c.velocity.y * dt;

        if (c.position.y <= 0.05) {
          c.position.y = 0.05;
          if (Math.abs(c.velocity.y) > 1.2) {
            c.velocity.y = -c.velocity.y * 0.35;
            c.velocity.x *= 0.55;
            c.velocity.z *= 0.55;
          } else {
            c.velocity.set(0, 0, 0);
            c.landed = true;
          }
        }
        c.mesh.position.copy(c.position);
        c.mesh.rotation.x += dt * 6;
      }

      if (c.source) {
        c.source.setPosition(c.position.x, c.position.y, c.position.z);
      }

      // Rhythmic metallic pings
      c.pingCooldownSec -= dt;
      if (c.pingCooldownSec <= 0) {
        c.pingCooldownSec = PING_INTERVAL_SEC;
        this.foley.playDecoyPing(c.source?.input);
        gameEvents.emitNoise(
          [c.position.x, c.position.y, c.position.z],
          DECOY_NOISE_RADIUS,
          'decoy',
        );
        c.mat.emissiveIntensity = 3.2;
      } else {
        c.mat.emissiveIntensity = Math.max(0.9, c.mat.emissiveIntensity - dt * 4.0);
      }
    }
  }

  public dispose(): void {
    this.resetForShift();
    this.geo.dispose();
  }
}
