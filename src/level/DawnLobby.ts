import * as THREE from 'three/webgpu';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { LoadedAssets } from '../render/AssetLoader';
import { WorldCollision } from './WorldCollision';

/**
 * 05:00 Bleak Dawn Ground-Floor Lobby of Block 14 (Mercer Annex).
 * Pale, washed-out grey concrete, concrete columns, double aluminum-framed
 * rain-streaked glass entrance doors with crash push-bars, and muted dawn
 * exterior fog depth. Zero monster corpse, zero rescue — only the Front
 * Security Desk and the Demolition Clearance Clipboard.
 */
export class DawnLobby {
  public readonly group = new THREE.Group();
  public readonly collision = new WorldCollision();
  public readonly spawnPosition = new THREE.Vector3(0, 1.62, 2.8);
  public readonly spawnYaw = 0; // looking along -Z toward the desk and street doors

  private readonly clipboardPos = new THREE.Vector3(0, 0.92, -1.72);
  private readonly clipboardCanvas: HTMLCanvasElement;
  private readonly clipboardCtx: CanvasRenderingContext2D;
  private readonly clipboardTex: THREE.CanvasTexture;
  private readonly rainPosAttr: THREE.BufferAttribute;
  private readonly rainSpeeds: Float32Array;
  private readonly rainCount = 220;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(assets?: LoadedAssets) {
    this.group.name = 'dawn_lobby';

    const W = 6.4;
    const D = 8.0;
    const H = 3.2;
    const hw = W / 2;
    const hd = D / 2;
    const T = 0.2;

    const dirtyConcrete = assets?.textures.dirty_concrete;
    const roughConcrete = assets?.textures.rough_concrete;
    const rustyMetal = assets?.textures.rusty_metal_02;

    const wallMat = new THREE.MeshStandardMaterial({
      color: dirtyConcrete ? 0x9ca2a8 : 0x7c8084,
      map: dirtyConcrete?.map ?? null,
      normalMap: dirtyConcrete?.normalMap ?? null,
      roughnessMap: dirtyConcrete?.roughnessMap ?? null,
      roughness: 0.92,
      metalness: 0.04,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: roughConcrete ? 0x7a7e82 : 0x62666a,
      map: roughConcrete?.map ?? null,
      normalMap: roughConcrete?.normalMap ?? null,
      roughnessMap: roughConcrete?.roughnessMap ?? null,
      roughness: 0.82,
      metalness: 0.06,
    });
    const deskMat = new THREE.MeshStandardMaterial({
      color: rustyMetal ? 0x64686d : 0x45494e,
      map: rustyMetal?.map ?? null,
      normalMap: rustyMetal?.normalMap ?? null,
      roughnessMap: rustyMetal?.roughnessMap ?? null,
      roughness: 0.65,
      metalness: 0.35,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0x8f969e,
      roughness: 0.34,
      metalness: 0.82,
    });
    const pushBarMat = new THREE.MeshStandardMaterial({
      color: 0xb6bdc4,
      roughness: 0.28,
      metalness: 0.88,
    });

    const rainGlassTex = this.createRainStreakedGlassTexture();
    const dawnGlassMat = new THREE.MeshStandardMaterial({
      color: 0xc8d2da,
      map: rainGlassTex,
      roughnessMap: rainGlassTex,
      emissive: new THREE.Color(0x78848f),
      emissiveMap: rainGlassTex,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.08,
      transparent: true,
      opacity: 0.56,
    });

    const exteriorFogMat = new THREE.MeshBasicMaterial({
      color: 0xa6b0b8,
    });
    const exteriorBuildingMat = new THREE.MeshStandardMaterial({
      color: 0x6c747c,
      roughness: 0.95,
      metalness: 0.02,
    });

    this.disposables.push(
      wallMat,
      floorMat,
      deskMat,
      aluminumMat,
      pushBarMat,
      rainGlassTex,
      dawnGlassMat,
      exteriorFogMat,
      exteriorBuildingMat,
    );

    const wallGeos: THREE.BufferGeometry[] = [];
    const floorGeos: THREE.BufferGeometry[] = [];
    const deskGeos: THREE.BufferGeometry[] = [];
    const aluminumGeos: THREE.BufferGeometry[] = [];
    const pushBarGeos: THREE.BufferGeometry[] = [];

    const pushBox = (
      target: THREE.BufferGeometry[],
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
    ): void => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      target.push(g);
    };

