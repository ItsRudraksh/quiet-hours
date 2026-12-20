import * as THREE from 'three/webgpu';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { gameEvents, type RelayState } from '../core/EventBus';
import type { LoadedAssets } from '../render/AssetLoader';
import { createProceduralTextureSet, type ProceduralTextureSet } from '../render/ProceduralTextures';
import { WorldCollision } from './WorldCollision';

export type RelayId = 'RELAY 4A' | 'RELAY 4B' | 'RELAY 4C' | 'RELAY 4D' | 'RELAY 4B-CORE';

export interface AcousticRelay {
  readonly id: RelayId;
  readonly position: THREE.Vector3;
  readonly ledMat: THREE.MeshStandardMaterial;
  state: RelayState;
  calibrationProgress: number; // 0..1 over 3.5s
}

export type StoryObjectId =
  | 'eviction_notice'
  | 'tape_log_1'
  | 'tape_log_2'
  | 'compliance_binder';

export interface StoryObject {
  readonly id: StoryObjectId;
  readonly prompt: string;
  readonly position: THREE.Vector3;
}

export interface AcousticEmitter {
  readonly id: string;
  readonly label: string;
  readonly position: THREE.Vector3;
  readonly intensity: number; // 0..1
  readonly active: () => boolean;
}

/**
 * 4th-Floor Corridor of Block 14 (Mercer Annex).
 *
 * Layout (local/world coordinates, Y-up, floor at Y=0, ceiling at Y=2.7):
 * - Stairwell Landing: x in [-1.2, 1.2], z in [0, 3.0]   (spawn at 0, 1.62, 1.5 facing -Z)
 * - Leg A (N-S corridor, 16m): x in [-1.2, 1.2], z in [-16.0, 0.0]
 * - Leg B (E-W corridor, 12m): x in [1.2, 13.2], z in [-16.0, -13.6]
 *   Total run: ~28m, width: 2.4m, height: 2.7m
 * - Stenciled doors: 4A (enterable stripped apartment on West wall), 4B (taped demolition),
 *   4C (South wall of Leg B), 4D (end of Leg B)
 * - 2 dark recessed hiding alcoves with slatted closet doors
 * - 2 interactive Acoustic Relays (RELAY 4A, RELAY 4B)
 */
export class FloorFourCorridor {
  public readonly group = new THREE.Group();
  public readonly collision = new WorldCollision();
  public readonly spawnPosition = new THREE.Vector3(0, 1.62, 1.6);
  public readonly spawnYaw = 0; // looking along -Z down the corridor
  public readonly relays: AcousticRelay[] = [];
  public readonly emitters: AcousticEmitter[] = [];
  public readonly storyObjects: StoryObject[] = [];

  private readonly door4BSealGroup = new THREE.Group();
  private unit4BOpen = false;
  private readonly textures: ProceduralTextureSet;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly sodiumLights: Array<{
    light: THREE.PointLight;
    baseIntensity: number;
    tubeMat: THREE.MeshStandardMaterial;
    phase: number;
    rate: number; // <= 2 Hz WCAG 2.3.1 compliant
  }> = [];
  private readonly ambientLight: THREE.HemisphereLight;
  private emergencyMode = false;
  private readonly dustPosAttr: THREE.BufferAttribute;
  private readonly dustDrift: Float32Array;
  private readonly dustCount = 180;

