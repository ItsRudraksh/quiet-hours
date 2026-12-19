import * as THREE from 'three/webgpu';
import type { AcousticEmitter } from '../level/FloorFourCorridor';

export interface ScopeSpike {
  readonly id: string;
  readonly label: string;
  /** Bearing angle relative to camera forward in radians (0 = dead ahead, +right, -left) */
  readonly relAngle: number;
  readonly distance: number;
  /** 0..1 signal strength combining emitter intensity, distance falloff, and alignment */
  readonly strength: number;
}

export class ParabolicScope {
  private active = false;
  private readonly spikes: ScopeSpike[] = [];

  public isActive(): boolean {
    return this.active;
  }

  public setActive(next: boolean): void {
    this.active = next;
  }

  public getSpikes(): readonly ScopeSpike[] {
    return this.spikes;
  }

  public sample(
    playerPos: THREE.Vector3,
    cameraYaw: number,
    emitters: readonly AcousticEmitter[],
  ): readonly ScopeSpike[] {
    this.spikes.length = 0;
    if (!this.active) return this.spikes;

    // Camera horizontal forward vector (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    for (const emitter of emitters) {
      if (!emitter.active()) continue;
      const dx = emitter.position.x - playerPos.x;
      const dz = emitter.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 32) continue;

      const invDist = dist > 0.001 ? 1 / dist : 0;
      const nx = dx * invDist;
      const nz = dz * invDist;

      const fwdDot = nx * fwdX + nz * fwdZ;
      const rightDot = nx * rightX + nz * rightZ;
      const relAngle = Math.atan2(rightDot, fwdDot); // -PI..PI

      // Distance attenuation + parabolic directional gain bonus toward camera center
      const distFalloff = 1 / (1 + dist * 0.085);
      const directionalGain = 0.45 + 0.55 * Math.pow(Math.max(0, Math.cos(relAngle)), 2);
      const strength = Math.min(1, emitter.intensity * distFalloff * directionalGain);

      if (strength > 0.08) {
        this.spikes.push({
          id: emitter.id,
          label: emitter.label,
          relAngle,
          distance: dist,
          strength,
        });
      }
    }

    return this.spikes;
  }
}