    // Floor & ceiling
    pushBox(floorGeos, W + T * 2, 0.12, D + T * 2, 0, -0.06, 0);
    pushBox(wallGeos, W + T * 2, 0.12, D + T * 2, 0, H + 0.06, 0);

    // Outer walls + collision
    pushBox(wallGeos, T, H, D + T * 2, -hw - T * 0.5, H * 0.5, 0);
    this.collision.addBox(-hw - T, -hw, -hd, hd, 'lobby_west');

    pushBox(wallGeos, T, H, D + T * 2, hw + T * 0.5, H * 0.5, 0);
    this.collision.addBox(hw, hw + T, -hd, hd, 'lobby_east');

    pushBox(wallGeos, W + T * 2, H, T, 0, H * 0.5, hd + T * 0.5);
    this.collision.addBox(-hw, hw, hd, hd + T, 'lobby_south');

    // North street wall (flanking double glass entrance doors: 2.8m wide opening)
    pushBox(wallGeos, 1.8, H, T, -hw + 0.9, H * 0.5, -hd - T * 0.5);
    pushBox(wallGeos, 1.8, H, T, hw - 0.9, H * 0.5, -hd - T * 0.5);
    pushBox(wallGeos, 2.8, 0.55, T, 0, H - 0.275, -hd - T * 0.5);
    this.collision.addBox(-hw, hw, -hd - T, -hd, 'lobby_north');

    // Concrete lobby structural columns + base plinths
    const columnPositions: Array<[number, number]> = [
      [-2.15, -3.55],
      [2.15, -3.55],
      [-2.55, 0.8],
      [2.55, 0.8],
    ];
    for (const [cx, cz] of columnPositions) {
      pushBox(wallGeos, 0.42, H, 0.42, cx, H * 0.5, cz);
      pushBox(wallGeos, 0.52, 0.16, 0.52, cx, 0.08, cz);
      this.collision.addCentered(cx, cz, 0.46, 0.46, `lobby_col_${cx}_${cz}`);
    }

    // Double Aluminum-Framed Glass Entrance Doors (opening: x in [-1.4, 1.4], y in [0, 2.65])
    const doorTopY = 2.65;
    const transomBarY = 2.18;
    const doorZ = -hd - 0.02;

    // Outer perimeter aluminum frame
    pushBox(aluminumGeos, 0.06, doorTopY, 0.09, -1.37, doorTopY * 0.5, doorZ);
    pushBox(aluminumGeos, 0.06, doorTopY, 0.09, 1.37, doorTopY * 0.5, doorZ);
    pushBox(aluminumGeos, 2.8, 0.06, 0.09, 0, doorTopY - 0.03, doorZ);
    pushBox(aluminumGeos, 2.8, 0.06, 0.09, 0, transomBarY, doorZ);

    // Center meeting stile (vertical mullion separating left/right leaves)
    pushBox(aluminumGeos, 0.075, transomBarY, 0.07, 0, transomBarY * 0.5, doorZ);
    // Secondary vertical mullions on each leaf + transom
    pushBox(aluminumGeos, 0.045, transomBarY, 0.07, -0.7, transomBarY * 0.5, doorZ);
    pushBox(aluminumGeos, 0.045, transomBarY, 0.07, 0.7, transomBarY * 0.5, doorZ);
    pushBox(aluminumGeos, 0.045, doorTopY - transomBarY, 0.07, 0, (doorTopY + transomBarY) * 0.5, doorZ);
    // Bottom kickplates
    pushBox(aluminumGeos, 1.3, 0.18, 0.06, -0.69, 0.09, doorZ);
    pushBox(aluminumGeos, 1.3, 0.18, 0.06, 0.69, 0.09, doorZ);

