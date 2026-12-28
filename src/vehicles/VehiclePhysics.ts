import type { VehicleSpec } from '../config/VehicleConfig';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number; // radians, 0 faces +Z, +yaw turns toward +X (left)
  angularVelocity: number;
  steerAngle: number;
  speedMs: number;
  speedKmh: number;
  forwardSpeed: number;
  lateralSpeed: number;
  gear: number; // -1 = R, 0 = N, 1..6
  rpm: number; // 900..8200
  isDrifting: boolean;
  driftIntensity: number; // 0..1
  pitch: number; // radians (nose up/down from accel/brake)
  roll: number; // radians (body roll from lateral G)
  suspensionCompression: [number, number, number, number]; // FL, FR, RL, RR in meters
  wheelSpinAngle: number;
  braking: boolean;
  surfaceGripMultiplier: number; // 1.0 dry asphalt, 0.85 wet, 0.68 grass runoff
}

const GEAR_MAX_SPEEDS_KMH = [0, 68, 122, 178, 232, 282, 340];

export function createInitialVehicleState(
  x: number,
  y: number,
  z: number,
  yaw: number,
): VehicleState {
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    yaw,
    angularVelocity: 0,
    steerAngle: 0,
    speedMs: 0,
    speedKmh: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    gear: 1,
    rpm: 1100,
    isDrifting: false,
    driftIntensity: 0,
    pitch: 0,
    roll: 0,
    suspensionCompression: [0, 0, 0, 0],
    wheelSpinAngle: 0,
    braking: false,
    surfaceGripMultiplier: 1.0,
  };
}

