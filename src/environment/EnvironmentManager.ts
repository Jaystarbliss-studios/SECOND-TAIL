import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { WeatherPreset } from '../config/GameConfig';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import type { TrackSpline } from '../racing/TrackSpline';

export class EnvironmentManager {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;

  private readonly scene: THREE.Scene;
  private readonly track: TrackSpline;
  private readonly asphaltMat: THREE.MeshStandardMaterial;
  private readonly textures: ProceduralTextureSet;
  private readonly floodLampsMat: THREE.MeshStandardMaterial;
  private readonly skyDomeMat: THREE.ShaderMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    track: TrackSpline,
    asphaltMat: THREE.MeshStandardMaterial,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.track = track;
    this.asphaltMat = asphaltMat;
    this.textures = textures;

    // 1. Studio PBR Environment Reflections via RoomEnvironment (mandatory on every device)
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // 2. Gradient Sky Dome matched to Horizon Fog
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

    // 3. 3-Point Warm/Cool Lighting Rig (only 1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0x9ec5f8, 0x3b4832, 0.78);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    this.sunLight.position.set(140, 160, 90);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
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

    // 4. Instanced Roadside Foliage, Boulders & Floodlights
    this.floodLampsMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.disposables.push(this.floodLampsMat);

    this.populateInstancedScenery();
    scene.add(this.group);
    this.applyWeather('daylight');
  }

  private populateInstancedScenery(): void {
    // Deterministic pseudo-random generator
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const treePositions: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
    const rockPositions: Array<{ x: number; y: number; z: number; scale: number; ry: number }> = [];

    // Sample candidate points around the circuit corridor
    for (let i = 0; i < 420; i++) {
      const rx = (rand() - 0.5) * 560 + 60;
      const rz = (rand() - 0.5) * 560 + 15;
      const proj = this.track.projectPosition(rx, rz);
      if (proj.distanceFromCenter < 16.5) continue; // Keep clear of track & barriers

      const y = this.track.getTerrainHeightAt(rx, rz);
      if (rand() < 0.78) {
        treePositions.push({
          x: rx,
          y,
          z: rz,
          scale: 0.75 + rand() * 0.7,
          tint: 0.8 + rand() * 0.35,
        });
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

    // Instanced Trees (Trunk + 2-tier Pine Canopy)
    if (treePositions.length > 0) {
      const count = treePositions.length;
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.8, 7);
      trunkGeo.translate(0, 1.4, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });

      const cone1Geo = new THREE.ConeGeometry(2.1, 4.8, 7);
      cone1Geo.translate(0, 4.2, 0);
      const cone2Geo = new THREE.ConeGeometry(1.5, 4.0, 7);
      cone2Geo.translate(0, 6.8, 0);

      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.02,
      });

      this.disposables.push(trunkGeo, trunkMat, cone1Geo, cone2Geo, foliageMat);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const conesLower = new THREE.InstancedMesh(cone1Geo, foliageMat, count);
      const conesUpper = new THREE.InstancedMesh(cone2Geo, foliageMat, count);

      const dummy = new THREE.Object3D();
      const baseGreen = new THREE.Color(0x285430);
      const tintColor = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const t = treePositions[i];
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

      this.group.add(trunks, conesLower, conesUpper);
    }

    // Instanced Roadside Boulders
    if (rockPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x6b7280,
        roughness: 0.92,
        metalness: 0.05,
      });
      this.disposables.push(rockGeo, rockMat);

      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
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

    // Instanced Circuit Floodlight Poles every ~35m around track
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

      // Lamp head canted slightly toward track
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
      this.asphaltMat.roughnessMap = null;
      this.asphaltMat.roughness = 0.85;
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
      this.asphaltMat.roughnessMap = null;
      this.asphaltMat.roughness = 0.76;
      this.asphaltMat.metalness = 0.08;
      this.asphaltMat.needsUpdate = true;
    } else {
      // night_wet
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
      // Wet glossy puddle asphalt reflections!
      this.asphaltMat.roughnessMap = this.textures.asphaltWetRoughness;
      this.asphaltMat.roughness = 0.52;
      this.asphaltMat.metalness = 0.22;
      this.asphaltMat.needsUpdate = true;
    }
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
