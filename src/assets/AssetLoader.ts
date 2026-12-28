import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { VehicleAssetEntry } from './AssetRegistry';

export interface LoadedVehicleRig {
  root: THREE.Group;
  wheels: {
    fl: THREE.Object3D | null;
    fr: THREE.Object3D | null;
    rl: THREE.Object3D | null;
    rr: THREE.Object3D | null;
  };
  steeringWheel: THREE.Object3D | null;
}

/**
 * Reusable GLB/glTF, HDRI, and Texture asset loader with caching,
 * bounding-box normalization, PBR clearcoat enhancement, and safe fallbacks.
 */
export class AssetLoader {
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;
  private readonly hdrLoader: HDRLoader;
  private readonly modelCache = new Map<string, GLTF>();
  private readonly textureCache = new Map<string, THREE.Texture>();

  constructor(dracoDecoderPath?: string) {
    this.gltfLoader = new GLTFLoader();
    if (dracoDecoderPath) {
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(dracoDecoderPath);
      this.gltfLoader.setDRACOLoader(dracoLoader);
    }
    this.textureLoader = new THREE.TextureLoader();
    this.hdrLoader = new HDRLoader();
  }

  public async loadGLTF(url: string): Promise<GLTF> {
    const cached = this.modelCache.get(url);
    if (cached) return cached;

    const gltf = await new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject);
    });
    this.modelCache.set(url, gltf);
    return gltf;
  }

  public async loadTexture(url: string, isColorMap = true): Promise<THREE.Texture> {
    const cached = this.textureCache.get(url);
    if (cached) return cached;

    const tex = await new Promise<THREE.Texture>((resolve, reject) => {
      this.textureLoader.load(url, resolve, undefined, reject);
    });
    if (isColorMap) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.textureCache.set(url, tex);
    return tex;
  }

  public async loadHDRI(url: string): Promise<THREE.Texture> {
    const tex = await new Promise<THREE.Texture>((resolve, reject) => {
      this.hdrLoader.load(url, resolve, undefined, reject);
    });
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return tex;
  }

  /**
   * Loads a registered vehicle GLB, normalizes its scale to `entry.targetLengthMeters`,
   * aligns its bottom-center to local origin (0,0,0), enables shadows, and locates wheel nodes.
   */
  public async loadVehicleModel(entry: VehicleAssetEntry): Promise<LoadedVehicleRig | null> {
    if (!entry.modelUrl) return null;

    try {
      const gltf = await this.loadGLTF(entry.modelUrl);
      const sceneClone = gltf.scene.clone(true);

      const box = new THREE.Box3().setFromObject(sceneClone);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      // Normalize to target chassis length along Z
      const currentLength = Math.max(size.z, size.x, 0.001);
      const scale = entry.targetLengthMeters / currentLength;
      sceneClone.scale.setScalar(scale);

      // Re-measure after scaling and ground bottom-center at (0, 0, 0)
      sceneClone.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(sceneClone);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      sceneClone.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

      sceneClone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      const root = new THREE.Group();
      root.add(sceneClone);

      return {
        root,
        wheels: {
          fl: sceneClone.getObjectByName(entry.wheelNodeNames.fl) ?? null,
          fr: sceneClone.getObjectByName(entry.wheelNodeNames.fr) ?? null,
          rl: sceneClone.getObjectByName(entry.wheelNodeNames.rl) ?? null,
          rr: sceneClone.getObjectByName(entry.wheelNodeNames.rr) ?? null,
        },
        steeringWheel: entry.steeringWheelNodeName
          ? sceneClone.getObjectByName(entry.steeringWheelNodeName) ?? null
          : null,
      };
    } catch (err) {
      console.warn(`[AssetLoader] Falling back to procedural model for ${entry.id}:`, err);
      return null;
    }
  }

  public dispose(): void {
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    this.modelCache.clear();
  }
}
