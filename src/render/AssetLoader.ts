import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type PbrTextureId = 'dirty_concrete' | 'rough_concrete' | 'rusty_metal_02';
export type HeroModelId = 'tape_deck' | 'relay_box' | 'dynamo_flashlight' | 'stalker_silhouette';

export interface PbrMaterialMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface LoadedAssets {
  textures: Partial<Record<PbrTextureId, PbrMaterialMaps>>;
  models: Partial<Record<HeroModelId, THREE.Group>>;
}

function resolveAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${normalizedBase}${cleanRel}`;
}

export class AssetLoader {
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly gltfLoader: GLTFLoader;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }

  public async loadAll(): Promise<LoadedAssets> {
    const textureIds: PbrTextureId[] = ['dirty_concrete', 'rough_concrete', 'rusty_metal_02'];
    const modelIds: HeroModelId[] = [
      'tape_deck',
      'relay_box',
      'dynamo_flashlight',
      'stalker_silhouette',
    ];

    const [texResults, modelResults] = await Promise.all([
      Promise.all(textureIds.map(async (id) => [id, await this.loadPbrSet(id)] as const)),
      Promise.all(modelIds.map(async (id) => [id, await this.loadGlb(id)] as const)),
    ]);

    const textures: Partial<Record<PbrTextureId, PbrMaterialMaps>> = {};
    for (const [id, maps] of texResults) {
      if (maps) {
        textures[id] = maps;
      }
    }

    const models: Partial<Record<HeroModelId, THREE.Group>> = {};
    for (const [id, group] of modelResults) {
      if (group) {
        models[id] = group;
      }
    }

    return { textures, models };
  }

  private async loadTexture(
    relativePath: string,
    colorSpace: THREE.ColorSpace,
    repeatX = 2,
    repeatY = 2,
  ): Promise<THREE.Texture | null> {
    try {
      const url = resolveAssetUrl(relativePath);
      const tex = await this.textureLoader.loadAsync(url);
      tex.colorSpace = colorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      this.disposables.push(tex);
      return tex;
    } catch {
      return null;
    }
  }

  private async loadPbrSet(id: PbrTextureId): Promise<PbrMaterialMaps | null> {
    const repeat = id === 'rusty_metal_02' ? 1 : 2;
    const [map, normalMap, roughnessMap] = await Promise.all([
      this.loadTexture(`assets/textures/${id}_diff.webp`, THREE.SRGBColorSpace, repeat, repeat),
      this.loadTexture(`assets/textures/${id}_nor_gl.webp`, THREE.NoColorSpace, repeat, repeat),
      this.loadTexture(`assets/textures/${id}_rough.webp`, THREE.NoColorSpace, repeat, repeat),
    ]);

    if (!map || !normalMap || !roughnessMap) {
      return null;
    }

    return { map, normalMap, roughnessMap };
  }

  private async loadGlb(id: HeroModelId): Promise<THREE.Group | null> {
    try {
      const url = resolveAssetUrl(`assets/models/${id}.glb`);
      const gltf = await this.gltfLoader.loadAsync(url);
      const root = gltf.scene;
      root.name = `hero_${id}`;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = true;
        }
      });
      return root;
    } catch {
      return null;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