    // Horizontal crash push-bars on both leaves (interior side +Z)
    pushBox(pushBarGeos, 1.06, 0.045, 0.055, -0.69, 1.02, doorZ + 0.055);
    pushBox(pushBarGeos, 1.06, 0.045, 0.055, 0.69, 1.02, doorZ + 0.055);
    // Push-bar end brackets
    for (const bx of [-1.18, -0.2, 0.2, 1.18]) {
      pushBox(aluminumGeos, 0.04, 0.08, 0.04, bx, 1.02, doorZ + 0.03);
    }

    // Rain-streaked glass panes (double leaves + transom)
    const glassGeo = new THREE.BoxGeometry(2.68, doorTopY - 0.1, 0.02);
    const glassMesh = new THREE.Mesh(glassGeo, dawnGlassMat);
    glassMesh.position.set(0, doorTopY * 0.5, doorZ);
    this.group.add(glassMesh);
    this.disposables.push(glassGeo);

    // Muted grey 05:00 dawn exterior street & fog depth beyond the glass doors
    const sidewalkGeo = new THREE.BoxGeometry(10, 0.1, 8);
    const sidewalkMesh = new THREE.Mesh(sidewalkGeo, floorMat);
    sidewalkMesh.position.set(0, -0.08, -hd - 4.1);
    this.group.add(sidewalkMesh);
    this.disposables.push(sidewalkGeo);

    const backdropGeo = new THREE.PlaneGeometry(16, 8);
    const backdropMesh = new THREE.Mesh(backdropGeo, exteriorFogMat);
    backdropMesh.position.set(0, 3.0, -hd - 9.5);
    this.group.add(backdropMesh);
    this.disposables.push(backdropGeo);

    // Distant silhouette apartment block across the street in the dawn mist
    const acrossGeo = new THREE.BoxGeometry(9.0, 6.0, 1.5);
    const acrossMesh = new THREE.Mesh(acrossGeo, exteriorBuildingMat);
    acrossMesh.position.set(-1.4, 2.8, -hd - 7.8);
    this.group.add(acrossMesh);
    this.disposables.push(acrossGeo);

    // Security Desk
    pushBox(deskGeos, 2.6, 0.88, 0.8, 0, 0.44, -1.8);
    this.collision.addCentered(0, -1.8, 2.6, 0.8, 'lobby_desk');

