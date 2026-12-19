import * as THREE from 'three/webgpu';
import type { ProceduralFoley } from '../audio/ProceduralFoley';
import { gameEvents } from '../core/EventBus';
import type { LoadedAssets } from '../render/AssetLoader';

const BATTERY_DRAIN_SEC = 45.0; // full -> empty in ~45s
const CRANK_CHARGE_PER_SEC = 38.0; // ~2.6s hold to full charge

export class Flashlight {
  public readonly rig = new THREE.Group();
  private readonly spotLight: THREE.SpotLight;
  private readonly targetObj: THREE.Object3D;
  private readonly coneMesh: THREE.Mesh;
  private readonly coneMat: THREE.MeshBasicMaterial;

  private enabled = false;
  private battery = 100; // 0..100
  private lastCrankNoiseAt = 0;
  private swayYaw = 0;
  private swayPitch = 0;
  private lastCamYaw = 0;
  private lastCamPitch = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(camera: THREE.Camera, assets?: LoadedAssets) {
    this.rig.name = 'hand_crank_flashlight';
    this.rig.position.set(0.24, -0.18, -0.25);

    const heroFlashlight = assets?.models.dynamo_flashlight;
    if (heroFlashlight) {
      const flashClone = heroFlashlight.clone();
      flashClone.scale.setScalar(1.0);
      this.rig.add(flashClone);
    } else {
      // Compact brass/steel cylinder body
      const bodyGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.22, 12);
      bodyGeo.rotateX(Math.PI / 2);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x26292e,
        roughness: 0.45,
        metalness: 0.72,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      this.rig.add(body);
      this.disposables.push(bodyGeo, bodyMat);
    }

    // Tight SpotLight cone (no shadow map to stay well within WebGPU 1-shadow budget)
    this.spotLight = new THREE.SpotLight(0xffe7c2, 0, 18, Math.PI * 0.16, 0.55, 1.35);
    this.spotLight.castShadow = false;
    this.spotLight.position.set(0, 0, -0.1);

    this.targetObj = new THREE.Object3D();
    this.targetObj.position.set(0, 0, -6.0);
    this.rig.add(this.spotLight, this.targetObj);
    this.spotLight.target = this.targetObj;

    // Subtle additive volumetric dust-cone mesh (fog: false prevents WebGPU dark octagon artifact)
    const coneGeo = new THREE.ConeGeometry(0.72, 3.4, 32, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, -1.8);
    this.coneMat = new THREE.MeshBasicMaterial({
      color: 0xffdfb0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
      side: THREE.FrontSide,
    });
    this.coneMesh = new THREE.Mesh(coneGeo, this.coneMat);
    this.rig.add(this.coneMesh);
    this.disposables.push(coneGeo, this.coneMat);

    camera.add(this.rig);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getBattery(): number {
    return this.battery;
  }

  public setEnabled(next: boolean, foley?: ProceduralFoley): void {
    if (this.enabled === next) return;
    this.enabled = next;
    foley?.playFlashlightClick();
  }

  public toggle(foley?: ProceduralFoley): void {
    this.setEnabled(!this.enabled, foley);
  }

  public update(
    dt: number,
    cranking: boolean,
    scopeSuppressed: boolean,
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    foley: ProceduralFoley,
  ): void {
    // Hand-crank recharge ([R])
    if (cranking) {
      this.battery = Math.min(100, this.battery + CRANK_CHARGE_PER_SEC * dt);
      foley.playDynamoCrank();
      const now = performance.now();
      if (now - this.lastCrankNoiseAt >= 320) {
        this.lastCrankNoiseAt = now;
        gameEvents.emitNoise(
          [playerPos.x, playerPos.y, playerPos.z],
          18,
          'crank',
          now,
        );
      }
    }

    // Drain when active and not suppressed by parabolic scope
    const lit = this.enabled && !scopeSuppressed && this.battery > 0.2;
    if (lit) {
      this.battery = Math.max(0, this.battery - (100 / BATTERY_DRAIN_SEC) * dt);
      if (this.battery <= 0.1) {
        this.enabled = false;
      }
    }

    // Smooth intensity curve as battery depletes
    const chargeNorm = this.battery / 100;
    const dimCurve = Math.pow(chargeNorm, 0.72);
    const targetIntensity = lit ? 11.5 * dimCurve : 0;
    this.spotLight.intensity += (targetIntensity - this.spotLight.intensity) * Math.min(1, dt * 16);

    const targetOpacity = lit ? 0.028 * dimCurve : 0;
    this.coneMat.opacity += (targetOpacity - this.coneMat.opacity) * Math.min(1, dt * 16);
    this.coneMesh.visible = this.coneMat.opacity > 0.002;

    // Subtle lag/sway following camera rotation
    const dYaw = camera.rotation.y - this.lastCamYaw;
    const dPitch = camera.rotation.x - this.lastCamPitch;
    this.lastCamYaw = camera.rotation.y;
    this.lastCamPitch = camera.rotation.x;

    this.swayYaw += (-dYaw * 0.45 - this.swayYaw) * Math.min(1, dt * 9);
    this.swayPitch += (-dPitch * 0.35 - this.swayPitch) * Math.min(1, dt * 9);
    const clampedYaw = Math.max(-0.14, Math.min(0.14, this.swayYaw));
    const clampedPitch = Math.max(-0.1, Math.min(0.1, this.swayPitch));
    const crankJiggle = cranking ? Math.sin(performance.now() * 0.03) * 0.025 : 0;

    this.rig.rotation.set(clampedPitch + crankJiggle, clampedYaw, 0);
  }

  public dispose(): void {
    this.rig.parent?.remove(this.rig);
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
