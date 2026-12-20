import * as THREE from 'three/webgpu';

/**
 * Uncanny, elongated dark silhouette rig for the Floor 4 Stalker.
 * Brutalist low-poly mannequin proportions with asymmetric head-tilt and slow
 * dragging stride. No glowing eyes; readable only at the edge of the flashlight
 * cone or doorway shadow.
 */
export class StalkerVisual {
  public readonly group = new THREE.Group();

  private readonly torsoPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();

  private glbRoot: THREE.Group | null = null;
  private glbTorso: THREE.Object3D | null = null;
  private glbHead: THREE.Object3D | null = null;
  private glbHeadBaseRot = new THREE.Euler();

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private stridePhase = 0;

  constructor() {
    this.group.name = 'stalker_silhouette';

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e11,
      roughness: 0.94,
      metalness: 0.06,
    });
    this.disposables.push(bodyMat);

    const makePart = (w: number, h: number, d: number): THREE.Mesh => {
      const geo = new THREE.BoxGeometry(w, h, d);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, bodyMat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Pelvis / hip root at y = 1.04m
    this.torsoPivot.position.set(0, 1.04, 0);
    this.group.add(this.torsoPivot);

    // Narrow elongated ribcage & hunched shoulders
    const pelvis = makePart(0.30, 0.18, 0.20);
    pelvis.position.set(0, 0.04, 0);
    this.torsoPivot.add(pelvis);

    const chest = makePart(0.38, 0.72, 0.21);
    chest.position.set(0, 0.46, 0.02);
    chest.rotation.x = 0.09;
    this.torsoPivot.add(chest);

    const shoulders = makePart(0.50, 0.14, 0.22);
    shoulders.position.set(0, 0.78, 0.04);
    shoulders.rotation.z = -0.04; // subtle asymmetric shoulder drop
    this.torsoPivot.add(shoulders);

    // Elongated neck + tilted featureless head (NO glowing eyes)
    this.headPivot.position.set(0, 0.86, 0.06);
    this.headPivot.rotation.set(0.12, -0.08, 0.26); // uncanny asymmetric head-tilt
    this.torsoPivot.add(this.headPivot);

    const neck = makePart(0.11, 0.16, 0.11);
    neck.position.set(0, 0.07, 0);
    this.headPivot.add(neck);

    const head = makePart(0.21, 0.29, 0.22);
    head.position.set(0, 0.25, 0.02);
    this.headPivot.add(head);

    // Long hanging arms (right arm slightly longer for uncanny silhouette)
    this.leftArmPivot.position.set(-0.27, 0.78, 0.03);
    this.torsoPivot.add(this.leftArmPivot);
    const leftArm = makePart(0.10, 0.88, 0.11);
    leftArm.position.set(0, -0.44, 0);
    this.leftArmPivot.add(leftArm);

    this.rightArmPivot.position.set(0.27, 0.76, 0.03);
    this.torsoPivot.add(this.rightArmPivot);
    const rightArm = makePart(0.10, 0.98, 0.11);
    rightArm.position.set(0, -0.49, 0);
    this.rightArmPivot.add(rightArm);

    // Elongated legs
    this.leftLegPivot.position.set(-0.11, 1.04, 0);
    this.group.add(this.leftLegPivot);
    const leftLeg = makePart(0.13, 1.04, 0.14);
    leftLeg.position.set(0, -0.52, 0);
    this.leftLegPivot.add(leftLeg);

    this.rightLegPivot.position.set(0.11, 1.04, 0);
    this.group.add(this.rightLegPivot);
    const rightLeg = makePart(0.13, 1.04, 0.14);
    rightLeg.position.set(0, -0.52, 0);
    this.rightLegPivot.add(rightLeg);
  }

  /**
   * Mounts the Blender-authored `stalker_silhouette.glb` model, keeping the
   * procedural rig as a graceful fallback if the GLB failed to load.
   */
  public attachModel(model: THREE.Group): void {
    if (this.glbRoot) return;
    this.torsoPivot.visible = false;
    this.leftLegPivot.visible = false;
    this.rightLegPivot.visible = false;

    this.glbRoot = model;
    this.glbTorso = model.getObjectByName('StalkerTorso') ?? null;
    this.glbHead = model.getObjectByName('StalkerHead') ?? null;
    if (this.glbHead) {
      this.glbHead.rotation.set(0.12, -0.06, 0.24);
      this.glbHeadBaseRot.copy(this.glbHead.rotation);
    }
    this.group.add(model);
  }

  public update(dt: number, moveSpeed: number, elapsed: number, hunting: boolean): void {
    if (this.glbRoot) {
      if (moveSpeed > 0.08) {
        this.stridePhase += dt * (moveSpeed * 2.25);
        const bob = Math.abs(Math.sin(this.stridePhase * 0.5)) * 0.045;
        this.glbRoot.position.y = -bob;
        this.glbRoot.rotation.z = Math.sin(this.stridePhase) * 0.032;
      } else {
        const relax = Math.min(1, dt * 6);
        this.glbRoot.position.y *= 1 - relax;
        this.glbRoot.rotation.z *= 1 - relax;
      }

      if (this.glbTorso) {
        const breath = Math.sin(elapsed * 1.55);
        this.glbTorso.scale.set(
          1 + breath * 0.018,
          1 + breath * 0.012,
          1 + breath * 0.022,
        );
      }

      if (this.glbHead) {
        const tilt = hunting
          ? Math.sin(elapsed * 5.2) * 0.075
          : Math.sin(elapsed * 0.95) * 0.04;
        const nod = hunting ? Math.sin(elapsed * 3.4) * 0.05 : 0;
        this.glbHead.rotation.z = this.glbHeadBaseRot.z + tilt;
        this.glbHead.rotation.x = this.glbHeadBaseRot.x + nod;
      }
      return;
    }

    if (moveSpeed > 0.08) {
      this.stridePhase += dt * (moveSpeed * 2.25);
      const swing = Math.sin(this.stridePhase);
      // Asymmetric dragging stride: right leg lags behind
      this.leftLegPivot.rotation.x = swing * 0.42;
      this.rightLegPivot.rotation.x = -swing * 0.28 - 0.08;
      this.leftArmPivot.rotation.x = -swing * 0.24;
      this.rightArmPivot.rotation.x = swing * 0.16 + 0.1;

      const limpDip = Math.abs(Math.sin(this.stridePhase * 0.5)) * 0.05;
      this.torsoPivot.position.y = 1.04 - limpDip;
      this.torsoPivot.rotation.z = Math.sin(this.stridePhase) * 0.04;
    } else {
      const relax = Math.min(1, dt * 6);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      this.torsoPivot.position.y = 1.04 + Math.sin(elapsed * 1.4) * 0.012;
      this.torsoPivot.rotation.z *= 1 - relax;
    }

    // Subtle restless head-tilt twitch when hunting or listening
    const twitch = hunting
      ? Math.sin(elapsed * 5.2) * 0.05
      : Math.sin(elapsed * 0.9) * 0.03;
    this.headPivot.rotation.z = 0.26 + twitch;
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