    const buildMerged = (
      name: string,
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
    ): THREE.Mesh => {
      const merged = BufferGeometryUtils.mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) throw new Error(`Failed to merge ${name}`);
      this.disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = name;
      return mesh;
    };

    this.group.add(
      buildMerged('lobby_walls', wallGeos, wallMat),
      buildMerged('lobby_floor', floorGeos, floorMat),
      buildMerged('lobby_desk', deskGeos, deskMat),
      buildMerged('lobby_door_aluminum', aluminumGeos, aluminumMat),
      buildMerged('lobby_door_pushbars', pushBarGeos, pushBarMat),
    );

    // Lobby Clipboard (Demolition Clearance Form)
    this.clipboardCanvas = document.createElement('canvas');
    this.clipboardCanvas.width = 256;
    this.clipboardCanvas.height = 320;
    const ctx = this.clipboardCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create clipboard canvas');
    this.clipboardCtx = ctx;
    this.clipboardTex = new THREE.CanvasTexture(this.clipboardCanvas);
    this.clipboardTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(this.clipboardTex);
    this.drawClipboard(false);

    const clipGeo = new THREE.BoxGeometry(0.26, 0.015, 0.34);
    const clipMat = new THREE.MeshStandardMaterial({
      map: this.clipboardTex,
      roughness: 0.78,
    });
    const clipMesh = new THREE.Mesh(clipGeo, clipMat);
    clipMesh.position.copy(this.clipboardPos);
    this.group.add(clipMesh);
    this.disposables.push(clipGeo, clipMat);

    // Pale, washed-out grey dawn lighting
    const hemi = new THREE.HemisphereLight(0xb8c0c7, 0x4b4f54, 1.15);
    this.group.add(hemi);

    const dawnWash = new THREE.DirectionalLight(0xc8d0d8, 1.25);
    dawnWash.position.set(0, 2.8, -5.5);
    this.group.add(dawnWash);

    // Single-draw-call exterior rain streaks outside the north glass entrance doors (z < -hd - 0.3)
    const rainPositions = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);
    let rainSeed = 0x9e3779b9;
    const rainRand = (): number => {
      rainSeed = (rainSeed * 1664525 + 1013904223) >>> 0;
      return rainSeed / 4294967296;
    };
    for (let i = 0; i < this.rainCount; i += 1) {
      const idx = i * 3;
      rainPositions[idx] = -3.4 + rainRand() * 6.8;
      rainPositions[idx + 1] = 0.05 + rainRand() * 4.15;
      rainPositions[idx + 2] = -hd - 0.35 - rainRand() * 4.6;
      this.rainSpeeds[i] = 4.8 + rainRand() * 2.8;
    }

    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    const rainMat = new THREE.PointsMaterial({
      color: 0xb6c2cc,
      size: 0.032,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.name = 'lobby_exterior_rain';
    rainPoints.userData.optionalVfx = true;
    rainPoints.frustumCulled = false;
    this.group.add(rainPoints);
    this.disposables.push(rainGeo, rainMat);
  }

  private createRainStreakedGlassTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, '#9ba6b0');
      grad.addColorStop(0.55, '#828e98');
      grad.addColorStop(1, '#68737d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 512);

      // Subtle vertical rain streaks & condensation droplets
      let seed = 1337;
      const rand = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 140; i += 1) {
        const x = rand() * 256;
        const y = rand() * 480;
        const len = 18 + rand() * 68;
        ctx.strokeStyle = `rgba(218, 228, 236, ${0.12 + rand() * 0.2})`;
        ctx.lineWidth = 1 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 3, Math.min(512, y + len));
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public getClipboardWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.clipboardPos);
  }

  public stampClipboard(): void {
    this.drawClipboard(true);
  }

  private drawClipboard(stamped: boolean): void {
    const ctx = this.clipboardCtx;
    ctx.fillStyle = '#dcdad0';
    ctx.fillRect(0, 0, 256, 320);

    ctx.fillStyle = '#1b1e22';
    ctx.font = 'bold 14px Consolas, monospace';
    ctx.fillText('DEMOLITION CLEARANCE', 22, 34);
    ctx.font = '11px Consolas, monospace';
    ctx.fillText('BLOCK 14 — MERCER ANNEX', 22, 56);
    ctx.fillText('OPERATOR: 04', 22, 74);
    ctx.fillText('SHIFT: 23:45 - 05:00', 22, 92);

    ctx.strokeStyle = '#6b7075';
    ctx.beginPath();
    ctx.moveTo(20, 108);
    ctx.lineTo(236, 108);
    ctx.stroke();

    ctx.fillText('UNIT 4B ACOUSTIC STATUS:', 22, 134);
    ctx.fillText(stamped ? 'SUPPRESSED / OVERWRITTEN' : 'PENDING CLEARANCE', 22, 154);

    if (stamped) {
      ctx.save();
      ctx.translate(128, 225);
      ctx.rotate(-0.14);
      ctx.strokeStyle = '#a81d1d';
      ctx.lineWidth = 3;
      ctx.strokeRect(-92, -26, 184, 52);
      ctx.fillStyle = '#a81d1d';
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OPERATOR 04 CLEARED', 0, 5);
      ctx.restore();
    }
    this.clipboardTex.needsUpdate = true;
  }

  public update(dt: number): void {
    const arr = this.rainPosAttr.array as Float32Array;
    const step = Math.min(0.05, Math.max(0, dt));
    for (let i = 0; i < this.rainCount; i += 1) {
      const idx = i * 3;
      arr[idx] += 0.35 * step;
      arr[idx + 1] -= this.rainSpeeds[i] * step;
      if (arr[idx + 1] < 0.04) {
        arr[idx + 1] = 4.2;
      }
      if (arr[idx] > 3.4) {
        arr[idx] = -3.4;
      }
    }
    this.rainPosAttr.needsUpdate = true;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
