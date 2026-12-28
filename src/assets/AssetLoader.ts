import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {
  findLocalAmbientCGMaterial,
  type LocalAmbientCGMaterialEntry,
  type VehicleAssetEntry,
} from './AssetRegistry';
import { validateGLBBuffer, type VehicleRigMode } from './glbInspector';

export interface LoadedVehicleRig {
  root: THREE.Group;
  rigMode: VehicleRigMode;
  wheels: {
    fl: THREE.Object3D | null;
    fr: THREE.Object3D | null;
    rl: THREE.Object3D | null;
    rr: THREE.Object3D | null;
  };
  steeringWheel: THREE.Object3D | null;
  lengthMeters: number;
  widthMeters: number;
  dispose: () => void;
}

export interface LoadedPBRMaterialSet {
  id: string;
  title: string;
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture | null;
  bumpMap: THREE.Texture;
  dispose: () => void;
}

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  url: string;
}

const MAX_CACHED_MODELS = 6;
const MAX_CACHED_HDRIS = 2;

export function disposeObjectSubtree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      materials.add(mat);
      for (const value of Object.values(mat as unknown as Record<string, unknown>)) {
        if (value && (value as THREE.Texture).isTexture) {
          textures.add(value as THREE.Texture);
        }
      }
    }
  });

  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}

/**
 * Splits a joined mesh into a body mesh + 4 corner wheel meshes when 4 disconnected corner wheel
 * triangle islands were detected by GLB inspection.
 */
