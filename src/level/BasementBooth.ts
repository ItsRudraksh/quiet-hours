import * as THREE from 'three/webgpu';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { LoadedAssets } from '../render/AssetLoader';
import { createBrutalistConcretePair, createLinoleumFloorPair } from '../render/ProceduralTextures';

export interface RoomCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type CrtState = 'baseline' | 'recording' | 'mic_live' | 'alert';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BasementBooth {
  public readonly group = new THREE.Group();
  public readonly doorknobPivot = new THREE.Group();
  public readonly width = 4.0;
  public readonly depth = 3.5;
  public readonly height = 2.6;

  private readonly crtCanvas: HTMLCanvasElement;
  private readonly crtCtx: CanvasRenderingContext2D;
  private readonly crtOverlayCanvas: HTMLCanvasElement;
  private readonly crtTexture: THREE.CanvasTexture;
  private readonly crtLight: THREE.PointLight;
  private readonly overheadLight: THREE.SpotLight;
  private readonly colliders: RoomCollider[] = [];

  private readonly doorGroup: THREE.Group;
  private readonly reelLeft: THREE.Mesh;
  private readonly reelRight: THREE.Mesh;
  private readonly tapeDeckLedMat: THREE.MeshStandardMaterial;
  private readonly tapeDeckWorldPos = new THREE.Vector3();
  private readonly doorWorldPos = new THREE.Vector3();

  private crtState: CrtState = 'baseline';
  private tapeDeckActive = false;
  private betrayalMode = false;
  private lastCrtDraw = -1;
  private lastElapsed = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(assets?: LoadedAssets) {
    this.group.name = 'basement_telemetry_booth';

    // CRT canvas texture (512x384 amber monochrome terminal)
    this.crtCanvas = document.createElement('canvas');
    this.crtCanvas.width = 512;
    this.crtCanvas.height = 384;
    const ctx = this.crtCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D canvas context for CRT monitor.');
    }
    this.crtCtx = ctx;
    this.crtTexture = new THREE.CanvasTexture(this.crtCanvas);
    this.crtTexture.colorSpace = THREE.SRGBColorSpace;
    this.crtTexture.minFilter = THREE.LinearFilter;
    this.crtTexture.magFilter = THREE.LinearFilter;
    this.disposables.push(this.crtTexture);

    // Pre-bake CRT vignette & scanlines once to avoid per-redraw gradient/rect allocations
    this.crtOverlayCanvas = document.createElement('canvas');
    this.crtOverlayCanvas.width = 512;
    this.crtOverlayCanvas.height = 384;
    const oCtx = this.crtOverlayCanvas.getContext('2d');
    if (oCtx) {
      const grad = oCtx.createRadialGradient(256, 192, 40, 256, 192, 512 * 0.65);
      grad.addColorStop(0, 'rgba(255, 156, 38, 0.14)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      oCtx.fillStyle = grad;
      oCtx.fillRect(0, 0, 512, 384);
      oCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let y = 0; y < 384; y += 4) {
        oCtx.fillRect(0, y, 512, 1);
      }
    }

    // Procedural lo-fi brutalist PBR textures (256x256 <= 512px)
    const {
      wallDiffuse,
      wallBump,
      floorDiffuse,
      floorBump,
      frostedTex,
      stairwellBackingTex,
    } = this.createProceduralTextures();

    const dirtyConcrete = assets?.textures.dirty_concrete;
    const roughConcrete = assets?.textures.rough_concrete;
    const rustyMetal = assets?.textures.rusty_metal_02;

