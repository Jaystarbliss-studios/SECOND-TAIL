import * as THREE from 'three';
import type { VehicleSpec } from '../config/VehicleConfig';

export interface WheelNode {
  steerPivot: THREE.Group; // rotates around Y for front steering & translates Y for suspension
  spinPivot: THREE.Group; // rotates around X for wheel rolling
  caliperGroup: THREE.Group; // stays stationary relative to steering knuckle
  isFront: boolean;
  isLeft: boolean;
  basePos: THREE.Vector3;
  suspensionScale: number;
}

export class WheelSystem {
  public readonly wheels: WheelNode[] = [];
  private readonly spec: VehicleSpec;

  constructor(spec: VehicleSpec) {
    this.spec = spec;
  }

  public createProceduralWheels(parent: THREE.Group): void {
    const halfTrack = this.spec.trackWidth * 0.5;
    const halfBase = this.spec.wheelbase * 0.5;
    const r = this.spec.wheelRadius;
    const w = this.spec.wheelWidth;

    const tireGeo = this.createProfiledTireGeometry(r, w);
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x16181d,
      roughness: 0.78,
      metalness: 0.08,
    });

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xb8c0cc,
      roughness: 0.2,
      metalness: 0.92,
    });

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.34,
      metalness: 0.85,
    });

    const caliperMat = new THREE.MeshStandardMaterial({
      color: this.spec.caliperHex,
      roughness: 0.28,
      metalness: 0.45,
    });

    const darkHubMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.45,
      metalness: 0.6,
    });

    const rimBarrelGeo = new THREE.CylinderGeometry(r * 0.68, r * 0.68, w * 0.86, 20, 1, true);
    rimBarrelGeo.rotateZ(Math.PI / 2);

    const spokeGeo = new THREE.BoxGeometry(w * 0.16, r * 1.24, 0.042);
    const discGeo = new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.032, 20);
    discGeo.rotateZ(Math.PI / 2);

    const hubCapGeo = new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 0.42, 12);
    hubCapGeo.rotateZ(Math.PI / 2);

    const caliperGeo = new THREE.BoxGeometry(0.09, r * 0.42, 0.24);

    const corners: Array<{ x: number; z: number; isFront: boolean; isLeft: boolean; name: string }> = [
      { x: halfTrack, z: halfBase, isFront: true, isLeft: true, name: 'Wheel_FL' },
      { x: -halfTrack, z: halfBase, isFront: true, isLeft: false, name: 'Wheel_FR' },
      { x: halfTrack, z: -halfBase, isFront: false, isLeft: true, name: 'Wheel_RL' },
      { x: -halfTrack, z: -halfBase, isFront: false, isLeft: false, name: 'Wheel_RR' },
    ];

    for (const c of corners) {
      const steerPivot = new THREE.Group();
      steerPivot.name = `${c.name}_SteerPivot`;
      steerPivot.position.set(c.x, r, c.z);

      const spinPivot = new THREE.Group();
      spinPivot.name = c.name;

      const tireMesh = new THREE.Mesh(tireGeo, tireMat);
      tireMesh.castShadow = true;
      tireMesh.receiveShadow = true;
      spinPivot.add(tireMesh);

      const rimBarrel = new THREE.Mesh(rimBarrelGeo, darkHubMat);
      spinPivot.add(rimBarrel);

      const faceX = c.isLeft ? w * 0.26 : -w * 0.26;
      for (let s = 0; s < 5; s++) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.position.x = faceX;
        spoke.rotation.x = (s / 5) * Math.PI;
        spinPivot.add(spoke);
      }

      const hubCap = new THREE.Mesh(hubCapGeo, rimMat);
      hubCap.position.x = c.isLeft ? w * 0.22 : -w * 0.22;
      spinPivot.add(hubCap);

      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.x = c.isLeft ? -w * 0.08 : w * 0.08;
      spinPivot.add(disc);

      const caliperGroup = new THREE.Group();
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(c.isLeft ? -w * 0.08 : w * 0.08, 0.04, -r * 0.34);
      caliperGroup.add(caliper);

      steerPivot.add(spinPivot);
      steerPivot.add(caliperGroup);
      parent.add(steerPivot);

      this.wheels.push({
        steerPivot,
        spinPivot,
        caliperGroup,
        isFront: c.isFront,
        isLeft: c.isLeft,
        basePos: new THREE.Vector3(c.x, r, c.z),
        suspensionScale: 0.55,
      });
    }
  }

  /**
   * Wraps external GLB wheel nodes into steer/spin pivots only when all 4 corners are valid.
   * Static shells intentionally bind zero wheels rather than faking wheel rotation.
   */
  public bindExternalWheels(
    nodes: {
      fl: THREE.Object3D | null;
      fr: THREE.Object3D | null;
      rl: THREE.Object3D | null;
      rr: THREE.Object3D | null;
    },
  ): boolean {
    if (!nodes.fl || !nodes.fr || !nodes.rl || !nodes.rr) {
      return false;
    }

    const entries: Array<{ obj: THREE.Object3D; isFront: boolean; isLeft: boolean }> = [
      { obj: nodes.fl, isFront: true, isLeft: true },
      { obj: nodes.fr, isFront: true, isLeft: false },
      { obj: nodes.rl, isFront: false, isLeft: true },
      { obj: nodes.rr, isFront: false, isLeft: false },
    ];

    for (const entry of entries) {
      const parent = entry.obj.parent;
      if (!parent) continue;

      const worldScale = new THREE.Vector3(1, 1, 1);
      parent.updateMatrixWorld(true);
      parent.getWorldScale(worldScale);
      const localSuspScale = 0.45 / Math.max(worldScale.y, 0.1);

      const steerPivot = new THREE.Group();
      steerPivot.name = `${entry.obj.name}_SteerPivot`;
      steerPivot.position.copy(entry.obj.position);
      parent.add(steerPivot);

      const spinPivot = new THREE.Group();
      spinPivot.name = `${entry.obj.name}_SpinPivot`;
      entry.obj.position.set(0, 0, 0);
      spinPivot.add(entry.obj);
      steerPivot.add(spinPivot);

      this.wheels.push({
        steerPivot,
        spinPivot,
        caliperGroup: new THREE.Group(),
        isFront: entry.isFront,
        isLeft: entry.isLeft,
        basePos: steerPivot.position.clone(),
        suspensionScale: localSuspScale,
      });
    }

    return this.wheels.length === 4;
  }

  public update(
    steerAngle: number,
    wheelSpinAngle: number,
    suspensionCompression: [number, number, number, number],
  ): void {
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      const comp = suspensionCompression[i] ?? 0;
      w.steerPivot.position.y = w.basePos.y + comp * w.suspensionScale;
      if (w.isFront) {
        w.steerPivot.rotation.y = steerAngle;
      }
      w.spinPivot.rotation.x = wheelSpinAngle;
    }
  }

  private createProfiledTireGeometry(radius: number, width: number): THREE.LatheGeometry {
    const hw = width * 0.5;
    const innerR = radius * 0.66;
    const shoulderR = radius * 0.96;
    const profile = [
      new THREE.Vector2(innerR, -hw * 0.92),
      new THREE.Vector2(shoulderR, -hw),
      new THREE.Vector2(radius, -hw * 0.72),
      new THREE.Vector2(radius, hw * 0.72),
      new THREE.Vector2(shoulderR, hw),
      new THREE.Vector2(innerR, hw * 0.92),
    ];
    const geo = new THREE.LatheGeometry(profile, 24);
    geo.rotateZ(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }
}
