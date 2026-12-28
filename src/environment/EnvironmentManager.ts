import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { GraphicsQuality, WeatherPreset } from '../config/GameConfig';
import type { AssetLoader, LoadedPBRMaterialSet } from '../assets/AssetLoader';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import type { TrackSpline } from '../racing/TrackSpline';

export class EnvironmentManager {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;

  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly track: TrackSpline;
  private readonly asphaltMat: THREE.MeshStandardMaterial;
  private readonly textures: ProceduralTextureSet;
  private readonly isSoftwareGl: boolean;
  private readonly floodLampsMat: THREE.MeshStandardMaterial;
  private readonly skyDomeMat: THREE.ShaderMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private envRT: THREE.WebGLRenderTarget | null = null;
  private rockMaterial: THREE.MeshStandardMaterial | null = null;
  private farTreesMeshGroup: THREE.Group | null = null;
  private wetReflector: Reflector | null = null;
  private wetReflectorFrameCount = 0;
  private sunShaftGroup: THREE.Group | null = null;
  private asphaltPBRRoughness: THREE.Texture | null = null;
  private currentWeather: WeatherPreset = 'daylight';
  private currentQuality: GraphicsQuality = 'high';
  private activeHdriId: string | null = null;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    track: TrackSpline,
    asphaltMat: THREE.MeshStandardMaterial,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.track = track;
    this.asphaltMat = asphaltMat;
    this.textures = textures;
    this.isSoftwareGl = isSoftwareGl;

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const skyGeo = new THREE.SphereGeometry(560, 24, 16);
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2563eb) },
        horizonColor: { value: new THREE.Color(0xbfd9f2) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.6, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.72));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, this.skyDomeMat);
    this.group.add(skyMesh);
    this.disposables.push(skyGeo, this.skyDomeMat);

    this.hemiLight = new THREE.HemisphereLight(0x9ec5f8, 0x3b4832, 0.78);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    this.sunLight.position.set(140, 160, 90);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = true;
      const initialShadowResolution = Math.min(
        2048,
        this.renderer.capabilities.maxTextureSize,
      );
      this.sunLight.shadow.mapSize.set(initialShadowResolution, initialShadowResolution);
      const d = 140;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 420;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-120, 65, -130);
    this.group.add(this.rimLight);

    this.floodLampsMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.disposables.push(this.floodLampsMat);

    this.populateInstancedScenery();
    this.buildWetStraightReflector();
    this.buildAtmosphericSunShafts();
    scene.add(this.group);
    this.applyWeather('daylight');
  }

  public async applyHDRI(
    hdriId: string,
    url: string,
    assetLoader: AssetLoader,
  ): Promise<boolean> {
    try {
      const nextEnvRT = await assetLoader.loadHDRIEnvironment(url, this.renderer);
      const oldRT = this.envRT;
      this.envRT = nextEnvRT;
      this.scene.environment = nextEnvRT.texture;
      this.activeHdriId = hdriId;
      oldRT?.dispose();
      return true;
    } catch (err) {
      console.warn(`[EnvironmentManager] Retaining fallback IBL (${hdriId}):`, err);
      return false;
    }
  }

  public resetToRoomEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const nextEnvRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    const oldRT = this.envRT;
    this.envRT = nextEnvRT;
    this.scene.environment = nextEnvRT.texture;
    this.activeHdriId = null;
    oldRT?.dispose();
  }

  public getActiveHdriId(): string | null {
    return this.activeHdriId;
  }

  public applyRockPBR(pbr: LoadedPBRMaterialSet | null): void {
    if (!this.rockMaterial) return;
    if (!pbr) {
      this.rockMaterial.color.setHex(0x6b7280);
      this.rockMaterial.map = null;
      this.rockMaterial.normalMap = null;
      this.rockMaterial.roughnessMap = null;
    } else {
      this.rockMaterial.color.setHex(0xd4d4d8);
      this.rockMaterial.map = pbr.map;
      this.rockMaterial.normalMap = pbr.normalMap;
      this.rockMaterial.roughnessMap = pbr.roughnessMap;
    }
    this.rockMaterial.needsUpdate = true;
  }

  public setAsphaltPBRRoughness(roughnessMap: THREE.Texture | null): void {
    this.asphaltPBRRoughness = roughnessMap;
    this.applyWeather(this.currentWeather);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.currentQuality = quality;
    if (this.farTreesMeshGroup) {
      this.farTreesMeshGroup.visible = quality === 'high';
    }

    // Adaptive shadow resolution follows the same high/balanced quality
    // decision as the render scale. Recreate the map only when its size
    // actually changes, and respect the GPU's maximum texture dimension.
    if (!this.isSoftwareGl && this.sunLight.castShadow) {
      const desired = quality === 'high' ? 2048 : 1024;
      const resolution = Math.max(
        512,
        Math.min(desired, this.renderer.capabilities.maxTextureSize),
      );
      const shadow = this.sunLight.shadow;
      if (shadow.mapSize.x !== resolution || shadow.mapSize.y !== resolution) {
        shadow.map?.dispose();
        shadow.map = null;
        shadow.mapSize.set(resolution, resolution);
        shadow.needsUpdate = true;
        shadow.camera.updateProjectionMatrix();
      }
    }

    this.updateReflectorVisibility();
    this.updateSunShaftVisibility();
  }

  private buildWetStraightReflector(): void {
    if (this.isSoftwareGl) return;

    const sfSample = this.track.getSampleAt(this.track.startT);
    const sfYaw = Math.atan2(sfSample.tangent.x, sfSample.tangent.z);

    const reflectorGeo = new THREE.PlaneGeometry(15.2, 54);
    const reflector = new Reflector(reflectorGeo, {
      clipBias: 0.005,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x384354,
    });
    reflector.rotation.order = 'YXZ';
    reflector.rotation.y = sfYaw;
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(
      sfSample.position.x - sfSample.tangent.x * 18,
      sfSample.position.y + 0.084,
      sfSample.position.z - sfSample.tangent.z * 18,
    );

    const origBeforeRender = reflector.onBeforeRender.bind(reflector);
    reflector.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      this.wetReflectorFrameCount = (this.wetReflectorFrameCount + 1) % 3;
      if (this.wetReflectorFrameCount !== 0) return;
      origBeforeRender(renderer, scene, camera, geometry, material, group);
    };

    reflector.visible = false;
    this.wetReflector = reflector;
    this.group.add(reflector);
    this.disposables.push(reflectorGeo, reflector);
  }

  private buildAtmosphericSunShafts(): void {
    const shaftGroup = new THREE.Group();
    shaftGroup.name = 'VolumetricSunShafts';

    const shaftGeo = new THREE.ConeGeometry(28, 120, 12, 1, true);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.disposables.push(shaftGeo, shaftMat);

    const offsets: Array<[number, number, number, number]> = [
      [-95, 44, 65, 0.34],
      [-55, 48, 115, 0.28],
      [-125, 42, -15, 0.38],
    ];
    for (const [x, y, z, tilt] of offsets) {
      const m = new THREE.Mesh(shaftGeo, shaftMat);
      m.position.set(x, y, z);
      m.rotation.z = -tilt;
      m.rotation.x = 0.22;
      shaftGroup.add(m);
    }
    shaftGroup.visible = false;
    this.sunShaftGroup = shaftGroup;
    this.group.add(shaftGroup);
  }

  private updateReflectorVisibility(): void {
    if (!this.wetReflector) return;
    this.wetReflector.visible =
      !this.isSoftwareGl &&
      this.currentQuality === 'high' &&
      this.currentWeather === 'night_wet';
  }

  private updateSunShaftVisibility(): void {
    if (!this.sunShaftGroup) return;
    this.sunShaftGroup.visible =
      !this.isSoftwareGl &&
      this.currentQuality === 'high' &&
      this.currentWeather === 'sunset';
  }

  private populateInstancedScenery(): void {
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const nearTrees: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
    const farTrees: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
    const rockPositions: Array<{ x: number; y: number; z: number; scale: number; ry: number }> = [];

    for (let i = 0; i < 420; i++) {
      const rx = (rand() - 0.5) * 560 + 60;
      const rz = (rand() - 0.5) * 560 + 15;
      const proj = this.track.projectPosition(rx, rz);
      if (proj.distanceFromCenter < 16.5) continue;

      const y = this.track.getTerrainHeightAt(rx, rz);
      if (rand() < 0.78) {
        const entry = {
          x: rx,
          y,
          z: rz,
          scale: 0.75 + rand() * 0.7,
          tint: 0.8 + rand() * 0.35,
        };
        if (proj.distanceFromCenter < 75) {
          nearTrees.push(entry);
        } else {
          farTrees.push(entry);
        }
      } else {
        rockPositions.push({
          x: rx,
          y,
          z: rz,
          scale: 0.8 + rand() * 1.9,
          ry: rand() * Math.PI * 2,
        });
      }
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.disposables.push(trunkMat, foliageMat);

    const buildTreeTier = (
      items: typeof nearTrees,
      trunkGeo: THREE.BufferGeometry,
      cone1Geo: THREE.BufferGeometry,
      cone2Geo: THREE.BufferGeometry,
    ): THREE.Group => {
      const tierGroup = new THREE.Group();
      const count = items.length;
      if (count === 0) return tierGroup;

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const conesLower = new THREE.InstancedMesh(cone1Geo, foliageMat, count);
      const conesUpper = new THREE.InstancedMesh(cone2Geo, foliageMat, count);

      const dummy = new THREE.Object3D();
      const baseGreen = new THREE.Color(0x285430);
      const tintColor = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const t = items[i];
        dummy.position.set(t.x, t.y - 0.1, t.z);
        dummy.rotation.set(0, (i * 1.13) % (Math.PI * 2), 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();

        trunks.setMatrixAt(i, dummy.matrix);
        conesLower.setMatrixAt(i, dummy.matrix);
        conesUpper.setMatrixAt(i, dummy.matrix);

        tintColor.copy(baseGreen).multiplyScalar(t.tint);
        conesLower.setColorAt(i, tintColor);
        conesUpper.setColorAt(i, tintColor.clone().multiplyScalar(1.12));
      }

      trunks.instanceMatrix.needsUpdate = true;
      conesLower.instanceMatrix.needsUpdate = true;
      conesUpper.instanceMatrix.needsUpdate = true;
      if (conesLower.instanceColor) conesLower.instanceColor.needsUpdate = true;
      if (conesUpper.instanceColor) conesUpper.instanceColor.needsUpdate = true;

      trunks.computeBoundingSphere();
      conesLower.computeBoundingSphere();
      conesUpper.computeBoundingSphere();

      tierGroup.add(trunks, conesLower, conesUpper);
      return tierGroup;
    };

    const nearTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.8, 7);
    nearTrunkGeo.translate(0, 1.4, 0);
    const nearCone1 = new THREE.ConeGeometry(2.1, 4.8, 7);
    nearCone1.translate(0, 4.2, 0);
    const nearCone2 = new THREE.ConeGeometry(1.5, 4.0, 7);
    nearCone2.translate(0, 6.8, 0);
    this.disposables.push(nearTrunkGeo, nearCone1, nearCone2);
    this.group.add(buildTreeTier(nearTrees, nearTrunkGeo, nearCone1, nearCone2));

    const farTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.8, 5);
    farTrunkGeo.translate(0, 1.4, 0);
    const farCone1 = new THREE.ConeGeometry(2.1, 4.8, 5);
    farCone1.translate(0, 4.2, 0);
    const farCone2 = new THREE.ConeGeometry(1.5, 4.0, 5);
    farCone2.translate(0, 6.8, 0);
    this.disposables.push(farTrunkGeo, farCone1, farCone2);
    this.farTreesMeshGroup = buildTreeTier(farTrees, farTrunkGeo, farCone1, farCone2);
    this.group.add(this.farTreesMeshGroup);

    if (rockPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
      this.rockMaterial = new THREE.MeshStandardMaterial({
        color: 0x6b7280,
        roughness: 0.92,
        metalness: 0.05,
      });
      this.disposables.push(rockGeo, this.rockMaterial);

      const rocks = new THREE.InstancedMesh(rockGeo, this.rockMaterial, rockPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < rockPositions.length; i++) {
        const r = rockPositions[i];
        dummy.position.set(r.x, r.y + r.scale * 0.35, r.z);
        dummy.rotation.set(r.ry * 0.3, r.ry, 0);
        dummy.scale.set(r.scale * 1.2, r.scale * 0.72, r.scale);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      }
      rocks.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
      this.group.add(rocks);
    }

    const poleIndices: number[] = [];
    for (let i = 0; i < this.track.samples.length; i += 14) {
      poleIndices.push(i);
    }
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.2, 8);
    poleGeo.translate(0, 4.1, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.35,
    });
    const lampGeo = new THREE.BoxGeometry(1.4, 0.25, 0.55);
    this.disposables.push(poleGeo, poleMat, lampGeo);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleIndices.length);
    const lamps = new THREE.InstancedMesh(lampGeo, this.floodLampsMat, poleIndices.length);
    const dummy = new THREE.Object3D();

    for (let idx = 0; idx < poleIndices.length; idx++) {
      const s = this.track.samples[poleIndices[idx]];
      const side = idx % 2 === 0 ? 1 : -1;
      const px = s.position.x + s.right.x * (side * 11.8);
      const pz = s.position.z + s.right.z * (side * 11.8);
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);

      dummy.position.set(px, s.position.y, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(
        px - s.right.x * (side * 0.7),
        s.position.y + 8.15,
        pz - s.right.z * (side * 0.7),
      );
      dummy.rotation.set(0, yaw + Math.PI / 2, side * 0.2);
      dummy.updateMatrix();
      lamps.setMatrixAt(idx, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    lamps.computeBoundingSphere();
    this.group.add(poles, lamps);
  }

  public applyWeather(preset: WeatherPreset): void {
    this.currentWeather = preset;
    if (preset === 'daylight') {
      const horizon = new THREE.Color(0xc5ddf5);
      this.scene.background = horizon;
      this.scene.fog = new THREE.FogExp2(0xc5ddf5, 0.0022);
      this.skyDomeMat.uniforms.topColor.value.setHex(0x2563eb);
      this.skyDomeMat.uniforms.horizonColor.value.copy(horizon);

      this.scene.environmentIntensity = 0.55;
      this.sunLight.color.setHex(0xfff5e4);
      this.sunLight.intensity = 1.55;
      this.sunLight.position.set(140, 165, 95);
      this.hemiLight.color.setHex(0x9ec5f8);
      this.hemiLight.groundColor.setHex(0x3a4a33);
      this.hemiLight.intensity = 0.62;
      this.rimLight.intensity = 0.34;

      this.floodLampsMat.emissiveIntensity = 0.08;
      this.asphaltMat.roughnessMap = this.asphaltPBRRoughness;
      this.asphaltMat.roughness = this.asphaltPBRRoughness ? 0.92 : 0.85;
      this.asphaltMat.metalness = 0.04;
      this.asphaltMat.needsUpdate = true;
    } else if (preset === 'sunset') {
      const horizon = new THREE.Color(0xf4a261);
      this.scene.background = horizon;
      this.scene.fog = new THREE.FogExp2(0xe2956b, 0.0026);
      this.skyDomeMat.uniforms.topColor.value.setHex(0x1e2952);
      this.skyDomeMat.uniforms.horizonColor.value.copy(horizon);

      this.scene.environmentIntensity = 0.52;
      this.sunLight.color.setHex(0xff9e5e);
      this.sunLight.intensity = 1.75;
      this.sunLight.position.set(-160, 52, 120);
      this.hemiLight.color.setHex(0xfdb88d);
      this.hemiLight.groundColor.setHex(0x2c2420);
      this.hemiLight.intensity = 0.54;
      this.rimLight.color.setHex(0x60a5fa);
      this.rimLight.intensity = 0.42;

      this.floodLampsMat.emissiveIntensity = 1.25;
      this.asphaltMat.roughnessMap = this.asphaltPBRRoughness;
      this.asphaltMat.roughness = this.asphaltPBRRoughness ? 0.84 : 0.76;
      this.asphaltMat.metalness = 0.08;
      this.asphaltMat.needsUpdate = true;
    } else {
      const horizon = new THREE.Color(0x0b1220);
      this.scene.background = horizon;
      this.scene.fog = new THREE.FogExp2(0x0d1526, 0.0034);
      this.skyDomeMat.uniforms.topColor.value.setHex(0x04070e);
      this.skyDomeMat.uniforms.horizonColor.value.copy(horizon);

      this.scene.environmentIntensity = 0.42;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(80, 120, -90);
      this.hemiLight.color.setHex(0x38bdf8);
      this.hemiLight.groundColor.setHex(0x090d16);
      this.hemiLight.intensity = 0.48;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 0.35;

      this.floodLampsMat.emissiveIntensity = 1.85;
      this.asphaltMat.roughnessMap = this.textures.asphaltWetRoughness;
      this.asphaltMat.roughness = 0.52;
      this.asphaltMat.metalness = 0.22;
      this.asphaltMat.needsUpdate = true;
    }

    this.updateReflectorVisibility();
    this.updateSunShaftVisibility();
  }

  public updateSunTarget(x: number, z: number): void {
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.target.updateMatrixWorld();
  }

  public dispose(): void {
    this.envRT?.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
