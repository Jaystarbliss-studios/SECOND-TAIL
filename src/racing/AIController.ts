import * as THREE from 'three';
import type { TrackSpline } from './TrackSpline';
import type { VehicleController } from '../vehicles/VehicleController';
import type { VehicleInput } from '../vehicles/VehiclePhysics';

export class AIController {
  private readonly track: TrackSpline;
  private readonly baseLaneOffset: number;
  private readonly skill: number;
  private readonly _targetPos = new THREE.Vector3();

  constructor(track: TrackSpline, baseLaneOffset: number, skill = 0.92) {
    this.track = track;
    this.baseLaneOffset = baseLaneOffset;
    this.skill = skill;
  }

  public computeInput(
    self: VehicleController,
    allVehicles: VehicleController[],
    selfRaceScore = 0,
    playerRaceScore = 0,
  ): VehicleInput {
    const s = self.state;
    const proj = self.lastProjection;

    // 1. Dynamic lookahead distance scales with speed
    const lookaheadMeters = THREE.MathUtils.clamp(16 + s.speedMs * 0.45, 16, 40);
    const lookaheadT = (proj.t + lookaheadMeters / this.track.totalLength) % 1;
    const targetSample = this.track.getSampleAt(lookaheadT);

    // 2. Check nearby vehicles for lateral spacing & overtaking avoidance
    let avoidanceOffset = 0;
    for (const other of allVehicles) {
      if (other === self) continue;
      const dx = other.state.x - s.x;
      const dz = other.state.z - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 13 && dist > 0.01) {
        const fwdX = Math.sin(s.yaw);
        const fwdZ = Math.cos(s.yaw);
        const aheadDot = (dx * fwdX + dz * fwdZ) / dist;
        if (aheadDot > 0.3) {
          // Vehicle ahead: swing decisively around its outside/inside
          const rightX = Math.cos(s.yaw);
          const rightZ = -Math.sin(s.yaw);
          const relRight = dx * rightX + dz * rightZ;
          avoidanceOffset += relRight >= 0 ? -3.8 : 3.8;
        }
      }
    }

    const desiredLateral = THREE.MathUtils.clamp(
      this.baseLaneOffset + avoidanceOffset,
      -5.8,
      5.8,
    );

    this._targetPos
      .copy(targetSample.position)
      .addScaledVector(targetSample.right, desiredLateral);

    // 3. Compute steering angle to target waypoint
    const toTargetX = this._targetPos.x - s.x;
    const toTargetZ = this._targetPos.z - s.z;
    const desiredYaw = Math.atan2(toTargetX, toTargetZ);
    let angleDiff = desiredYaw - s.yaw;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const steer = THREE.MathUtils.clamp(angleDiff * 2.25, -1, 1);

    // 4. Adaptive competitive pacing: keeps pack battles tight without teleporting
    const gap = playerRaceScore - selfRaceScore; // positive = AI is trailing player
    const paceBoost = THREE.MathUtils.clamp(1 + gap * 0.65, 0.94, 1.09);
    const effectiveSkill = this.skill * paceBoost;

    // 5. Look ahead for upcoming corner curvature to brake sharply before apex
    const brakeLookT = (proj.t + 42 / this.track.totalLength) % 1;
    const midLookT = (proj.t + 22 / this.track.totalLength) % 1;
    const maxCurv = Math.max(
      Math.abs(this.track.getSampleAt(midLookT).curvature),
      Math.abs(this.track.getSampleAt(brakeLookT).curvature),
    );

    const cornerLimitMs =
      maxCurv > 0.004
        ? THREE.MathUtils.clamp((1.54 / Math.sqrt(maxCurv)) * effectiveSkill, 25, 88)
        : 96 * effectiveSkill;

    let throttle = THREE.MathUtils.clamp(effectiveSkill, 0.9, 1.0);
    let brake = 0;

    if (s.speedMs > cornerLimitMs + 4.0) {
      throttle = 0;
      brake = THREE.MathUtils.clamp((s.speedMs - cornerLimitMs) / 14, 0.28, 0.95);
    } else if (s.speedMs > cornerLimitMs) {
      throttle = 0.55;
    }

    // Only ease slightly on sharp turns at high speed
    if (Math.abs(angleDiff) > 0.56 && s.speedMs > 28) {
      throttle *= 0.72;
    }

    return {
      throttle,
      brake,
      steer,
      handbrake: false,
    };
  }
}