  constructor(assets?: LoadedAssets) {
    this.group.name = 'floor_four_corridor';
    this.textures = createProceduralTextureSet();

    const dirtyConcrete = assets?.textures.dirty_concrete;
    const roughConcrete = assets?.textures.rough_concrete;
    const rustyMetal = assets?.textures.rusty_metal_02;

    const wallMat = new THREE.MeshStandardMaterial({
      color: dirtyConcrete ? 0x878d94 : 0x6b7075,
      map: dirtyConcrete?.map ?? this.textures.concrete.diffuse,
      normalMap: dirtyConcrete?.normalMap ?? null,
      roughnessMap: dirtyConcrete?.roughnessMap ?? null,
      bumpMap: dirtyConcrete ? null : this.textures.concrete.bump,
      bumpScale: 0.032,
      roughness: 0.92,
      metalness: 0.04,
    });
    const dadoMat = new THREE.MeshStandardMaterial({
      color: 0x7c8e82,
      map: this.textures.institutionalGreen.diffuse,
      bumpMap: this.textures.institutionalGreen.bump,
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.05,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: roughConcrete ? 0x6e7270 : 0x565856,
      map: roughConcrete?.map ?? this.textures.linoleum.diffuse,
      normalMap: roughConcrete?.normalMap ?? null,
      roughnessMap: roughConcrete?.roughnessMap ?? null,
      bumpMap: roughConcrete ? null : this.textures.linoleum.bump,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.08,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x2c2f33,
      roughness: 0.96,
      metalness: 0.02,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: rustyMetal ? 0x6d7278 : 0x43484f,
      map: rustyMetal?.map ?? this.textures.rustedMetal.diffuse,
      normalMap: rustyMetal?.normalMap ?? null,
      roughnessMap: rustyMetal?.roughnessMap ?? null,
      bumpMap: rustyMetal ? null : this.textures.rustedMetal.bump,
      bumpScale: 0.025,
      roughness: 0.56,
      metalness: 0.62,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x2f251e,
      roughness: 0.82,
      metalness: 0.06,
    });
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xd9a720,
      roughness: 0.65,
      metalness: 0.05,
    });
    const relayBodyMat = new THREE.MeshStandardMaterial({
      color: 0x283034,
      roughness: 0.48,
      metalness: 0.72,
    });

    this.disposables.push(
      wallMat,
      dadoMat,
      floorMat,
      ceilingMat,
      metalMat,
      darkWoodMat,
      tapeMat,
      relayBodyMat,
    );

    const wallGeos: THREE.BufferGeometry[] = [];
    const dadoGeos: THREE.BufferGeometry[] = [];
    const floorGeos: THREE.BufferGeometry[] = [];
    const ceilGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];
    const woodGeos: THREE.BufferGeometry[] = [];
    const tapeGeos: THREE.BufferGeometry[] = [];
    const relayGeos: THREE.BufferGeometry[] = [];

    const pushBox = (
      target: THREE.BufferGeometry[],
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      rotY = 0,
      rotZ = 0,
    ): void => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rotZ !== 0) g.rotateZ(rotZ);
      if (rotY !== 0) g.rotateY(rotY);
      g.translate(x, y, z);
      target.push(g);
    };

    const addWall = (
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      height = 2.7,
      withDado = true,
    ): void => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      pushBox(wallGeos, w, height, d, cx, height * 0.5, cz);
      if (withDado && height > 1.15) {
        // Slightly proud wainscot band
        const padX = w < d ? 0.015 : 0;
        const padZ = d < w ? 0.015 : 0;
        pushBox(dadoGeos, w + padX * 2, 1.05, d + padZ * 2, cx, 0.525, cz);
      }
      this.collision.addBox(minX, maxX, minZ, maxZ, 'wall');
    };

    const H = 2.7;
    const T = 0.2;

    // ─── FLOOR & CEILING ───────────────────────────────────────────────────────
    // Leg A + Stairwell landing: x in [-1.2, 1.2], z in [-16.0, 3.0]
    pushBox(floorGeos, 2.4 + T * 2, 0.12, 19.0 + T * 2, 0, -0.06, -6.5);
    pushBox(ceilGeos, 2.4 + T * 2, 0.12, 19.0 + T * 2, 0, H + 0.06, -6.5);

    // Leg B: x in [1.2, 13.2], z in [-16.0, -13.6]
    pushBox(floorGeos, 12.0 + T, 0.12, 2.4 + T * 2, 7.2 + T * 0.5, -0.06, -14.8);
    pushBox(ceilGeos, 12.0 + T, 0.12, 2.4 + T * 2, 7.2 + T * 0.5, H + 0.06, -14.8);

    // Enterable stripped apartment 4A (off West wall of Leg A): x in [-6.2, -1.2], z in [-8.6, -4.4]
    pushBox(floorGeos, 5.2, 0.12, 4.4, -3.7, -0.06, -6.5);
    pushBox(ceilGeos, 5.2, 0.12, 4.4, -3.7, H + 0.06, -6.5);

    // Alcove 1 (West wall near z = -11.5): x in [-2.3, -1.2], z in [-12.3, -10.7]
    pushBox(floorGeos, 1.2, 0.12, 1.7, -1.75, -0.06, -11.5);
    pushBox(ceilGeos, 1.2, 0.12, 1.7, -1.75, H + 0.06, -11.5);

    // Alcove 2 (North wall of Leg B near x = 7.4): x in [6.6, 8.2], z in [-17.1, -16.0]
    pushBox(floorGeos, 1.7, 0.12, 1.2, 7.4, -0.06, -16.55);
    pushBox(ceilGeos, 1.7, 0.12, 1.2, 7.4, H + 0.06, -16.55);

    // Enterable Apartment 4B (East of Leg A): x in [1.2, 5.2], z in [-10.5, -6.5] + jammed recess [5.2, 6.4]
    pushBox(floorGeos, 4.0, 0.12, 4.0, 3.2, -0.06, -8.5);
    pushBox(ceilGeos, 4.0, 0.12, 4.0, 3.2, H + 0.06, -8.5);
    pushBox(floorGeos, 1.2, 0.12, 2.2, 5.8, -0.06, -8.5);
    pushBox(ceilGeos, 1.2, 0.12, 2.2, 5.8, H + 0.06, -8.5);

    // Enterable Apartment 4C (South of Leg B, child's room): x in [3.4, 7.4], z in [-13.6, -11.2]
    pushBox(floorGeos, 4.0, 0.12, 2.4, 5.4, -0.06, -12.4);
    pushBox(ceilGeos, 4.0, 0.12, 2.4, 5.4, H + 0.06, -12.4);

    // Enterable Apartment 4D (East of Leg B end wall): x in [13.2, 17.6], z in [-17.0, -12.6]
    pushBox(floorGeos, 4.4, 0.12, 4.4, 15.4, -0.06, -14.8);
    pushBox(ceilGeos, 4.4, 0.12, 4.4, 15.4, H + 0.06, -14.8);

    // ─── OUTER WALLS ───────────────────────────────────────────────────────────
    // Stairwell back wall (south)
    addWall(-1.2 - T, 1.2 + T, 3.0, 3.0 + T, H);

    // Leg A West wall (with doorway opening for Apt 4A at z in [-7.1, -5.9] and Alcove 1 at z in [-12.2, -10.8])
    addWall(-1.2 - T, -1.2, -5.9, 3.0, H);
    addWall(-1.2 - T, -1.2, -10.8, -7.1, H);
    addWall(-1.2 - T, -1.2, -16.0 - T, -12.2, H);
    // Door lintels (non-colliding upper walls)
    pushBox(wallGeos, T, H - 2.15, 1.2, -1.2 - T * 0.5, 2.15 + (H - 2.15) * 0.5, -6.5);
    pushBox(wallGeos, T, H - 2.15, 1.4, -1.2 - T * 0.5, 2.15 + (H - 2.15) * 0.5, -11.5);

    // Leg A East wall (with doorway opening for Apt 4B at z in [-9.0, -8.0], stops at Leg B junction z = -13.6)
    addWall(1.2, 1.2 + T, -8.0, 3.0, H);
    addWall(1.2, 1.2 + T, -13.6, -9.0, H);
    pushBox(wallGeos, T, H - 2.15, 1.0, 1.2 + T * 0.5, 2.15 + (H - 2.15) * 0.5, -8.5);

    // North wall of Leg A + Leg B (with opening for Alcove 2 at x in [6.7, 8.1])
    addWall(-1.2, 6.7, -16.0 - T, -16.0, H);
    addWall(8.1, 13.2 + T, -16.0 - T, -16.0, H);
    pushBox(wallGeos, 1.4, H - 2.15, T, 7.4, 2.15 + (H - 2.15) * 0.5, -16.0 - T * 0.5);

    // Leg B South wall (with doorway opening for Apt 4C at x in [4.68, 5.72])
    addWall(1.2, 4.68, -13.6, -13.6 + T, H);
    addWall(5.72, 13.2 + T, -13.6, -13.6 + T, H);
    pushBox(wallGeos, 1.04, H - 2.15, T, 5.2, 2.15 + (H - 2.15) * 0.5, -13.6 + T * 0.5);

    // Leg B East end wall (with doorway opening for Apt 4D at z in [-15.32, -14.28])
    addWall(13.2, 13.2 + T, -17.0 - T, -15.32, H);
    addWall(13.2, 13.2 + T, -14.28, -12.6 + T, H);
    pushBox(wallGeos, T, H - 2.15, 1.04, 13.2 + T * 0.5, 2.15 + (H - 2.15) * 0.5, -14.8);

    // ─── APARTMENT 4B INTERIOR + JAMMED FIRE DOOR ─────────────────────────────
    addWall(1.2, 5.2 + T, -10.5 - T, -10.5, H); // North wall
    addWall(1.2, 5.2 + T, -6.5, -6.5 + T, H);   // South wall
    addWall(5.2, 5.2 + T, -10.5, -9.0, H);      // East wall N of fire door
    addWall(5.2, 5.2 + T, -8.0, -6.5, H);       // East wall S of fire door
    pushBox(wallGeos, T, H - 2.15, 1.0, 5.2 + T * 0.5, 2.15 + (H - 2.15) * 0.5, -8.5);
    // Jammed interior fire door (lower + upper frame with eye-level viewing slit)
    pushBox(metalGeos, 0.08, 1.32, 1.0, 5.26, 0.66, -8.5);
    pushBox(metalGeos, 0.08, 0.5, 1.0, 5.26, 1.9, -8.5);
    this.collision.addBox(5.16, 5.38, -9.05, -7.95, 'jammed_fire_door');
    // Recess behind jammed fire door
    addWall(5.2, 6.4 + T, -9.6 - T, -9.6, H, false);
    addWall(5.2, 6.4 + T, -7.4, -7.4 + T, H, false);
    addWall(6.4, 6.4 + T, -9.6 - T, -7.4 + T, H, false);

    // ─── APARTMENT 4C INTERIOR (institutional-grey child's room) ──────────────
    addWall(3.4 - T, 3.4, -13.6, -11.2 + T, H, false); // West wall
    addWall(7.4, 7.4 + T, -13.6, -11.2 + T, H, false); // East wall
    addWall(3.4 - T, 7.4 + T, -11.2, -11.2 + T, H, false); // South wall
    // Stripped child's bed frame & shelf
    pushBox(woodGeos, 0.95, 0.38, 1.65, 6.65, 0.19, -12.25);
    this.collision.addCentered(6.65, -12.25, 0.95, 1.65, 'prop_child_bed');
    pushBox(woodGeos, 0.9, 0.72, 0.35, 4.0, 0.36, -11.45);
    this.collision.addCentered(4.0, -11.45, 0.9, 0.35, 'prop_shelf_4c');

    // ─── APARTMENT 4D INTERIOR (compliance office) ─────────────────────────────
    addWall(13.2, 17.6 + T, -17.0 - T, -17.0, H); // North wall
    addWall(13.2, 17.6 + T, -12.6, -12.6 + T, H); // South wall
    addWall(17.6, 17.6 + T, -17.0 - T, -12.6 + T, H); // East wall
    pushBox(metalGeos, 0.85, 0.74, 1.45, 16.4, 0.37, -14.8);
    this.collision.addCentered(16.4, -14.8, 0.85, 1.45, 'prop_desk_4d');

    // ─── APARTMENT 4A INTERIOR (enterable vertical-slice loop space) ───────────
    addWall(-6.2 - T, -6.2, -8.6 - T, -4.4 + T, H); // West wall
    addWall(-6.2, -1.2, -8.6 - T, -8.6, H);         // North wall
    addWall(-6.2, -1.2, -4.4, -4.4 + T, H);         // South wall
    // Partial interior divider column inside 4A for sightline cover
    addWall(-4.0, -3.5, -7.2, -6.2, H, false);
    // Stripped metal radiator pipe along north wall of 4A
    pushBox(metalGeos, 1.6, 0.55, 0.14, -4.8, 0.35, -8.45);
    // Broken table frame in 4A
    pushBox(woodGeos, 1.1, 0.06, 0.65, -2.9, 0.72, -5.1);
    this.collision.addCentered(-2.9, -5.1, 1.1, 0.65, 'prop_table');

    // ─── HIDING ALCOVES (slatted utility closets) ──────────────────────────────
    // Alcove 1 (West side)
    addWall(-2.3 - T, -2.3, -12.3 - T, -10.7 + T, H, false);
    addWall(-2.3, -1.2, -12.3 - T, -12.3, H, false);
    addWall(-2.3, -1.2, -10.7, -10.7 + T, H, false);
    // Slatted door leaves (non-colliding so player can slip inside)
    for (let s = 0; s < 5; s += 1) {
      pushBox(woodGeos, 0.03, 0.08, 0.52, -1.22, 0.45 + s * 0.32, -11.9, -0.35);
    }

    // Alcove 2 (North side of Leg B)
    addWall(6.6 - T, 8.2 + T, -17.1 - T, -17.1, H, false);
    addWall(6.6 - T, 6.6, -17.1, -16.0, H, false);
    addWall(8.2, 8.2 + T, -17.1, -16.0, H, false);
    for (let s = 0; s < 5; s += 1) {
      pushBox(woodGeos, 0.52, 0.08, 0.03, 7.05, 0.45 + s * 0.32, -16.02, 0.35);
    }

    // ─── STAIRWELL LANDING DETAILS ─────────────────────────────────────────────
    // Steel railing stub & conduit pipes
    pushBox(metalGeos, 0.06, 0.95, 1.4, -1.08, 0.475, 2.2);
    pushBox(metalGeos, 0.05, 2.7, 0.05, 1.12, 1.35, 2.75);
    // Overhead running pipes along Leg A & Leg B
    pushBox(metalGeos, 0.08, 0.08, 18.6, 0.98, 2.48, -6.5);
    pushBox(metalGeos, 0.06, 0.06, 18.6, 0.84, 2.52, -6.5);
    pushBox(metalGeos, 12.0, 0.08, 0.08, 7.2, 2.48, -15.78);

    // ─── STENCILED DOORS ───────────────────────────────────────────────────────
    // Helper to add a flat stenciled plaque texture
    const addStencil = (text: string, x: number, y: number, z: number, rotY: number): void => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#14171a';
        ctx.fillRect(0, 0, 128, 64);
        ctx.strokeStyle = '#9aa09a';
        ctx.lineWidth = 3;
        ctx.strokeRect(4, 4, 120, 56);
        ctx.fillStyle = '#d4d0be';
        ctx.font = 'bold 34px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 64, 34);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 });
      const geo = new THREE.PlaneGeometry(0.42, 0.21);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      this.group.add(mesh);
      this.disposables.push(tex, mat, geo);
    };

    // Door 4A (open wooden frame leading into apartment 4A)
    pushBox(metalGeos, 0.09, 2.15, 0.08, -1.2, 1.075, -5.88);
    pushBox(metalGeos, 0.09, 2.15, 0.08, -1.2, 1.075, -7.12);
    pushBox(metalGeos, 0.09, 0.09, 1.32, -1.2, 2.16, -6.5);
    addStencil('4A', -1.17, 2.38, -6.5, Math.PI / 2);

    // Door 4B (East wall at z = -8.5, sealed with crossed yellow demolition tape until 04:30)
    pushBox(metalGeos, 0.09, 2.16, 0.08, 1.19, 1.08, -7.98);
    pushBox(metalGeos, 0.09, 2.16, 0.08, 1.19, 1.08, -9.02);
    pushBox(metalGeos, 0.09, 0.09, 1.12, 1.19, 2.16, -8.5);
    addStencil('4B', 1.17, 2.38, -8.5, -Math.PI / 2);

    // Removable Door 4B seal (door slab + crossed yellow demolition tape)
    const sealDoorGeo = new THREE.BoxGeometry(0.06, 2.1, 1.0);
    const sealDoorMesh = new THREE.Mesh(sealDoorGeo, darkWoodMat);
    sealDoorMesh.position.set(1.18, 1.05, -8.5);
    this.door4BSealGroup.add(sealDoorMesh);
    this.disposables.push(sealDoorGeo);

    const sealTapeGeos: THREE.BufferGeometry[] = [];
    const t1 = new THREE.BoxGeometry(0.02, 0.07, 1.38);
    t1.rotateX(0.62);
    t1.translate(1.135, 1.26, -8.5);
    sealTapeGeos.push(t1);
    const t2 = new THREE.BoxGeometry(0.02, 0.07, 1.38);
    t2.rotateX(-0.62);
    t2.translate(1.135, 1.26, -8.5);
    sealTapeGeos.push(t2);
    const mergedSealTape = BufferGeometryUtils.mergeGeometries(sealTapeGeos, false);
    t1.dispose();
    t2.dispose();
    if (mergedSealTape) {
      this.door4BSealGroup.add(new THREE.Mesh(mergedSealTape, tapeMat));
      this.disposables.push(mergedSealTape);
    }
    this.group.add(this.door4BSealGroup);
    this.collision.addBox(1.15, 1.42, -9.05, -7.95, 'door_4b_seal');

    // Door 4C (open frame on South wall of Leg B at x = 5.2)
    pushBox(metalGeos, 0.08, 2.16, 0.09, 4.68, 1.08, -13.61);
    pushBox(metalGeos, 0.08, 2.16, 0.09, 5.72, 1.08, -13.61);
    pushBox(metalGeos, 1.12, 0.09, 0.09, 5.2, 2.16, -13.61);
    addStencil('4C', 5.2, 2.38, -13.64, Math.PI);

    // Door 4D (open frame on East end wall of Leg B at x = 13.19)
    pushBox(metalGeos, 0.09, 2.16, 0.08, 13.19, 1.08, -14.28);
    pushBox(metalGeos, 0.09, 2.16, 0.08, 13.19, 1.08, -15.32);
    pushBox(metalGeos, 0.09, 0.09, 1.12, 13.19, 2.16, -14.8);
    addStencil('4D', 13.15, 2.38, -14.8, -Math.PI / 2);

    // ─── INTERACTIVE ACOUSTIC RELAYS ───────────────────────────────────────────
    const heroRelayBox = assets?.models.relay_box;
    const createRelay = (
      id: RelayId,
      x: number,
      z: number,
      rotY: number,
      initialState: RelayState,
    ): AcousticRelay => {
      if (heroRelayBox) {
        const relayClone = heroRelayBox.clone();
        relayClone.position.set(x, 1.38, z);
        relayClone.rotation.y = rotY;
        this.group.add(relayClone);
      } else {
        pushBox(relayGeos, 0.34, 0.44, 0.14, x, 1.38, z, rotY);
      }

      const ledMat = new THREE.MeshStandardMaterial({
        color: initialState === 'drifting' ? 0x6b1111 : 0x5c3c0e,
        emissive: new THREE.Color(initialState === 'drifting' ? 0xff2820 : 0xff9f24),
        emissiveIntensity: 1.8,
        roughness: 0.25,
      });
      this.disposables.push(ledMat);

      const ledGeo = new THREE.SphereGeometry(0.032, 12, 10);
      this.disposables.push(ledGeo);
      const led = new THREE.Mesh(ledGeo, ledMat);
      const normalX = Math.sin(rotY);
      const normalZ = Math.cos(rotY);
      led.position.set(x + normalX * 0.082, 1.48, z + normalZ * 0.082);
      this.group.add(led);

      // Small printed relay nameplate
      addStencil(id.replace('RELAY ', 'R-'), x + normalX * 0.075, 1.24, z + normalZ * 0.075, rotY);

      const relay: AcousticRelay = {
        id,
        position: new THREE.Vector3(x, 1.38, z),
        ledMat,
        state: initialState,
        calibrationProgress: 0,
      };
      this.relays.push(relay);
      this.emitters.push({
        id,
        label: id,
        position: relay.position,
        intensity: 1.0,
        active: () => relay.state === 'drifting' || relay.state === 'calibrating',
      });
      return relay;
    };

    // RELAY 4B mounted on East wall near corner of Leg A/B (starts drifting after ColdOpen)
    createRelay('RELAY 4B', 1.12, -12.6, -Math.PI / 2, 'drifting');
    // RELAY 4A mounted along Leg B North wall near door 4D
    createRelay('RELAY 4A', 10.6, -15.92, 0, 'nominal');
    // RELAY 4C mounted inside Apt 4C (child's room)
    createRelay('RELAY 4C', 5.4, -11.28, Math.PI, 'nominal');
    // RELAY 4D mounted inside Apt 4D (compliance office)
    createRelay('RELAY 4D', 15.2, -16.92, 0, 'nominal');
    // RELAY 4B-CORE mounted inside Apt 4B (04:30 Climax)
    createRelay('RELAY 4B-CORE', 3.2, -10.42, 0, 'nominal');

    // ─── DIEGETIC STORY OBJECTS ([E] to inspect/play) ────────────────────────
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xd8d3c2,
      roughness: 0.85,
    });
    const binderMat = new THREE.MeshStandardMaterial({
      color: 0x263547,
      roughness: 0.65,
    });
    this.disposables.push(paperMat, binderMat);

    const addStoryProp = (
      id: StoryObjectId,
      prompt: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
    ): void => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.disposables.push(geo);
      this.storyObjects.push({
        id,
        prompt,
        position: new THREE.Vector3(x, y, z),
      });
    };

    // Apt 4A: Eviction Notice + Tape Log #1
    addStoryProp('eviction_notice', '[E] INSPECT EVICTION NOTICE (APT 4A)', -2.9, 0.76, -5.1, 0.24, 0.01, 0.32, paperMat);
    addStoryProp('tape_log_1', '[E] PLAY TAPE LOG #1 (APT 4A)', -5.4, 0.08, -5.0, 0.26, 0.09, 0.18, relayBodyMat);
    // Apt 4C: Tape Log #2
    addStoryProp('tape_log_2', '[E] PLAY TAPE LOG #2 (APT 4C)', 4.0, 0.76, -11.45, 0.26, 0.09, 0.18, relayBodyMat);
    // Apt 4D: Municipal Compliance Binder
    addStoryProp('compliance_binder', '[E] OPEN MUNICIPAL COMPLIANCE BINDER (APT 4D)', 16.3, 0.77, -14.8, 0.32, 0.05, 0.26, binderMat);

    // Ambient dripping/groaning pipe emitters for the parabolic acoustic scope
    this.emitters.push(
      {
        id: 'pipe_drip_1',
        label: 'PIPE DRIP',
        position: new THREE.Vector3(0.95, 2.3, -4.6),
        intensity: 0.38,
        active: () => true,
      },
      {
        id: 'pipe_groan_4a',
        label: 'RADIATOR',
        position: new THREE.Vector3(-4.8, 0.5, -8.3),
        intensity: 0.45,
        active: () => true,
      },
    );

    // ─── MERGE STATIC GEOMETRIES ───────────────────────────────────────────────
    const buildMerged = (
      name: string,
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
      receiveShadow = true,
    ): THREE.Mesh | null => {
      if (geos.length === 0) return null;
      const merged = BufferGeometryUtils.mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) {
        throw new Error(`Failed to merge geometries for ${name}.`);
      }
      this.disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = name;
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow = false;
      return mesh;
    };

    const mergedMeshes = [
      buildMerged('corridor_walls', wallGeos, wallMat, true),
      buildMerged('corridor_dado', dadoGeos, dadoMat, true),
      buildMerged('corridor_floor', floorGeos, floorMat, true),
      buildMerged('corridor_ceiling', ceilGeos, ceilingMat, false),
      buildMerged('corridor_metal', metalGeos, metalMat, true),
      buildMerged('corridor_wood', woodGeos, darkWoodMat, true),
      buildMerged('corridor_tape', tapeGeos, tapeMat, false),
      buildMerged('corridor_relays', relayGeos, relayBodyMat, false),
    ];
    for (const m of mergedMeshes) {
      if (m) this.group.add(m);
    }

    // ─── LIGHTING (WCAG 2.3.1 smooth sodium-vapor dimming <= 2 Hz) ──────────────
    this.ambientLight = new THREE.HemisphereLight(0x3a434c, 0x12100d, 0.36);
    this.group.add(this.ambientLight);

    const sodiumPositions: Array<[number, number, number, number, number]> = [
      [0, H - 0.08, -1.2, 5.2, 0.65],
      [0, H - 0.08, -8.5, 4.8, 1.35],
      [0, H - 0.08, -14.8, 5.4, 0.9],
      [6.8, H - 0.08, -14.8, 4.6, 1.65],
      [11.8, H - 0.08, -14.8, 4.2, 1.15],
      [-3.5, H - 0.08, -6.5, 2.6, 0.55], // dim bulb inside Apt 4A
      [5.4, H - 0.08, -12.4, 2.8, 0.7],  // dim bulb inside Apt 4C
      [15.4, H - 0.08, -14.8, 3.0, 0.85], // dim bulb inside Apt 4D
      [3.2, H - 0.08, -8.5, 2.4, 0.6],   // dim bulb inside Apt 4B
    ];

    for (let idx = 0; idx < sodiumPositions.length; idx += 1) {
      const [lx, ly, lz, intensity, rate] = sodiumPositions[idx];
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xffd194,
        emissive: new THREE.Color(0xff9c38),
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });
      const tubeGeo = new THREE.BoxGeometry(0.14, 0.04, 0.92);
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set(lx, ly, lz);
      if (lx > 2) tube.rotation.y = Math.PI / 2;
      this.group.add(tube);
      this.disposables.push(tubeMat, tubeGeo);

      const light = new THREE.PointLight(0xffa94d, intensity, 9.5, 1.7);
      light.position.set(lx, ly - 0.14, lz);
      light.castShadow = false; // Zero shadow cost on corridor lights
      if (idx >= 5) {
        light.userData.optionalFillLight = true;
      }
      this.group.add(light);

      this.sodiumLights.push({
        light,
        baseIntensity: intensity,
        tubeMat,
        phase: Math.random() * Math.PI * 2,
        rate,
      });
    }

    // Single-draw-call atmospheric dust motes drifting through Leg A & Leg B
    const dustPositions = new Float32Array(this.dustCount * 3);
    this.dustDrift = new Float32Array(this.dustCount * 3);
    let dustSeed = 0x243f6a88;
    const dustRand = (): number => {
      dustSeed = (dustSeed * 1664525 + 1013904223) >>> 0;
      return dustSeed / 4294967296;
    };
    for (let i = 0; i < this.dustCount; i += 1) {
      const idx = i * 3;
      const inLegB = i >= 105;
      if (inLegB) {
        dustPositions[idx] = 1.2 + dustRand() * 11.8;
        dustPositions[idx + 1] = 0.25 + dustRand() * 2.25;
        dustPositions[idx + 2] = -15.8 + dustRand() * 2.0;
      } else {
        dustPositions[idx] = -1.05 + dustRand() * 2.1;
        dustPositions[idx + 1] = 0.25 + dustRand() * 2.25;
        dustPositions[idx + 2] = -15.8 + dustRand() * 18.0;
      }
      this.dustDrift[idx] = (dustRand() - 0.5) * 0.035;
      this.dustDrift[idx + 1] = (dustRand() - 0.5) * 0.022;
      this.dustDrift[idx + 2] = (dustRand() - 0.5) * 0.035;
    }

    const dustGeo = new THREE.BufferGeometry();
    this.dustPosAttr = new THREE.BufferAttribute(dustPositions, 3);
    dustGeo.setAttribute('position', this.dustPosAttr);
    const dustMat = new THREE.PointsMaterial({
      color: 0xc2b298,
      size: 0.026,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.name = 'corridor_dust_motes';
    dustPoints.userData.optionalVfx = true;
    dustPoints.frustumCulled = false;
    this.group.add(dustPoints);
    this.disposables.push(dustGeo, dustMat);
  }

  public getRelayById(id: RelayId): AcousticRelay | undefined {
    return this.relays.find((r) => r.id === id);
  }

  public setRelayState(id: RelayId, state: RelayState): void {
    const relay = this.getRelayById(id);
    if (!relay || relay.state === state) return;
    relay.state = state;
    if (state === 'nominal') {
      relay.calibrationProgress = 0;
      relay.ledMat.color.setHex(0x5c3c0e);
      relay.ledMat.emissive.setHex(0xff9f24);
      relay.ledMat.emissiveIntensity = 1.6;
    } else if (state === 'drifting') {
      relay.ledMat.color.setHex(0x6b1111);
      relay.ledMat.emissive.setHex(0xff2820);
      relay.ledMat.emissiveIntensity = 2.0;
    } else {
      relay.ledMat.color.setHex(0x1f5a38);
      relay.ledMat.emissive.setHex(0x4dff91);
      relay.ledMat.emissiveIntensity = 2.2;
    }
    gameEvents.emitRelay(id, state);
  }

  public setUnit4BOpen(open: boolean): void {
    if (this.unit4BOpen === open) return;
    this.unit4BOpen = open;
    this.door4BSealGroup.visible = !open;
    if (open) {
      this.collision.removeByTag('door_4b_seal');
    } else {
      this.collision.addBox(1.15, 1.42, -9.05, -7.95, 'door_4b_seal');
    }
  }

  public isUnit4BOpen(): boolean {
    return this.unit4BOpen;
  }

  public findNearestStoryObject(pos: THREE.Vector3, maxDist = 2.0): StoryObject | null {
    let best: StoryObject | null = null;
    let bestDistSq = maxDist * maxDist;
    for (const obj of this.storyObjects) {
      const dx = pos.x - obj.position.x;
      const dz = pos.z - obj.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = obj;
      }
    }
    return best;
  }

  public findNearestDriftingRelay(pos: THREE.Vector3, maxDist = 2.1): AcousticRelay | null {
    let best: AcousticRelay | null = null;
    let bestDistSq = maxDist * maxDist;
    for (const r of this.relays) {
      if (r.state !== 'drifting' && r.state !== 'calibrating') continue;
      const dx = pos.x - r.position.x;
      const dz = pos.z - r.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = r;
      }
    }
    return best;
  }

  public setEmergencyRed(active: boolean): void {
    this.emergencyMode = active;
    if (active) {
      this.ambientLight.color.setHex(0x3a0b0b);
      this.ambientLight.groundColor.setHex(0x120303);
      this.ambientLight.intensity = 0.28;
    } else {
      this.ambientLight.color.setHex(0x3a434c);
      this.ambientLight.groundColor.setHex(0x12100d);
      this.ambientLight.intensity = 0.36;
    }
  }

  public update(elapsed: number, dt = 0.016): void {
    // Gentle zero-allocation dust drift
    const arr = this.dustPosAttr.array as Float32Array;
    const step = Math.min(0.05, Math.max(0, dt));
    for (let i = 0; i < this.dustCount; i += 1) {
      const idx = i * 3;
      arr[idx] += this.dustDrift[idx] * step;
      arr[idx + 1] += (this.dustDrift[idx + 1] + Math.sin(elapsed * 0.7 + i) * 0.008) * step;
      arr[idx + 2] += this.dustDrift[idx + 2] * step;

      if (arr[idx + 1] < 0.2) arr[idx + 1] = 2.45;
      else if (arr[idx + 1] > 2.55) arr[idx + 1] = 0.25;

      if (i >= 105) {
        if (arr[idx] < 1.2) arr[idx] = 12.9;
        else if (arr[idx] > 13.0) arr[idx] = 1.25;
        if (arr[idx + 2] < -15.85) arr[idx + 2] = -13.8;
        else if (arr[idx + 2] > -13.75) arr[idx + 2] = -15.8;
      } else {
        if (arr[idx] < -1.05) arr[idx] = 1.0;
        else if (arr[idx] > 1.05) arr[idx] = -1.0;
        if (arr[idx + 2] < -15.9) arr[idx + 2] = 2.1;
        else if (arr[idx + 2] > 2.2) arr[idx + 2] = -15.8;
      }
    }
    this.dustPosAttr.needsUpdate = true;

    // Smooth low-frequency sodium-vapor dimming (<= 2 Hz, WCAG 2.3.1 compliant)
    for (const s of this.sodiumLights) {
      if (this.emergencyMode) {
        const pulse = 0.35 + 0.25 * Math.sin(elapsed * 1.4 * Math.PI * 2);
        s.light.color.setHex(0xff2a20);
        s.light.intensity = s.baseIntensity * 0.45 * pulse;
        s.tubeMat.emissive.setHex(0xff2a20);
        s.tubeMat.emissiveIntensity = 0.65 * pulse;
      } else {
        const wave = 0.88 + 0.12 * Math.sin(elapsed * s.rate * Math.PI * 2 + s.phase);
        s.light.color.setHex(0xffa94d);
        s.light.intensity = s.baseIntensity * wave;
        s.tubeMat.emissive.setHex(0xff9c38);
        s.tubeMat.emissiveIntensity = 1.35 * wave;
      }
    }

    // Relay LED status pulse (<= 1.6 Hz)
    for (const r of this.relays) {
      if (r.state === 'drifting') {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 1.5 * Math.PI * 2);
        r.ledMat.emissiveIntensity = 2.6 * pulse;
      } else if (r.state === 'calibrating') {
        r.ledMat.emissiveIntensity = 2.2 + 0.5 * Math.sin(elapsed * 1.8 * Math.PI * 2);
      } else {
        r.ledMat.emissiveIntensity = 1.5;
      }
    }
  }

  public dispose(): void {
    this.textures.dispose();
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