function splitSingleMeshIntoWheels(
  mesh: THREE.Mesh,
  rawMin: [number, number, number],
  rawMax: [number, number, number],
  rawSize: [number, number, number],
): {
  bodyMesh: THREE.Mesh;
  wheels: { fl: THREE.Mesh; fr: THREE.Mesh; rl: THREE.Mesh; rr: THREE.Mesh };
} | null {
  const geo = mesh.geometry as THREE.BufferGeometry;
  const posAttr = geo.getAttribute('position');
  const idxAttr = geo.getIndex();
  if (!posAttr || !idxAttr) return null;

  const vertCount = posAttr.count;
  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const posMap = new Map<string, number>();
  for (let i = 0; i < vertCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * 1000)},${Math.round(posAttr.getY(i) * 1000)},${Math.round(posAttr.getZ(i) * 1000)}`;
    const prev = posMap.get(key);
    if (prev !== undefined) union(i, prev);
    else posMap.set(key, i);
  }

  for (let t = 0; t + 2 < idxAttr.count; t += 3) {
    const a = idxAttr.getX(t);
    const b = idxAttr.getX(t + 1);
    const c = idxAttr.getX(t + 2);
    union(a, b);
    union(b, c);
  }

  const centerX = (rawMin[0] + rawMax[0]) * 0.5;
  const centerY = (rawMin[1] + rawMax[1]) * 0.5;
  const centerZ = (rawMin[2] + rawMax[2]) * 0.5;

  interface IslandBox {
    verts: number;
    min: [number, number, number];
    max: [number, number, number];
    tris: number[];
  }
  const islands = new Map<number, IslandBox>();
  for (let t = 0; t + 2 < idxAttr.count; t += 3) {
    const a = idxAttr.getX(t);
    const b = idxAttr.getX(t + 1);
    const c = idxAttr.getX(t + 2);
    const root = find(a);
    let box = islands.get(root);
    if (!box) {
      box = {
        verts: 0,
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
        tris: [],
      };
      islands.set(root, box);
    }
    box.tris.push(a, b, c);
    for (const vi of [a, b, c]) {
      const vx = posAttr.getX(vi);
      const vy = posAttr.getY(vi);
      const vz = posAttr.getZ(vi);
      box.min[0] = Math.min(box.min[0], vx);
      box.min[1] = Math.min(box.min[1], vy);
      box.min[2] = Math.min(box.min[2], vz);
      box.max[0] = Math.max(box.max[0], vx);
      box.max[1] = Math.max(box.max[1], vy);
      box.max[2] = Math.max(box.max[2], vz);
    }
  }

  const rootVertCount = new Map<number, number>();
  for (let i = 0; i < vertCount; i++) {
    const r = find(i);
    rootVertCount.set(r, (rootVertCount.get(r) ?? 0) + 1);
  }

  const wheelRoots = new Map<'fl' | 'fr' | 'rl' | 'rr', number>();
  for (const [root, st] of islands.entries()) {
    const verts = rootVertCount.get(root) ?? 0;
    const sx = st.max[0] - st.min[0];
    const sy = st.max[1] - st.min[1];
    const sz = st.max[2] - st.min[2];
    const cx = (st.min[0] + st.max[0]) * 0.5;
    const cy = (st.min[1] + st.max[1]) * 0.5;
    const cz = (st.min[2] + st.max[2]) * 0.5;

    const isCircularYZ =
      sy > rawSize[1] * 0.25 && sz > rawSize[2] * 0.1 && Math.abs(sy - sz) < sy * 0.2;
    const isNarrowTire = sx > 0.04 && sx < rawSize[0] * 0.32;
    const isLowerCorner =
      cy < centerY &&
      Math.abs(cx - centerX) > rawSize[0] * 0.22 &&
      Math.abs(cz - centerZ) > rawSize[2] * 0.16;
    const notMainBody = sz < rawSize[2] * 0.5;

    if (verts >= 80 && isCircularYZ && isNarrowTire && isLowerCorner && notMainBody) {
      const corner: 'fl' | 'fr' | 'rl' | 'rr' =
        cz > centerZ ? (cx > centerX ? 'fl' : 'fr') : cx > centerX ? 'rl' : 'rr';
      if (!wheelRoots.has(corner)) {
        wheelRoots.set(corner, root);
      }
    }
  }

  if (wheelRoots.size !== 4) return null;

  const wheelRootSet = new Set(wheelRoots.values());
  const bodyTris: number[] = [];
  for (const [root, st] of islands.entries()) {
    if (!wheelRootSet.has(root)) {
      for (let i = 0; i < st.tris.length; i++) {
        bodyTris.push(st.tris[i]);
      }
    }
  }

  const buildSubMesh = (tris: number[], pivotCenter: [number, number, number] | null, name: string): THREE.Mesh => {
    const subGeo = new THREE.BufferGeometry();
    const remap = new Map<number, number>();
    const newIndices: number[] = [];
    const oldList: number[] = [];

    for (const oldIdx of tris) {
      let mapped = remap.get(oldIdx);
      if (mapped === undefined) {
        mapped = oldList.length;
        remap.set(oldIdx, mapped);
        oldList.push(oldIdx);
      }
      newIndices.push(mapped);
    }

    for (const attrName of Object.keys(geo.attributes)) {
      const src = geo.getAttribute(attrName);
      const itemSize = src.itemSize;
      const arr = new Float32Array(oldList.length * itemSize);
      for (let i = 0; i < oldList.length; i++) {
        const oi = oldList[i];
        const base = i * itemSize;
        if (attrName === 'position' && pivotCenter) {
          arr[base] = src.getX(oi) - pivotCenter[0];
          arr[base + 1] = src.getY(oi) - pivotCenter[1];
          arr[base + 2] = src.getZ(oi) - pivotCenter[2];
        } else {
          arr[base] = src.getX(oi);
          if (itemSize > 1) arr[base + 1] = src.getY(oi);
          if (itemSize > 2) arr[base + 2] = src.getZ(oi);
          if (itemSize > 3) arr[base + 3] = src.getW(oi);
        }
      }
      subGeo.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
    }
    subGeo.setIndex(newIndices);
    subGeo.computeBoundingBox();
    subGeo.computeBoundingSphere();

    // The split parts no longer share the source mesh's material instance:
    // clearcoat changes on the chassis must not mutate or dispose the tyre finish.
    const material = Array.isArray(mesh.material)
      ? mesh.material.map((entry) => entry.clone())
      : mesh.material.clone();
    const m = new THREE.Mesh(subGeo, material);
    m.name = name;
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.visible = mesh.visible;
    m.renderOrder = mesh.renderOrder;
    m.frustumCulled = mesh.frustumCulled;
    m.layers.mask = mesh.layers.mask;
    m.rotation.order = mesh.rotation.order;
    m.quaternion.copy(mesh.quaternion);
    m.scale.copy(mesh.scale);

    // Recreate the original mesh transform while moving each extracted wheel
    // geometry's origin to its hub. The hub offset must be rotated and scaled
    // by the original mesh transform before it is added to the object position.
    m.position.copy(mesh.position);
    if (pivotCenter) {
      const hubOffset = new THREE.Vector3(...pivotCenter)
        .multiply(mesh.scale)
        .applyQuaternion(mesh.quaternion);
      m.position.add(hubOffset);
    }
    m.updateMatrix();
    return m;
  };

  const bodyMesh = buildSubMesh(bodyTris, null, 'ChassisBody');
  const buildCorner = (corner: 'fl' | 'fr' | 'rl' | 'rr', nodeName: string): THREE.Mesh => {
    const root = wheelRoots.get(corner)!;
    const st = islands.get(root)!;
    const c: [number, number, number] = [
      (st.min[0] + st.max[0]) * 0.5,
      (st.min[1] + st.max[1]) * 0.5,
      (st.min[2] + st.max[2]) * 0.5,
    ];
    return buildSubMesh(st.tris, c, nodeName);
  };

  return {
    bodyMesh,
    wheels: {
      fl: buildCorner('fl', 'Wheel_FL'),
      fr: buildCorner('fr', 'Wheel_FR'),
      rl: buildCorner('rl', 'Wheel_RL'),
      rr: buildCorner('rr', 'Wheel_RR'),
    },
  };
}

function applySelectiveAutomotiveClearcoat(root: THREE.Object3D, isSoftwareGl: boolean): void {
  if (isSoftwareGl) return;

  const excludedName = /(wheel|tire|tyre|rubber|glass|window|carbon|fabric|cloth|seat)/i;
  const bodyName = /(paint|body|chassis|exterior|livery|shell)/i;

  const enhanceMaterial = (source: THREE.Material, meshName: string): THREE.Material => {
    const materialName = source.name || '';
    if (excludedName.test(meshName) || excludedName.test(materialName)) return source;

    const standard = source as THREE.MeshStandardMaterial;
    if (!standard.isMeshStandardMaterial) return source;

    const isExplicitPaint = bodyName.test(meshName) || bodyName.test(materialName);
    const isPhysical = (standard as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
    const physical = isPhysical
      ? standard.clone() as THREE.MeshPhysicalMaterial
      : new THREE.MeshPhysicalMaterial({
          name: standard.name,
          color: standard.color.clone(),
          map: standard.map,
          lightMap: standard.lightMap,
          lightMapIntensity: standard.lightMapIntensity,
          aoMap: standard.aoMap,
          aoMapIntensity: standard.aoMapIntensity,
          emissive: standard.emissive.clone(),
          emissiveMap: standard.emissiveMap,
          emissiveIntensity: standard.emissiveIntensity,
          bumpMap: standard.bumpMap,
          bumpScale: standard.bumpScale,
          normalMap: standard.normalMap,
          normalMapType: standard.normalMapType,
          normalScale: standard.normalScale.clone(),
          displacementMap: standard.displacementMap,
          displacementScale: standard.displacementScale,
          displacementBias: standard.displacementBias,
          roughnessMap: standard.roughnessMap,
          metalnessMap: standard.metalnessMap,
          roughness: standard.roughness,
          metalness: standard.metalness,
          alphaMap: standard.alphaMap,
          alphaTest: standard.alphaTest,
          transparent: standard.transparent,
          opacity: standard.opacity,
          side: standard.side,
          depthWrite: standard.depthWrite,
          depthTest: standard.depthTest,
          vertexColors: standard.vertexColors,
          flatShading: standard.flatShading,
          wireframe: standard.wireframe,
          envMap: standard.envMap,
          envMapIntensity: standard.envMapIntensity,
          fog: standard.fog,
          dithering: standard.dithering,
          blending: standard.blending,
          toneMapped: standard.toneMapped,
          polygonOffset: standard.polygonOffset,
          polygonOffsetFactor: standard.polygonOffsetFactor,
          polygonOffsetUnits: standard.polygonOffsetUnits,
        });

    // Keep the authored roughness and metalness maps. Clearcoat adds a
    // controlled automotive reflection layer without turning rubber, glass,
    // or all base surfaces into unrealistically polished paint.
    physical.clearcoat = Math.max(
      (physical as THREE.MeshPhysicalMaterial).clearcoat ?? 0,
      isExplicitPaint ? 0.62 : 0.28,
    );
    physical.clearcoatRoughness = isExplicitPaint ? 0.14 : 0.24;
    physical.envMapIntensity = Math.max(physical.envMapIntensity ?? 0.8, 0.9);
    source.dispose();
    return physical;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((material) => enhanceMaterial(material, mesh.name));
    } else {
      mesh.material = enhanceMaterial(mesh.material, mesh.name);
    }
  });
}

export class AssetLoader {
  private readonly loadingManager: THREE.LoadingManager;
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;
  private readonly hdrLoader: HDRLoader;
  private maxAnisotropy: number;

  private readonly modelCache = new Map<string, GLTF>();
  private readonly pbrCache = new Map<string, Promise<LoadedPBRMaterialSet>>();
  private readonly hdriCache = new Map<string, THREE.Texture>();
  private readonly activeAbortControllers = new Set<AbortController>();
  private progressListener?: (progress: AssetLoadProgress) => void;
  private disposed = false;

  constructor(maxAnisotropy = 4, dracoDecoderPath?: string) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.loadingManager = new THREE.LoadingManager();
    this.loadingManager.onProgress = (url, loaded, total) => {
      this.progressListener?.({ url, loaded, total });
    };

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    if (dracoDecoderPath) {
      const dracoLoader = new DRACOLoader(this.loadingManager);
      dracoLoader.setDecoderPath(dracoDecoderPath);
      this.gltfLoader.setDRACOLoader(dracoLoader);
    }
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
    this.hdrLoader = new HDRLoader(this.loadingManager);
  }

  public setProgressListener(cb: (progress: AssetLoadProgress) => void): void {
    this.progressListener = cb;
  }

  /** Apply a graphics-quality anisotropy tier to existing and future PBR maps. */
  public setMaxAnisotropy(value: number): void {
    this.maxAnisotropy = Math.max(1, Math.floor(value));
    this.pbrCache.forEach((promise) => {
      void promise.then((set) => {
        for (const texture of [set.map, set.normalMap, set.roughnessMap, set.aoMap, set.bumpMap]) {
          if (texture) texture.anisotropy = this.maxAnisotropy;
        }
      }).catch(() => undefined);
    });
  }

  public createAbortController(): AbortController {
    const ctrl = new AbortController();
    this.activeAbortControllers.add(ctrl);
    return ctrl;
  }

  public releaseAbortController(ctrl: AbortController): void {
    this.activeAbortControllers.delete(ctrl);
  }

  private evictOldestIfNeeded<K, V>(cache: Map<K, V>, maxEntries: number, onEvict: (v: V) => void): void {
    while (cache.size >= maxEntries) {
      const firstKey = cache.keys().next().value;
      if (firstKey === undefined) break;
      const val = cache.get(firstKey);
      cache.delete(firstKey);
      if (val !== undefined) onEvict(val);
    }
  }

  public async loadGLTFValidated(
    url: string,
    signal?: AbortSignal,
  ): Promise<{ gltf: GLTF; validation: ReturnType<typeof validateGLBBuffer> }> {
    if (this.disposed || signal?.aborted) {
      throw new DOMException(`Cancelled loading ${url}`, 'AbortError');
    }

    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch GLB at ${url} (HTTP ${res.status}). Expected local Mint GLB file.`);
    }
    const buf = await res.arrayBuffer();
    if (this.disposed || signal?.aborted) {
      throw new DOMException(`Cancelled loading ${url}`, 'AbortError');
    }

    const validation = validateGLBBuffer(buf);
    if (!validation.valid) {
      throw new Error(`Invalid GLB file at ${url}: ${validation.error}`);
    }

    const cached = this.modelCache.get(url);
    if (cached) {
      return { gltf: cached, validation };
    }

    const gltf = await new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.parse(
        buf,
        url.slice(0, url.lastIndexOf('/') + 1),
        (parsed) => resolve(parsed),
        (err) => reject(new Error(`Failed to parse GLB ${url}: ${String(err)}`)),
      );
    });

    if (this.disposed || signal?.aborted) {
      disposeObjectSubtree(gltf.scene);
      throw new DOMException(`Cancelled loading ${url}`, 'AbortError');
    }

    this.evictOldestIfNeeded(this.modelCache, MAX_CACHED_MODELS, (old) => {
      disposeObjectSubtree(old.scene);
    });
    this.modelCache.set(url, gltf);
    return { gltf, validation };
  }

  public async loadVehicleModel(
    entry: VehicleAssetEntry,
    signal?: AbortSignal,
    isSoftwareGl = false,
  ): Promise<LoadedVehicleRig | null> {
    if (!entry.modelUrl || this.disposed) return null;

    try {
      const { gltf, validation } = await this.loadGLTFValidated(entry.modelUrl, signal);
      if (this.disposed || signal?.aborted) return null;

      const sceneClone = gltf.scene.clone(true);
      sceneClone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (mesh.geometry) {
            mesh.geometry = mesh.geometry.clone();
          }
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => m.clone());
          } else if (mesh.material) {
            mesh.material = mesh.material.clone();
          }
        }
      });

      const namedFl = sceneClone.getObjectByName(entry.wheelNodeNames.fl) ?? null;
      const namedFr = sceneClone.getObjectByName(entry.wheelNodeNames.fr) ?? null;
      const namedRl = sceneClone.getObjectByName(entry.wheelNodeNames.rl) ?? null;
      const namedRr = sceneClone.getObjectByName(entry.wheelNodeNames.rr) ?? null;
      const hasNamedWheels = Boolean(namedFl && namedFr && namedRl && namedRr);

      let wheels: LoadedVehicleRig['wheels'] = {
        fl: namedFl,
        fr: namedFr,
        rl: namedRl,
        rr: namedRr,
      };
      let rigMode: VehicleRigMode = hasNamedWheels ? 'island-4wheel-rig' : 'static-shell';

      if (!hasNamedWheels && validation.rigMode === 'island-4wheel-rig') {
        const meshes: THREE.Mesh[] = [];
        sceneClone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        if (meshes.length === 1 && meshes[0].parent) {
          const single = meshes[0];
          const split = splitSingleMeshIntoWheels(
            single,
            validation.rawMin,
            validation.rawMax,
            validation.rawSize,
          );
          if (split && single.parent) {
            const parent = single.parent;
            parent.remove(single);
            single.geometry.dispose();
            parent.add(
              split.bodyMesh,
              split.wheels.fl,
              split.wheels.fr,
              split.wheels.rl,
              split.wheels.rr,
            );
            wheels = split.wheels;
            rigMode = 'island-4wheel-rig';
          }
        }
      }

      applySelectiveAutomotiveClearcoat(sceneClone, isSoftwareGl);

      const box = new THREE.Box3().setFromObject(sceneClone);
      const size = new THREE.Vector3();
      box.getSize(size);

      const currentLength = Math.max(size.z, size.x, 0.001);
      const scale = entry.targetLengthMeters / currentLength;
      sceneClone.scale.setScalar(scale);

      const detectedTurn = validation.forwardAxis === '-Z' ? Math.PI : 0;
      sceneClone.rotation.y = entry.forwardYawOffset || detectedTurn;
      sceneClone.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(sceneClone);
      const scaledSize = new THREE.Vector3();
      const scaledCenter = new THREE.Vector3();
      scaledBox.getSize(scaledSize);
      scaledBox.getCenter(scaledCenter);

      sceneClone.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

      const root = new THREE.Group();
      root.name = `ExternalGLB_${entry.id}`;
      root.add(sceneClone);

      return {
        root,
        rigMode,
        wheels,
        steeringWheel: entry.steeringWheelNodeName
          ? sceneClone.getObjectByName(entry.steeringWheelNodeName) ?? null
          : null,
        lengthMeters: scaledSize.z,
        widthMeters: scaledSize.x,
        dispose: () => disposeObjectSubtree(root),
      };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return null;
      console.warn(`[AssetLoader] Falling back to procedural GT-R for ${entry.id}:`, err);
      return null;
    }
  }

  private async loadConfiguredTexture(
    url: string,
    isColorMap: boolean,
    repeat: [number, number],
  ): Promise<THREE.Texture> {
    const tex = await new Promise<THREE.Texture>((resolve, reject) => {
      this.textureLoader.load(
        url,
        resolve,
        undefined,
        () => reject(new Error(`Failed to load texture at ${url}`)),
      );
    });
    tex.colorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }

  public async loadAmbientCGMaterial(
    id: string,
    repeatOverride?: [number, number],
  ): Promise<LoadedPBRMaterialSet> {
    const entry: LocalAmbientCGMaterialEntry | undefined = findLocalAmbientCGMaterial(id);
    if (!entry) {
      throw new Error(`Unknown local ambientCG material ID: ${id}`);
    }

    const repeat = repeatOverride ?? entry.defaultRepeat;
    const cacheKey = `${entry.id}@${repeat[0]}x${repeat[1]}`;
    const existing = this.pbrCache.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
        this.loadConfiguredTexture(entry.colorUrl, true, repeat),
        this.loadConfiguredTexture(entry.normalGlUrl, false, repeat),
        this.loadConfiguredTexture(entry.roughnessUrl, false, repeat),
        entry.aoUrl
          ? this.loadConfiguredTexture(entry.aoUrl, false, repeat)
          : Promise.resolve(null),
      ]);

      return {
        id: entry.id,
        title: entry.title,
        map,
        normalMap,
        roughnessMap,
        aoMap,
        bumpMap: roughnessMap,
        dispose: () => {
          map.dispose();
          normalMap.dispose();
          roughnessMap.dispose();
          aoMap?.dispose();
        },
      };
    })();

    this.pbrCache.set(cacheKey, promise);
    promise.catch(() => {
      this.pbrCache.delete(cacheKey);
    });
    return promise;
  }

  public async loadHDRIEnvironment(
    url: string,
    renderer: THREE.WebGLRenderer,
  ): Promise<THREE.WebGLRenderTarget> {
    if (this.disposed) {
      throw new DOMException(`Loader disposed before HDRI load: ${url}`, 'AbortError');
    }

    let sourceTex = this.hdriCache.get(url);
    if (!sourceTex) {
      sourceTex = await new Promise<THREE.Texture>((resolve, reject) => {
        this.hdrLoader.load(
          url,
          resolve,
          undefined,
          () => reject(new Error(`Failed to load Poly Haven HDRI at ${url}`)),
        );
      });
      sourceTex.mapping = THREE.EquirectangularReflectionMapping;
      this.evictOldestIfNeeded(this.hdriCache, MAX_CACHED_HDRIS, (old) => old.dispose());
      this.hdriCache.set(url, sourceTex);
    }

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(sourceTex);
    pmrem.dispose();
    return envRT;
  }

  public dispose(): void {
    this.disposed = true;
    for (const ctrl of this.activeAbortControllers) {
      ctrl.abort();
    }
    this.activeAbortControllers.clear();

    this.pbrCache.forEach((p) => {
      void p.then((set) => set.dispose()).catch(() => undefined);
    });
    this.pbrCache.clear();

    this.hdriCache.forEach((tex) => tex.dispose());
    this.hdriCache.clear();

    this.modelCache.forEach((gltf) => disposeObjectSubtree(gltf.scene));
    this.modelCache.clear();
  }
}
