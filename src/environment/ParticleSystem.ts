import * as THREE from 'three';

interface SmokeParticle {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

const MAX_PUFFS = 160;
const RAIN_COUNT = 600;

/**
 * Zero-GC pooled particle system for tire drift smoke, barrier sparks, and rain streaks.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly puffs: SmokeParticle[] = [];
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private puffCursor = 0;

  private readonly rainPoints: THREE.Points;
  private readonly rainPositions: Float32Array;
  private rainEnabled = false;

  constructor(scene: THREE.Scene) {
    // 1. Pooled Instanced Tire Smoke & Spark Puffs
    const geo = new THREE.DodecahedronGeometry(0.32, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.puffMesh = new THREE.InstancedMesh(geo, mat, MAX_PUFFS);
    this.puffMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const defaultCol = new THREE.Color(0xdbe2ea);
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs.push({
        active: false,
        age: 0,
        maxAge: 0.6,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 1,
        color: defaultCol.clone(),
      });
      this.puffMesh.setMatrixAt(i, zeroMat);
      this.puffMesh.setColorAt(i, defaultCol);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    this.group.add(this.puffMesh);

    // 2. Pooled Rain Streaks around camera/player
    this.rainPositions = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 70;
      this.rainPositions[i * 3 + 1] = Math.random() * 28;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xa5d8ff,
      size: 0.18,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.group.add(this.rainPoints);

    scene.add(this.group);
  }

  public setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled;
    this.rainPoints.visible = enabled;
  }

  public emitTireSmoke(x: number, y: number, z: number, intensity: number): void {
    const p = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % MAX_PUFFS;

    p.active = true;
    p.age = 0;
    p.maxAge = 0.45 + Math.random() * 0.3;
    p.x = x + (Math.random() - 0.5) * 0.35;
    p.y = y + 0.15;
    p.z = z + (Math.random() - 0.5) * 0.35;
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 0.8 + Math.random() * 0.9;
    p.vz = (Math.random() - 0.5) * 1.4;
    p.scale = 0.55 + intensity * 0.85;
    p.color.setHex(0xe2e8f0);
  }

  public emitSparks(x: number, y: number, z: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.puffCursor];
      this.puffCursor = (this.puffCursor + 1) % MAX_PUFFS;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.28 + Math.random() * 0.16;
      p.x = x;
      p.y = y + 0.35;
      p.z = z;
      p.vx = (Math.random() - 0.5) * 8;
      p.vy = 2.5 + Math.random() * 5;
      p.vz = (Math.random() - 0.5) * 8;
      p.scale = 0.22;
      p.color.setHex(0xfbbf24);
    }
  }

  public update(dt: number, focusX: number, focusY: number, focusZ: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PUFFS; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;

      anyChanged = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const life = p.age / p.maxAge;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const s = p.scale * (1 + life * 1.4) * (1 - life * 0.7);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(Math.max(0.01, s));
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
      this.puffMesh.setColorAt(i, p.color);
    }

    if (anyChanged) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    }

    if (this.rainEnabled) {
      this.rainPoints.position.set(focusX, focusY, focusZ);
      for (let i = 0; i < RAIN_COUNT; i++) {
        const yIdx = i * 3 + 1;
        this.rainPositions[yIdx] -= 34 * dt;
        if (this.rainPositions[yIdx] < -2) {
          this.rainPositions[yIdx] = 26;
        }
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.puffMesh.geometry.dispose();
    (this.puffMesh.material as THREE.Material).dispose();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
  }
}