    // Materials (shared to keep draw calls low and consistent)
    const wallMat = new THREE.MeshStandardMaterial({
      color: dirtyConcrete ? 0x7c8288 : 0x5c6268,
      map: dirtyConcrete?.map ?? wallDiffuse,
      normalMap: dirtyConcrete?.normalMap ?? null,
      roughnessMap: dirtyConcrete?.roughnessMap ?? null,
      bumpMap: dirtyConcrete ? null : wallBump,
      bumpScale: 0.028,
      roughness: 0.92,
      metalness: 0.04,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: roughConcrete ? 0x62666b : 0x45494e,
      map: roughConcrete?.map ?? floorDiffuse,
      normalMap: roughConcrete?.normalMap ?? null,
      roughnessMap: roughConcrete?.roughnessMap ?? null,
      bumpMap: roughConcrete ? null : floorBump,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.07,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x2d3035,
      roughness: 0.95,
      metalness: 0.02,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c1f,
      roughness: 0.72,
      metalness: 0.35,
    });
    const deskTopMat = new THREE.MeshStandardMaterial({
      color: 0x4b3a2b,
      roughness: 0.78,
      metalness: 0.05,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: rustyMetal ? 0x5b6066 : 0x2b3036,
      map: rustyMetal?.map ?? null,
      normalMap: rustyMetal?.normalMap ?? null,
      roughnessMap: rustyMetal?.roughnessMap ?? null,
      roughness: 0.48,
      metalness: 0.65,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x8e7242,
      roughness: 0.32,
      metalness: 0.88,
    });
    const crtBezelMat = new THREE.MeshStandardMaterial({
      color: 0x34312b,
      roughness: 0.62,
      metalness: 0.12,
    });
    const crtScreenMat = new THREE.MeshStandardMaterial({
      color: 0x050300,
      map: this.crtTexture,
      emissive: new THREE.Color(0xff9e2c),
      emissiveMap: this.crtTexture,
      emissiveIntensity: 1.35,
      roughness: 1.0,
      metalness: 0.0,
    });
    const frostedGlassMat = new THREE.MeshStandardMaterial({
      color: 0x9aa9b6,
      map: frostedTex,
      roughnessMap: frostedTex,
      emissive: new THREE.Color(0x283644),
      emissiveMap: frostedTex,
      emissiveIntensity: 0.42,
      roughness: 0.72,
      metalness: 0.04,
      transparent: true,
      opacity: 0.72,
    });
    const stairwellBackingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stairwellBackingTex,
      emissive: new THREE.Color(0x18222c),
      emissiveMap: stairwellBackingTex,
      emissiveIntensity: 0.45,
      roughness: 0.95,
      metalness: 0.0,
    });
    const reelMat = new THREE.MeshStandardMaterial({
      color: 0x747a82,
      roughness: 0.38,
      metalness: 0.72,
    });
    this.tapeDeckLedMat = new THREE.MeshStandardMaterial({
      color: 0x380808,
      emissive: new THREE.Color(0xff1e1e),
      emissiveIntensity: 0.08,
      roughness: 0.3,
      metalness: 0.1,
    });
    const fixtureEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xcbd8d6,
      emissive: new THREE.Color(0xb8ccc6),
      emissiveIntensity: 1.35,
      roughness: 0.3,
    });

    this.disposables.push(
      wallMat,
      floorMat,
      ceilingMat,
      trimMat,
      deskTopMat,
      steelMat,
      brassMat,
      crtBezelMat,
      crtScreenMat,
      frostedGlassMat,
      stairwellBackingMat,
      reelMat,
      this.tapeDeckLedMat,
      fixtureEmissiveMat,
    );

    const hw = this.width / 2;   // 2.0
    const hd = this.depth / 2;   // 1.75
    const h = this.height;       // 2.6

    // Helper to batch static box geometries by material so draw calls stay well under 40
    const wallGeos: THREE.BufferGeometry[] = [];
    const trimGeos: THREE.BufferGeometry[] = [];
    const steelShadowGeos: THREE.BufferGeometry[] = [];
    const steelStaticGeos: THREE.BufferGeometry[] = [];
    const pushBox = (
      target: THREE.BufferGeometry[],
      w: number,
      ht: number,
      d: number,
      x: number,
      y: number,
      z: number,
    ): void => {
      const geo = new THREE.BoxGeometry(w, ht, d);
      geo.translate(x, y, z);
      target.push(geo);
    };
    const buildMerged = (
      name: string,
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
      castShadow = false,
      receiveShadow = true,
    ): THREE.Mesh => {
      const merged = BufferGeometryUtils.mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) {
        throw new Error(`Failed to merge geometries for ${name}.`);
      }
      this.disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      return mesh;
    };

    // Helper for individual box meshes
    const makeBox = (
      name: string,
      w: number,
      ht: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      castShadow = false,
      receiveShadow = true,
    ): THREE.Mesh => {
      const geo = new THREE.BoxGeometry(w, ht, d);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.position.set(x, y, z);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      return mesh;
    };

    // 1. Room Shell (floor, ceiling, 4 merged walls)
    const floor = makeBox('floor', this.width, 0.1, this.depth, floorMat, 0, -0.05, 0, false, true);
    const ceiling = makeBox('ceiling', this.width, 0.1, this.depth, ceilingMat, 0, h + 0.05, 0, false, false);
    pushBox(wallGeos, this.width, h, 0.1, 0, h / 2, -hd - 0.05); // north
    pushBox(wallGeos, this.width, h, 0.1, 0, h / 2, hd + 0.05);  // south
    pushBox(wallGeos, 0.1, h, this.depth, -hw - 0.05, h / 2, 0); // west
    pushBox(wallGeos, 0.1, h, this.depth, hw + 0.05, h / 2, 0);  // east
    this.group.add(floor, ceiling, buildMerged('walls', wallGeos, wallMat, false, true));

    // Baseboard trim + door frame (merged into single trim mesh)
    pushBox(trimGeos, this.width, 0.12, 0.04, 0, 0.06, -hd + 0.02);
    pushBox(trimGeos, this.width, 0.12, 0.04, 0, 0.06, hd - 0.02);
    pushBox(trimGeos, 0.04, 0.12, this.depth, -hw + 0.02, 0.06, 0);
    pushBox(trimGeos, 0.04, 0.12, this.depth, hw - 0.02, 0.06, 0);

    // 2. Telemetry Desk (centered against North wall)
    const deskW = 1.7;
    const deskD = 0.72;
    const deskH = 0.76;
    const deskZ = -hd + deskD / 2 + 0.08;
    const deskGroup = new THREE.Group();
    deskGroup.name = 'telemetry_desk';

    deskGroup.add(
      makeBox('desk_top', deskW, 0.05, deskD, deskTopMat, 0, deskH - 0.025, deskZ, true, true),
    );
    pushBox(steelShadowGeos, 0.06, deskH - 0.05, 0.06, -deskW / 2 + 0.08, (deskH - 0.05) / 2, deskZ + deskD / 2 - 0.07);
    pushBox(steelShadowGeos, 0.06, deskH - 0.05, 0.06, deskW / 2 - 0.08, (deskH - 0.05) / 2, deskZ + deskD / 2 - 0.07);
    pushBox(steelShadowGeos, 0.06, deskH - 0.05, 0.06, -deskW / 2 + 0.08, (deskH - 0.05) / 2, deskZ - deskD / 2 + 0.07);
    pushBox(steelShadowGeos, 0.06, deskH - 0.05, 0.06, deskW / 2 - 0.08, (deskH - 0.05) / 2, deskZ - deskD / 2 + 0.07);
    pushBox(steelShadowGeos, deskW - 0.16, 0.28, 0.03, 0, deskH - 0.22, deskZ - deskD / 2 + 0.08);
    deskGroup.add(buildMerged('desk_frame', steelShadowGeos, steelMat, true, true));
    this.group.add(deskGroup);

    // Desk AABB collider
    this.colliders.push({
      minX: -deskW / 2,
      maxX: deskW / 2,
      minZ: deskZ - deskD / 2,
      maxZ: deskZ + deskD / 2,
    });

    // 3. Glowing Amber CRT Monitor on the desk
    const crtX = -0.05;
    const crtZ = deskZ - 0.08;
    const crtGroup = new THREE.Group();
    crtGroup.name = 'crt_monitor';
    crtGroup.position.set(crtX, deskH, crtZ);
    crtGroup.rotation.y = 0.06;

    const crtBase = makeBox('crt_base', 0.34, 0.04, 0.28, crtBezelMat, 0, 0.02, 0, true, true);
    const crtBody = makeBox('crt_chassis', 0.48, 0.4, 0.38, crtBezelMat, 0, 0.24, -0.04, true, true);
    const crtScreenGeo = new THREE.PlaneGeometry(0.4, 0.3);
    this.disposables.push(crtScreenGeo);
    const crtScreen = new THREE.Mesh(crtScreenGeo, crtScreenMat);
    crtScreen.name = 'crt_screen';
    crtScreen.position.set(0, 0.25, 0.151);

    // Simple terminal keyboard in front of monitor
    const keyboard = makeBox('keyboard', 0.44, 0.03, 0.16, steelMat, 0, 0.015, 0.28, true, true);

    crtGroup.add(crtBase, crtBody, crtScreen, keyboard);
    this.group.add(crtGroup);

    // 3b. Reel-to-Reel Tape Deck on the desk next to the CRT
    const deckX = 0.48;
    const deckZ = deskZ - 0.02;
    const tapeDeckGroup = new THREE.Group();
    tapeDeckGroup.name = 'tape_deck';
    tapeDeckGroup.position.set(deckX, deskH, deckZ);
    tapeDeckGroup.rotation.y = -0.14;

    const heroTapeDeck = assets?.models.tape_deck;
    if (heroTapeDeck) {
      const deckClone = heroTapeDeck.clone();
      deckClone.scale.setScalar(0.82);
      tapeDeckGroup.add(deckClone);
    } else {
      const deckGeos: THREE.BufferGeometry[] = [];
      pushBox(deckGeos, 0.34, 0.085, 0.24, 0, 0.0425, 0);          // chassis
      pushBox(deckGeos, 0.31, 0.012, 0.21, 0, 0.091, 0);           // top plate
      pushBox(deckGeos, 0.045, 0.018, 0.022, -0.09, 0.094, 0.085); // play/rec key
      pushBox(deckGeos, 0.045, 0.016, 0.022, -0.035, 0.093, 0.085);// stop key
      pushBox(deckGeos, 0.045, 0.016, 0.022, 0.02, 0.093, 0.085);  // rew key
      pushBox(deckGeos, 0.18, 0.006, 0.008, 0, 0.098, 0.055);     // tape head bridge
      tapeDeckGroup.add(buildMerged('tape_deck_chassis', deckGeos, steelMat, true, true));
    }

    const buildReel = (name: string, rx: number): THREE.Mesh => {
      const parts: THREE.BufferGeometry[] = [];
      const hub = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 14);
      const rim = new THREE.CylinderGeometry(0.068, 0.068, 0.006, 20);
      rim.translate(0, -0.006, 0);
      parts.push(hub, rim);
      for (let s = 0; s < 3; s += 1) {
        const spoke = new THREE.BoxGeometry(0.012, 0.01, 0.125);
        spoke.rotateY((s * Math.PI) / 3);
        spoke.translate(0, 0.003, 0);
        parts.push(spoke);
      }
      const merged = BufferGeometryUtils.mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      if (!merged) {
        throw new Error(`Failed to merge reel geometry for ${name}.`);
      }
      this.disposables.push(merged);
      const mesh = new THREE.Mesh(merged, reelMat);
      mesh.name = name;
      mesh.position.set(rx, 0.106, -0.025);
      mesh.castShadow = true;
      return mesh;
    };

    this.reelLeft = buildReel('tape_deck_reel_left', -0.082);
    this.reelRight = buildReel('tape_deck_reel_right', 0.082);

    const ledGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10);
    this.disposables.push(ledGeo);
    const tapeDeckLed = new THREE.Mesh(ledGeo, this.tapeDeckLedMat);
    tapeDeckLed.name = 'tape_deck_led';
    tapeDeckLed.position.set(0.11, 0.098, 0.082);

    tapeDeckGroup.add(this.reelLeft, this.reelRight, tapeDeckLed);
    this.group.add(tapeDeckGroup);
    this.tapeDeckWorldPos.set(deckX, deskH + 0.1, deckZ);

    // 4. Frosted-Glass Stairwell Door on East Wall (with separate pivoted doorknob)
    const doorZ = -0.25;
    const doorW = 0.94;
    const doorH = 2.1;
    const doorGroup = new THREE.Group();
    this.doorGroup = doorGroup;
    doorGroup.name = 'stairwell_door';
    doorGroup.position.set(hw, 0, doorZ);
    this.doorWorldPos.set(hw, 1.48, doorZ);

    // Outer steel door frame (merged into booth trim)
    pushBox(trimGeos, 0.08, doorH + 0.06, 0.07, hw - 0.03, (doorH + 0.06) / 2, doorZ - doorW / 2 - 0.035);
    pushBox(trimGeos, 0.08, doorH + 0.06, 0.07, hw - 0.03, (doorH + 0.06) / 2, doorZ + doorW / 2 + 0.035);
    pushBox(trimGeos, 0.08, 0.07, doorW + 0.14, hw - 0.03, doorH + 0.035, doorZ);
    this.group.add(buildMerged('room_trim_and_door_frame', trimGeos, trimMat, false, true));

    // Door leaf: lower solid steel + stiles around frosted glass upper window (merged)
    const leafX = -0.025;
    pushBox(steelStaticGeos, 0.05, 1.05, doorW, leafX, 0.525, 0);
    pushBox(steelStaticGeos, 0.05, 1.05, 0.16, leafX, 1.575, -doorW / 2 + 0.08);
    pushBox(steelStaticGeos, 0.05, 1.05, 0.16, leafX, 1.575, doorW / 2 - 0.08);
    pushBox(steelStaticGeos, 0.05, 0.18, doorW - 0.32, leafX, doorH - 0.09, 0);

    // Recessed stairwell void backing behind the frosted glass for parallax silhouette depth
    const backingGeo = new THREE.PlaneGeometry(doorW - 0.32, 0.87);
    backingGeo.rotateY(-Math.PI / 2);
    this.disposables.push(backingGeo);
    const stairwellBacking = new THREE.Mesh(backingGeo, stairwellBackingMat);
    stairwellBacking.name = 'door_stairwell_backing';
    stairwellBacking.position.set(-0.004, 1.485, 0);

    doorGroup.add(
      buildMerged('door_steel_leaf', steelStaticGeos, steelMat, false, true),
      stairwellBacking,
      makeBox('door_frosted_glass', 0.014, 0.87, doorW - 0.32, frostedGlassMat, -0.034, 1.485, 0, false, false),
    );

    // Backplate (escutcheon) on the latch side
    const latchZ = doorW / 2 - 0.11;
    const knobY = 0.98;
    const backplateGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.014, 16);
    backplateGeo.rotateZ(Math.PI / 2);
    this.disposables.push(backplateGeo);
    const backplate = new THREE.Mesh(backplateGeo, brassMat);
    backplate.name = 'doorknob_backplate';
    backplate.position.set(-0.055, knobY, latchZ);
    doorGroup.add(backplate);

    // Separate pivoted doorknob group (for future animated rattle/slow turn)
    this.doorknobPivot.name = 'doorknob_pivot';
    this.doorknobPivot.position.set(-0.062, knobY, latchZ);

    const spindleGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.055, 12);
    spindleGeo.rotateZ(Math.PI / 2);
    const knobGeo = new THREE.SphereGeometry(0.032, 18, 14);
    knobGeo.scale(0.82, 1, 1);
    this.disposables.push(spindleGeo, knobGeo);

    const spindleMesh = new THREE.Mesh(spindleGeo, brassMat);
    spindleMesh.name = 'doorknob_spindle';
    spindleMesh.position.set(-0.025, 0, 0);

    const knobMesh = new THREE.Mesh(knobGeo, brassMat);
    knobMesh.name = 'doorknob_mesh';
    knobMesh.position.set(-0.058, 0, 0);
    knobMesh.castShadow = true;

    this.doorknobPivot.add(spindleMesh, knobMesh);
    doorGroup.add(this.doorknobPivot);
    this.group.add(doorGroup);

    // 5. Overhead Ceiling Fluorescent Fixture
    const fixtureHousing = makeBox('ceiling_fixture_housing', 1.12, 0.06, 0.24, steelMat, 0, h - 0.03, -0.1, false, false);
    const fixtureTube = makeBox('ceiling_fixture_tube', 1.0, 0.025, 0.14, fixtureEmissiveMat, 0, h - 0.065, -0.1, false, false);
    this.group.add(fixtureHousing, fixtureTube);

    // 6. Lighting (balanced for readability + atmospheric dread, zero harsh flashes)
    const ambient = new THREE.HemisphereLight(0x526475, 0x1a1510, 0.52);
    this.group.add(ambient);

    this.overheadLight = new THREE.SpotLight(0xd4e2de, 8.5, 8.5, Math.PI * 0.52, 0.65, 1.5);
    this.overheadLight.position.set(0, h - 0.1, -0.1);
    this.overheadLight.target.position.set(0, 0, -0.15);
    this.overheadLight.castShadow = true;
    this.overheadLight.shadow.mapSize.set(1024, 1024);
    this.overheadLight.shadow.bias = -0.0005;
    this.overheadLight.shadow.normalBias = 0.02;
    this.group.add(this.overheadLight, this.overheadLight.target);

    // Warm amber bounce light from CRT monitor onto desk and booth
    this.crtLight = new THREE.PointLight(0xff9b38, 3.4, 4.2, 1.6);
    this.crtLight.position.set(crtX, deskH + 0.28, crtZ + 0.34);
    this.crtLight.castShadow = false;
    this.group.add(this.crtLight);

    // Subtle cool stairwell spill through the frosted glass door
    const stairwellSpill = new THREE.PointLight(0x6e8fae, 1.4, 3.2, 1.8);
    stairwellSpill.position.set(hw - 0.35, 1.48, doorZ);
    this.group.add(stairwellSpill);

    // Initial CRT frame render
    this.renderCrt(0);
  }

  public getColliders(): readonly RoomCollider[] {
    return this.colliders;
  }

  public getDoorWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.doorWorldPos);
  }

  public getTapeDeckWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.tapeDeckWorldPos);
  }

  public setTapeDeckActive(active: boolean): void {
    this.tapeDeckActive = active;
    this.tapeDeckLedMat.emissiveIntensity = active ? 2.4 : 0.08;
  }

  public setCrtState(state: CrtState): void {
    if (this.crtState !== state) {
      this.crtState = state;
      this.lastCrtDraw = -1;
    }
  }

  /**
   * 04:00 Safe-Room Betrayal: stairwell door stands ajar and booth lights dim.
   */
  public setBetrayalState(active: boolean): void {
    this.betrayalMode = active;
    if (active) {
      this.doorGroup.rotation.y = 0.24;
      this.doorGroup.position.x = this.width / 2 - 0.1;
    } else {
      this.doorGroup.rotation.y = 0;
      this.doorGroup.position.x = this.width / 2;
    }
  }

  public update(elapsed: number): void {
    const dt = Math.max(0, elapsed - this.lastElapsed);
    this.lastElapsed = elapsed;

    if (this.tapeDeckActive) {
      this.reelLeft.rotation.y -= dt * 2.6;
      this.reelRight.rotation.y -= dt * 3.1;
    }

    // Low-frequency phosphor breath (<< 3 Hz, WCAG 2.3.1 compliant)
    const breath = 0.96 + Math.sin(elapsed * 1.4) * 0.04;
    const dimScale = this.betrayalMode ? 0.28 : 1.0;
    this.crtLight.intensity = 3.4 * breath * dimScale;
    this.overheadLight.intensity =
      8.5 * (0.985 + Math.sin(elapsed * 0.7) * 0.015) * (this.betrayalMode ? 0.16 : 1.0);

    // Throttle CRT CanvasTexture updates to <= 15 Hz (10 Hz active waveform, 4 Hz idle)
    const interval = this.crtState === 'baseline' ? 0.25 : 0.1;
    if (elapsed - this.lastCrtDraw >= interval || this.lastCrtDraw < 0) {
      this.renderCrt(elapsed);
      this.lastCrtDraw = elapsed;
    }
  }

  private createProceduralTextures(): {
    wallDiffuse: THREE.CanvasTexture;
    wallBump: THREE.CanvasTexture;
    floorDiffuse: THREE.CanvasTexture;
    floorBump: THREE.CanvasTexture;
    frostedTex: THREE.CanvasTexture;
    stairwellBackingTex: THREE.CanvasTexture;
  } {
    const rand = mulberry32(14021984);

    const makeCanvasTex = (
      size: number,
      repeatX: number,
      repeatY: number,
      srgb: boolean,
      draw: (ctx: CanvasRenderingContext2D, s: number) => void,
    ): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const cx = c.getContext('2d');
      if (cx) draw(cx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      this.disposables.push(tex);
      return tex;
    };

    // Multi-octave poured brutalist concrete walls (replaces sinusoidal pattern) & worn floor
    const concretePair = createBrutalistConcretePair(this.disposables, {
      size: 256,
      repeatX: 2,
      repeatY: 1,
      seed: 14021984,
    });
    const wallDiffuse = concretePair.diffuse;
    const wallBump = concretePair.bump;

    const floorPair = createLinoleumFloorPair(this.disposables, {
      size: 256,
      repeatX: 3,
      repeatY: 3,
      seed: 441209,
    });
    const floorDiffuse = floorPair.diffuse;
    const floorBump = floorPair.bump;

    // Frosted / condensation grime texture (256x256, non-repeating)
    const frostedTex = makeCanvasTex(256, 1, 1, true, (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y += 1) {
        for (let x = 0; x < s; x += 1) {
          const i = (y * s + x) * 4;
          const edgeX = Math.abs(x / s - 0.5) * 2;
          const edgeY = Math.abs(y / s - 0.5) * 2;
          const vignette = Math.max(0, 1 - (edgeX * edgeX + edgeY * edgeY) * 0.45);
          const frost = 105 + (rand() - 0.5) * 48;
          const val = Math.max(24, Math.min(210, frost * vignette));
          d[i] = val * 0.82;
          d[i + 1] = val * 0.92;
          d[i + 2] = val;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      // Condensation drip streaks
      ctx.fillStyle = 'rgba(180, 200, 215, 0.12)';
      for (let k = 0; k < 24; k += 1) {
        const dx = Math.floor(rand() * s);
        const dy = Math.floor(rand() * (s * 0.5));
        const dh = 24 + Math.floor(rand() * 80);
        ctx.fillRect(dx, dy, 2, dh);
      }
    });
    frostedTex.wrapS = THREE.ClampToEdgeWrapping;
    frostedTex.wrapT = THREE.ClampToEdgeWrapping;

    // Dark stairwell void backing texture with subtle ambiguous vertical silhouette
    const stairwellBackingTex = makeCanvasTex(128, 1, 1, true, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#0d141c');
      grad.addColorStop(0.55, '#131d27');
      grad.addColorStop(1, '#070a0e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Subtle dark vertical stairwell frame / figure shadow
      ctx.fillStyle = 'rgba(3, 5, 8, 0.68)';
      ctx.fillRect(44, 34, 34, 94);
      ctx.beginPath();
      ctx.arc(61, 28, 13, 0, Math.PI * 2);
      ctx.fill();
    });
    stairwellBackingTex.wrapS = THREE.ClampToEdgeWrapping;
    stairwellBackingTex.wrapT = THREE.ClampToEdgeWrapping;

    return {
      wallDiffuse,
      wallBump,
      floorDiffuse,
      floorBump,
      frostedTex,
      stairwellBackingTex,
    };
  }

  private renderCrt(elapsed: number): void {
    const ctx = this.crtCtx;
    const w = this.crtCanvas.width;
    const h = this.crtCanvas.height;

    ctx.fillStyle = '#0d0701';
    ctx.fillRect(0, 0, w, h);

    // Frame border
    ctx.strokeStyle = this.crtState === 'alert' ? '#ff7b24' : '#ff9c26';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Header
    ctx.fillStyle = '#ffb34d';
    ctx.font = 'bold 20px Consolas, monospace';
    if (this.crtState === 'mic_live') {
      ctx.fillText('MIC 04B — LIVE', 30, 50);
    } else {
      ctx.fillText('BLOCK 14, MERCER ANNEX // B2', 30, 50);
    }

    ctx.strokeStyle = 'rgba(255, 156, 38, 0.55)';
    ctx.beginPath();
    ctx.moveTo(28, 64);
    ctx.lineTo(w - 28, 64);
    ctx.stroke();

    // Shift clock starting at 23:45:00
    const totalSec = Math.floor(elapsed);
    const secs = totalSec % 60;
    const mins = 45 + Math.floor(totalSec / 60);
    const hrs = (23 + Math.floor(mins / 60)) % 24;
    const mm = String(mins % 60).padStart(2, '0');
    const hh = String(hrs).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');

    ctx.font = '18px Consolas, monospace';
    ctx.fillStyle = '#ff9c26';
    ctx.fillText(`SHIFT CLOCK:  ${hh}:${mm}:${ss}`, 30, 102);

    if (this.crtState === 'mic_live') {
      ctx.fillStyle = '#ffd08a';
      ctx.fillText('INPUT GAIN :  +18.0 dB  [OPEN]', 30, 134);
      ctx.fillStyle = '#e08924';
      ctx.fillText('CARRIER    :  -42.0 dB  [FLOOR]', 30, 174);
      ctx.fillText('SOURCE     :  STAIRWELL B2-E', 30, 206);
    } else if (this.crtState === 'alert') {
      // <= 1.5 Hz WCAG 2.3.1 compliant amber alert pulse
      const alertOn = Math.floor(elapsed * 1.5) % 2 === 0;
      if (alertOn) {
        ctx.fillStyle = 'rgba(255, 140, 26, 0.22)';
        ctx.fillRect(26, 152, w - 52, 74);
      }
      ctx.fillStyle = alertOn ? '#ffd9a0' : '#ff9c26';
      ctx.font = 'bold 17px Consolas, monospace';
      ctx.fillText('RELAY 4B PHASE DRIFT —', 36, 182);
      ctx.fillText('BREAKER TRIP IN 01:30', 36, 210);
    } else {
      ctx.fillText('BOOTH TEMP :  14.2 C   [NOMINAL]', 30, 134);
      const lines = [
        'B2  BOOTH LOCK    : ENGAGED',
        'FL1 LOBBY DOOR    : CLOSED',
        'FL2 WARD EAST     : QUIET',
        this.crtState === 'recording'
          ? 'TAPE DECK 01      : [REC / LOGGING]'
          : 'FL3 SERV CORRIDOR : QUIET',
        'FL4 STAIRWELL B   : -- SIGNAL DRIFT --',
      ];
      lines.forEach((line, idx) => {
        ctx.fillStyle = idx === 4 || (this.crtState === 'recording' && idx === 3)
          ? '#ffd08a'
          : '#e08924';
        ctx.fillText(line, 30, 182 + idx * 28);
      });
    }

    // Oscilloscope waveform bar at bottom
    const waveY = 326;
    ctx.strokeStyle = this.crtState === 'mic_live' ? '#ffd08a' : '#ffaa3d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 30; x <= w - 30; x += 5) {
      const u = (x - 30) * 0.045;
      let amp = 0;
      if (this.crtState === 'recording') {
        // Speech cadence envelope
        const env = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 4.2 + u * 0.25));
        amp = (Math.sin(u * 2.1 + elapsed * 14) * 14 + Math.sin(u * 4.7 - elapsed * 9) * 7) * env;
      } else if (this.crtState === 'mic_live') {
        // Spiking slow-breath waveform
        const breathEnv = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.8), 2);
        const spike = Math.sin(u * 3.4 + elapsed * 11) * 18 * breathEnv;
        amp = spike + Math.sin(u * 7.1 + elapsed * 19) * 4 * breathEnv;
      } else {
        const t = u + elapsed * 1.1;
        amp = Math.sin(t) * 6 + Math.sin(t * 2.3) * 2.5;
      }
      if (x === 30) ctx.moveTo(x, waveY + amp);
      else ctx.lineTo(x, waveY + amp);
    }
    ctx.stroke();

    // Pre-baked vignette & scanlines
    ctx.drawImage(this.crtOverlayCanvas, 0, 0);

    // Cursor blink at 1 Hz (safe)
    if (Math.floor(elapsed) % 2 === 0) {
      ctx.fillStyle = '#ffb34d';
      ctx.fillRect(30, 348, 12, 14);
    }

    this.crtTexture.needsUpdate = true;
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
