import * as THREE from 'three';
import type { CameraMode } from '../config/GameConfig';
import type { VehicleController } from '../vehicles/VehicleController';

export class CameraSystem {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'chase';

  private readonly currentPos = new THREE.Vector3(0, 6, -15);
  private readonly currentLook = new THREE.Vector3(0, 1, 20);
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  private titleOrbitAngle = 0.55;
  private trauma = 0;
  private cinematicAngle = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.2, 850);
  }

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'bonnet', 'cockpit', 'cinematic'];
    const nextIdx = (order.indexOf(this.mode) + 1) % order.length;
    this.mode = order[nextIdx];
    return this.mode;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public snapToVehicle(vehicle: VehicleController): void {
    const s = vehicle.state;
    this.forward.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    this.currentPos.set(s.x, s.y + 2.55, s.z).addScaledVector(this.forward, -6.5);
    this.currentLook.set(s.x, s.y + 0.9, s.z).addScaledVector(this.forward, 10);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  private computeTitleShowcaseTargets(vehicle: VehicleController): void {
    const s = vehicle.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);
    this.forward.set(sinY, 0, cosY);
    this.right.set(cosY, 0, -sinY);

    const angleOffset = Math.sin(this.titleOrbitAngle) * 0.14;
    const camAngle = 0.56 + angleOffset;
    const radius = 8.4;

    // Position camera ahead and to driver's right (-X), looking back across the hero GT
    this.desiredPos
      .set(s.x, s.y + 2.05, s.z)
      .addScaledVector(this.forward, Math.cos(camAngle) * radius)
      .addScaledVector(this.right, -Math.sin(camAngle) * radius);

    // Shift look target slightly toward screen-left so hero car sits cleanly in the right 55%
    this.desiredLook
      .set(s.x, s.y + 0.72, s.z)
      .addScaledVector(this.right, -1.65)
      .addScaledVector(this.forward, 0.35);
  }

  public snapToTitleShowcase(vehicle: VehicleController): void {
    this.computeTitleShowcaseTargets(vehicle);
    this.currentPos.copy(this.desiredPos);
    this.currentLook.copy(this.desiredLook);
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateTitleShowcase(vehicle: VehicleController, dt: number): void {
    this.titleOrbitAngle += dt * 0.18;
    this.computeTitleShowcaseTargets(vehicle);

    const k = 1 - Math.exp(-5 * dt);
    this.currentPos.lerp(this.desiredPos, k);
    this.currentLook.lerp(this.desiredLook, k);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateGameplay(vehicle: VehicleController, dt: number): void {
    const s = vehicle.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);
    this.forward.set(sinY, 0, cosY);
    this.right.set(cosY, 0, -sinY);

    let posLambda = 9.5;
    let lookLambda = 14.0;
    // Keep the car's silhouette readable at racing speed. A large FOV sweep
    // makes the car shrink just when the player needs to read bodywork and
    // wheel orientation; use a restrained speed cue instead.
    let targetFov = 62 + Math.min(9, (s.speedKmh / 320) * 9);

    if (this.mode === 'chase') {
      // Stable, close chase rig: enough pullback to see the racing line,
      // without turning the car into a tiny object at high speed.
      const speedPullback = Math.min(0.65, (s.speedKmh / 320) * 0.65);
      const latOffset = -s.steerAngle * 1.0;
      this.desiredPos
        .set(s.x, s.y + 2.48, s.z)
        .addScaledVector(this.forward, -(5.75 + speedPullback))
        .addScaledVector(this.right, latOffset);
      this.desiredLook
        .set(s.x, s.y + 1.02, s.z)
        .addScaledVector(this.forward, 11.0);
    } else if (this.mode === 'bonnet') {
      const anchor = vehicle.visual.bonnetAnchor;
      this.desiredPos
        .set(s.x, s.y + anchor.y + 0.25, s.z)
        .addScaledVector(this.forward, anchor.z)
        .addScaledVector(this.right, anchor.x);
      this.desiredLook
        .set(s.x, s.y + 0.9, s.z)
        .addScaledVector(this.forward, 26);
      posLambda = 35;
      lookLambda = 35;
      targetFov = 68 + Math.min(9, (s.speedKmh / 320) * 9);
    } else if (this.mode === 'cockpit') {
      const anchor = vehicle.visual.cockpitAnchor;
      this.desiredPos
        .set(s.x, s.y + anchor.y, s.z)
        .addScaledVector(this.forward, anchor.z)
        .addScaledVector(this.right, anchor.x);
      this.desiredLook
        .set(s.x, s.y + 0.92, s.z)
        .addScaledVector(this.forward, 18)
        .addScaledVector(this.right, -s.steerAngle * 3.8);
      posLambda = 45;
      lookLambda = 28;
      targetFov = 70 + Math.min(8, (s.speedKmh / 320) * 8);
    } else {
      // Cinematic sweeping angle
      this.cinematicAngle += dt * 0.45;
      this.desiredPos
        .set(s.x, s.y + 4.2, s.z)
        .addScaledVector(this.forward, -8.8 + Math.cos(this.cinematicAngle) * 2.5)
        .addScaledVector(this.right, Math.sin(this.cinematicAngle) * 5.2);
      this.desiredLook
        .set(s.x, s.y + 0.85, s.z)
        .addScaledVector(this.forward, 6.0);
      posLambda = 4.5;
      lookLambda = 8.0;
      targetFov = 58;
    }

    const posAlpha = 1 - Math.exp(-posLambda * dt);
    const lookAlpha = 1 - Math.exp(-lookLambda * dt);
    this.currentPos.lerp(this.desiredPos, posAlpha);
    this.currentLook.lerp(this.desiredLook, lookAlpha);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    // Subtle high-speed aerodynamic micro-rumble above 230 km/h
    if (s.speedKmh > 230) {
      const aeroVib = ((s.speedKmh - 230) / 100) * 0.004;
      this.camera.rotation.z += (Math.random() - 0.5) * aeroVib;
    }

    // Apply decaying trauma^2 shake on barrier/car impacts
    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma;
      this.camera.rotation.z += (Math.random() - 0.5) * 0.045 * shake;
      this.camera.rotation.x += (Math.random() - 0.5) * 0.025 * shake;
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    }
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
