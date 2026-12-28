import * as THREE from 'three';
import { GAME_CONFIG } from '../config/GameConfig';
import type { VehicleSpec } from '../config/VehicleConfig';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import type { TrackSpline, TrackProjection } from '../racing/TrackSpline';
import {
  createInitialVehicleState,
  resolveBarrierCollision,
  stepVehiclePhysics,
  type VehicleInput,
  type VehicleState,
} from './VehiclePhysics';
import { buildVehicleVisual, type VehicleVisualRig } from './VehicleModel';
import type { LoadedVehicleRig } from '../assets/AssetLoader';

export class VehicleController {
  public readonly spec: VehicleSpec;
  public readonly isPlayer: boolean;
  public state: VehicleState;
  public visual: VehicleVisualRig;
  public lastProjection: TrackProjection;
  public topSpeedReachedKmh = 0;

  private readonly track: TrackSpline;
  private readonly _tempPos = new THREE.Vector3();

  constructor(
    spec: VehicleSpec,
    isPlayer: boolean,
    track: TrackSpline,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
    spawnT: number,
    spawnLateralOffset: number,
    externalRig?: LoadedVehicleRig | null,
  ) {
    this.spec = spec;
    this.isPlayer = isPlayer;
    this.track = track;

    const sample = track.getSampleAt(spawnT);
    const spawnX = sample.position.x + sample.right.x * spawnLateralOffset;
    const spawnZ = sample.position.z + sample.right.z * spawnLateralOffset;
    const spawnYaw = Math.atan2(sample.tangent.x, sample.tangent.z);

    this.state = createInitialVehicleState(spawnX, sample.position.y + 0.08, spawnZ, spawnYaw);
    this.lastProjection = track.projectPosition(spawnX, spawnZ, spawnT);
    this.visual = buildVehicleVisual(spec, textures, isSoftwareGl, externalRig);
    this.syncVisualTransform();
  }

  public resetToGrid(spawnT: number, spawnLateralOffset: number): void {
    const sample = this.track.getSampleAt(spawnT);
    const spawnX = sample.position.x + sample.right.x * spawnLateralOffset;
    const spawnZ = sample.position.z + sample.right.z * spawnLateralOffset;
    const spawnYaw = Math.atan2(sample.tangent.x, sample.tangent.z);

    this.state = createInitialVehicleState(spawnX, sample.position.y + 0.08, spawnZ, spawnYaw);
    this.lastProjection = this.track.projectPosition(spawnX, spawnZ, spawnT);
    this.topSpeedReachedKmh = 0;
    this.syncVisualTransform();
  }

  /**
   * Recovers vehicle cleanly onto the track centerline facing forward.
   */
  public recoverToTrack(): void {
    const proj = this.track.projectPosition(this.state.x, this.state.z, this.lastProjection.t);
    const yaw = Math.atan2(proj.tangent.x, proj.tangent.z);
    this.state = createInitialVehicleState(proj.point.x, proj.elevation + 0.08, proj.point.z, yaw);
    this.lastProjection = proj;
    this.syncVisualTransform();
  }

  public step(
    input: VehicleInput,
    dt: number,
    isWetSurface: boolean,
  ): { barrierImpactSpeed: number } {
    const subDt = dt / GAME_CONFIG.physicsSubsteps;
    let maxImpact = 0;

    for (let s = 0; s < GAME_CONFIG.physicsSubsteps; s++) {
      this.lastProjection = this.track.projectPosition(
        this.state.x,
        this.state.z,
        this.lastProjection.t,
      );

      // Slightly lower grip on track apron runoff or wet weather
      const onRunoff = this.lastProjection.distanceFromCenter > GAME_CONFIG.trackHalfWidth - 0.8;
      const wetFactor = isWetSurface ? 0.87 : 1.0;
      this.state.surfaceGripMultiplier = (onRunoff ? 0.78 : 1.0) * wetFactor;

      this.state = stepVehiclePhysics(
        this.state,
        input,
        this.spec,
        subDt,
        this.lastProjection.elevation + 0.08,
      );

      // Check track barrier boundary collision (asphalt halfWidth + 1.4m runoff shoulder)
      const maxAllowed = GAME_CONFIG.trackHalfWidth + 1.1;
      const hit = resolveBarrierCollision(
        this.state,
        this.lastProjection.point.x,
        this.lastProjection.point.z,
        this.lastProjection.right.x,
        this.lastProjection.right.z,
        this.lastProjection.lateralOffset,
        maxAllowed,
        GAME_CONFIG.wallBounceRestitution,
      );

      if (hit.collided && hit.impactSpeed > maxImpact) {
        maxImpact = hit.impactSpeed;
      }
    }

    if (this.state.speedKmh > this.topSpeedReachedKmh) {
      this.topSpeedReachedKmh = this.state.speedKmh;
    }

    this.syncVisualTransform();
    return { barrierImpactSpeed: maxImpact };
  }

  public syncVisualTransform(): void {
    this.visual.root.position.set(this.state.x, this.state.y, this.state.z);
    this.visual.root.rotation.set(0, this.state.yaw, 0);

    // Subtle track slope alignment along pitch
    const slopePitch = -Math.asin(
      THREE.MathUtils.clamp(this.lastProjection.tangent.y, -0.35, 0.35),
    );
    this.visual.chassisPivot.rotation.set(
      this.state.pitch + slopePitch,
      0,
      this.state.roll,
    );

    this.visual.wheelSystem.update(
      this.state.steerAngle,
      this.state.wheelSpinAngle,
      this.state.suspensionCompression,
    );

    if (this.visual.steeringWheelPivot) {
      this.visual.steeringWheelPivot.rotation.z = -this.state.steerAngle * 2.2;
    }

    if (this.visual.taillightMaterial) {
      this.visual.taillightMaterial.emissiveIntensity = this.state.braking ? 3.4 : 1.3;
    }
  }

  public setNightMode(enabled: boolean): void {
    if (this.visual.headlightBeamGroup) {
      this.visual.headlightBeamGroup.visible = enabled;
    }
  }

  public getWorldPosition(target = this._tempPos): THREE.Vector3 {
    return target.set(this.state.x, this.state.y, this.state.z);
  }
}