/**
 * Pure physics integration step for a racing car.
 * Decoupled from Three.js scene graph for deterministic testing and frame-rate independence.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  spec: VehicleSpec,
  dt: number,
  groundY: number,
): VehicleState {
  const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);

  const sinYaw = Math.sin(state.yaw);
  const cosYaw = Math.cos(state.yaw);
  // Forward unit vector in XZ: (sinYaw, cosYaw)
  // Left unit vector in XZ: (cosYaw, -sinYaw)
  const forwardSpeed = state.vx * sinYaw + state.vz * cosYaw;
  const lateralSpeed = state.vx * cosYaw - state.vz * sinYaw;
  const totalSpeed = Math.hypot(state.vx, state.vz);
  const speedKmh = totalSpeed * 3.6;

  // 1. Speed-dependent steering sensitivity
  const speedFactor = 1 / (1 + Math.pow(Math.abs(forwardSpeed) * spec.speedSteerFalloff, 1.35));
  const targetSteer = input.steer * spec.maxSteerAngle * Math.max(0.24, speedFactor);
  const steerLerpRate = input.steer !== 0 ? 9.5 : 13.0;
  const steerAngle =
    state.steerAngle + (targetSteer - state.steerAngle) * (1 - Math.exp(-steerLerpRate * clampedDt));

  // 2. Longitudinal drive / brake / reverse forces
  const topSpeedMs = spec.topSpeedKmh / 3.6;
  let longForce = 0;
  let isBraking = false;

  if (input.throttle > 0.01) {
    // Punchy torque curve that pulls strongly up to 320+ km/h
    const speedRatio = Math.min(1, Math.max(0, forwardSpeed / topSpeedMs));
    const torqueCurve = Math.max(0.28, 1 - Math.pow(speedRatio, 1.9));
    longForce += input.throttle * spec.maxEngineForce * torqueCurve;
  }

  if (input.brake > 0.01) {
    if (forwardSpeed > 1.2) {
      longForce -= input.brake * spec.maxBrakeForce;
      isBraking = true;
    } else {
      // Engage reverse when nearly stopped
      const reverseLimit = 18; // ~65 km/h max reverse
      if (forwardSpeed > -reverseLimit) {
        longForce -= input.brake * spec.reverseForce;
      }
      isBraking = true;
    }
  }

  if (input.handbrake) {
    isBraking = true;
    longForce -= Math.sign(forwardSpeed) * spec.maxBrakeForce * 0.42;
  }

  // Rolling resistance + quadratic aerodynamic drag
  const rollingResist =
    Math.abs(forwardSpeed) > 0.08 ? -Math.sign(forwardSpeed) * spec.rollingResistance : 0;
  const aeroDrag = -forwardSpeed * Math.abs(forwardSpeed) * spec.aeroDragCoeff;
  const totalLongForce = longForce + rollingResist + aeroDrag;

  // 3. Lateral tire grip & drifting mechanics
  const downforce = totalSpeed * totalSpeed * spec.downforceCoeff;
  const normalForce = spec.massKg * 9.81 + downforce;
  const gripBase = input.handbrake ? spec.driftGrip : spec.tireGrip;
  const effectiveGrip = gripBase * state.surfaceGripMultiplier * (1 + downforce / (spec.massKg * 22));

  //Lateral damping force opposes sideways velocity
  const maxLateralAccel = effectiveGrip * 2.35;
  const desiredLatAccel = -lateralSpeed * effectiveGrip;
  const latAccel = Math.max(-maxLateralAccel, Math.min(maxLateralAccel, desiredLatAccel));

  const longAccel = totalLongForce / spec.massKg;

  let nextForwardSpeed = forwardSpeed + longAccel * clampedDt;
  let nextLateralSpeed = lateralSpeed + latAccel * clampedDt;

  // Snap tiny creep to zero when no throttle/brake
  if (input.throttle < 0.01 && input.brake < 0.01 && Math.abs(nextForwardSpeed) < 0.15) {
    nextForwardSpeed = 0;
  }
  if (Math.abs(nextLateralSpeed) < 0.03) {
    nextLateralSpeed = 0;
  }

  // 4. Bicycle-model yaw rate + drift oversteer torque
  let yawRate = 0;
  if (Math.abs(nextForwardSpeed) > 0.25) {
    const dirSign = nextForwardSpeed >= 0 ? 1 : -1;
    const bicycleYaw = (Math.abs(nextForwardSpeed) / spec.wheelbase) * Math.tan(steerAngle) * dirSign;
    const driftBoost = input.handbrake ? 1.38 : 1.0;
    const targetYawRate = bicycleYaw * driftBoost;
    const yawResp = input.handbrake ? 7.5 : 12.0;
    yawRate = state.angularVelocity + (targetYawRate - state.angularVelocity) * (1 - Math.exp(-yawResp * clampedDt));
  } else {
    yawRate = state.angularVelocity * Math.exp(-10 * clampedDt);
  }

  const nextYaw = state.yaw + yawRate * clampedDt;
  const nSin = Math.sin(nextYaw);
  const nCos = Math.cos(nextYaw);

  const nextVx = nextForwardSpeed * nSin + nextLateralSpeed * nCos;
  const nextVz = nextForwardSpeed * nCos - nextLateralSpeed * nSin;

  const nextX = state.x + nextVx * clampedDt;
  const nextZ = state.z + nextVz * clampedDt;

  // 5. Drift detection for tire smoke & audio screech
  const slipRatio = Math.abs(nextLateralSpeed) / Math.max(4, Math.abs(nextForwardSpeed));
  const isDrifting =
    (Math.abs(nextForwardSpeed) > 7 && slipRatio > 0.19) ||
    (input.handbrake && Math.abs(nextForwardSpeed) > 5);
  const driftIntensity = isDrifting
    ? Math.min(1, Math.max(0, slipRatio - 0.12) * 2.2 + (input.handbrake ? 0.42 : 0))
    : 0;

  // 6. Weight transfer (pitch & roll) + 4-corner suspension compression
  const targetPitch = Math.max(-0.045, Math.min(0.045, -longAccel * 0.0024));
  const lateralG = yawRate * nextForwardSpeed;
  const targetRoll = Math.max(-0.065, Math.min(0.065, lateralG * 0.0032));

  const pitch = state.pitch + (targetPitch - state.pitch) * (1 - Math.exp(-9 * clampedDt));
  const roll = state.roll + (targetRoll - state.roll) * (1 - Math.exp(-9 * clampedDt));

  const maxTravel = spec.suspensionTravel;
  const halfTrack = spec.trackWidth * 0.5;
  const halfBase = spec.wheelbase * 0.5;
  // Compression positive = wheel pushes up into wheel well
  const compFL = Math.max(-maxTravel, Math.min(maxTravel, -pitch * halfBase + roll * halfTrack));
  const compFR = Math.max(-maxTravel, Math.min(maxTravel, -pitch * halfBase - roll * halfTrack));
  const compRL = Math.max(-maxTravel, Math.min(maxTravel, pitch * halfBase + roll * halfTrack));
  const compRR = Math.max(-maxTravel, Math.min(maxTravel, pitch * halfBase - roll * halfTrack));

  // 7. Gearbox & RPM simulation
  const absKmh = Math.abs(nextForwardSpeed) * 3.6;
  let gear = 1;
  if (nextForwardSpeed < -0.5) {
    gear = -1;
  } else {
    for (let g = 1; g < GEAR_MAX_SPEEDS_KMH.length; g++) {
      if (absKmh <= GEAR_MAX_SPEEDS_KMH[g] || g === GEAR_MAX_SPEEDS_KMH.length - 1) {
        gear = g;
        break;
      }
    }
  }

  const prevGearTop = gear > 1 ? GEAR_MAX_SPEEDS_KMH[gear - 1] * 0.72 : 0;
  const currGearTop = gear > 0 ? GEAR_MAX_SPEEDS_KMH[gear] : 70;
  const gearFrac = Math.max(0, Math.min(1, (absKmh - prevGearTop) / Math.max(15, currGearTop - prevGearTop)));
  const targetRpm = 1100 + gearFrac * 6800 + (input.throttle > 0.1 && Math.abs(nextForwardSpeed) < 3 ? 1600 : 0);
  const rpm = state.rpm + (Math.min(8350, targetRpm) - state.rpm) * (1 - Math.exp(-12 * clampedDt));

  // 8. Wheel angular spin
  const wheelAngularVel = nextForwardSpeed / spec.wheelRadius;
  const wheelSpinAngle = state.wheelSpinAngle + wheelAngularVel * clampedDt;

  // Smooth ground height tracking
  const nextY = state.y + (groundY - state.y) * (1 - Math.exp(-18 * clampedDt));

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    vx: nextVx,
    vz: nextVz,
    yaw: nextYaw,
    angularVelocity: yawRate,
    steerAngle,
    speedMs: Math.hypot(nextVx, nextVz),
    speedKmh: Math.hypot(nextVx, nextVz) * 3.6,
    forwardSpeed: nextForwardSpeed,
    lateralSpeed: nextLateralSpeed,
    gear,
    rpm,
    isDrifting,
    driftIntensity,
    pitch,
    roll,
    suspensionCompression: [compFL, compFR, compRL, compRR],
    wheelSpinAngle,
    braking: isBraking,
    surfaceGripMultiplier: state.surfaceGripMultiplier,
  };
}

/**
 * Resolves barrier boundary collision in XZ using the track right-normal.
 */
export function resolveBarrierCollision(
  state: VehicleState,
  centerX: number,
  centerZ: number,
  rightX: number,
  rightZ: number,
  lateralOffset: number,
  maxAllowedOffset: number,
  restitution: number,
): { collided: boolean; impactSpeed: number } {
  const absOffset = Math.abs(lateralOffset);
  if (absOffset <= maxAllowedOffset) {
    return { collided: false, impactSpeed: 0 };
  }

  const sign = Math.sign(lateralOffset) || 1;
  // Push vehicle cleanly inside the barrier
  const clampedOffset = sign * maxAllowedOffset;
  state.x = centerX + rightX * clampedOffset;
  state.z = centerZ + rightZ * clampedOffset;

  // Compute velocity along outward wall normal
  const normalX = rightX * sign;
  const normalZ = rightZ * sign;
  const vn = state.vx * normalX + state.vz * normalZ;

  if (vn > 0) {
    state.vx -= (1 + restitution) * vn * normalX;
    state.vz -= (1 + restitution) * vn * normalZ;
    // Slight scrape friction along the barrier
    state.vx *= 0.92;
    state.vz *= 0.92;
    return { collided: true, impactSpeed: vn };
  }

  return { collided: false, impactSpeed: 0 };
}
