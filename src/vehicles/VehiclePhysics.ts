import type { VehicleSpec } from '../config/VehicleConfig';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1; holding brake at rest selects reverse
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
  pitch: number;
  roll: number;
  suspensionCompression: [number, number, number, number]; // FL, FR, RL, RR in meters
  wheelSpinAngle: number;
  braking: boolean;
  surfaceGripMultiplier: number; // 1 dry asphalt, <1 wet/runoff
}

const GEAR_MAX_SPEEDS_KMH = [0, 68, 122, 178, 232, 282, 340];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Creates the neutral vehicle state used by both player and AI vehicles.
 */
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
 * Frame-rate independent, tyre-force vehicle integration.
 *
 * The model keeps the game's lightweight single-track/bicycle layout, but
 * replaces the old free-standing lateral velocity damping with front/rear
 * slip angles, axle cornering forces, load transfer, and a friction ellipse.
 * Longitudinal power and braking consume part of the same tyre grip budget
 * used for cornering, so hard braking while turning naturally widens the line.
 *
 * All calculations are in the vehicle's local forward/left axes until the
 * final world-space transform. No Three.js objects are used here.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  spec: VehicleSpec,
  dt: number,
  groundY: number,
): VehicleState {
  const stepDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.0001, 0.05);
  const mass = Math.max(1, spec.massKg);
  const wheelbase = Math.max(1, spec.wheelbase);
  const halfTrack = Math.max(0.25, spec.trackWidth * 0.5);
  const halfBase = wheelbase * 0.5;

  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const steerInput = clamp(input.steer, -1, 1);
  const handbrake = Boolean(input.handbrake);

  const sinYaw = Math.sin(state.yaw);
  const cosYaw = Math.cos(state.yaw);

  // Body-local velocity: forward (+Z) and left (+X).
  const forwardSpeed = state.vx * sinYaw + state.vz * cosYaw;
  const lateralSpeed = state.vx * cosYaw - state.vz * sinYaw;
  const totalSpeed = Math.hypot(forwardSpeed, lateralSpeed);
  const absForwardSpeed = Math.abs(forwardSpeed);
  const speedKmh = totalSpeed * 3.6;
  const topSpeedMs = Math.max(10, spec.topSpeedKmh / 3.6);
  const travelSign = forwardSpeed < -0.15 ? -1 : 1;

  // Steering progressively settles at speed rather than remaining equally
  // sensitive at 30 km/h and 300 km/h.
  const steeringLoad = Math.pow(absForwardSpeed * Math.max(0, spec.speedSteerFalloff), 1.25);
  const speedSteerFactor = 1 / (1 + steeringLoad);
  const targetSteer =
    steerInput * spec.maxSteerAngle * Math.max(0.28, speedSteerFactor);
  const steerResponse = steerInput === 0 ? 14.0 : 10.5;
  const steerAngle =
    state.steerAngle +
    (targetSteer - state.steerAngle) * (1 - Math.exp(-steerResponse * stepDt));

  // Engine force and braking. The torque curve tapers toward the configured
  // top speed; drag then settles the car close to its rated maximum.
  const speedRatio = clamp(absForwardSpeed / topSpeedMs, 0, 1.2);
  const torqueCurve = Math.max(0.075, 1 - 0.925 * Math.pow(speedRatio, 1.75));
  let engineForce = throttle * spec.maxEngineForce * torqueCurve;

  // At the limiter, stop adding drive force; aerodynamic drag remains active.
  if (forwardSpeed >= topSpeedMs) engineForce = 0;
  if (forwardSpeed <= -18) engineForce = Math.max(0, engineForce);

  let serviceBrakeForce = 0;
  let isBraking = false;
  if (brake > 0.01) {
    isBraking = true;
    const requestedBrake = brake * spec.maxBrakeForce;
    if (forwardSpeed > 0.65) {
      // Prevent a single integration step from pushing a moving car straight
      // through zero into reverse when the driver is still braking.
      serviceBrakeForce = -Math.min(requestedBrake, (mass * forwardSpeed) / stepDt);
    } else if (forwardSpeed < -0.65) {
      serviceBrakeForce = Math.min(requestedBrake, (mass * Math.abs(forwardSpeed)) / stepDt);
    } else if (throttle < 0.05) {
      // Brake-at-rest is the conventional reverse control used by this game.
      serviceBrakeForce = -brake * spec.reverseForce;
    }
  }

  let handbrakeForce = 0;
  if (handbrake && absForwardSpeed > 0.35) {
    isBraking = true;
    handbrakeForce =
      -Math.sign(forwardSpeed) * spec.maxBrakeForce * 0.34;
  }

  const rollingResistance =
    absForwardSpeed > 0.08
      ? -Math.sign(forwardSpeed) * Math.max(0, spec.rollingResistance)
      : 0;
  const aeroDrag =
    -forwardSpeed * Math.abs(forwardSpeed) * Math.max(0, spec.aeroDragCoeff);

  const totalLongitudinalForce =
    engineForce + serviceBrakeForce + handbrakeForce + rollingResistance + aeroDrag;
  const longitudinalAcceleration = totalLongitudinalForce / mass;

  // Aerodynamic load increases the normal force at speed. Acceleration and
  // braking transfer load between the axles; the total remains positive.
  const downforce = totalSpeed * totalSpeed * Math.max(0, spec.downforceCoeff);
  const totalNormalLoad = mass * 9.81 + downforce;
  const cgHeight = Math.max(0.32, spec.chassisHeight * 0.42);
  const staticFrontFraction = 0.52;
  const longitudinalLoadTransfer =
    (mass * longitudinalAcceleration * cgHeight) / wheelbase;
  const frontNormalLoad = clamp(
    totalNormalLoad * staticFrontFraction - longitudinalLoadTransfer,
    totalNormalLoad * 0.18,
    totalNormalLoad * 0.82,
  );
  const rearNormalLoad = Math.max(1, totalNormalLoad - frontNormalLoad);

  // The existing car setup stores grip as tuning coefficients rather than
  // a literal friction coefficient. Convert them to a stable tyre-surface
  // coefficient and apply wet/runoff grip to both axles.
  const surfaceGrip = clamp(state.surfaceGripMultiplier, 0.25, 1.15);
  const baseMu = clamp(spec.tireGrip / 11, 0.72, 1.48);
  const frontMu = baseMu * surfaceGrip;
  const normalRearMu = baseMu * surfaceGrip;
  const handbrakeRearMu =
    clamp(spec.driftGrip / 6.2, 0.38, 0.9) * surfaceGrip;
  const rearMu = handbrake ? Math.min(normalRearMu, handbrakeRearMu) : normalRearMu;

  // Front-engine road cars generally send less longitudinal demand through
  // the front axle under throttle, while braking is front-biased.
  const frontLongShare = totalLongitudinalForce < 0 ? 0.62 : 0.44;
  const frontLongForce = totalLongitudinalForce * frontLongShare;
  const rearLongForce = totalLongitudinalForce - frontLongForce;
  const frontFrictionLimit = frontMu * frontNormalLoad;
  const rearFrictionLimit = rearMu * rearNormalLoad;
  const frontLongUse = clamp(
    Math.abs(frontLongForce) / Math.max(1, frontFrictionLimit),
    0,
    0.98,
  );
  const rearLongUse = clamp(
    Math.abs(rearLongForce) / Math.max(1, rearFrictionLimit),
    0,
    0.98,
  );
  const frontLateralLimit =
    frontFrictionLimit * Math.sqrt(1 - frontLongUse * frontLongUse);
  const rearLateralLimit =
    rearFrictionLimit * Math.sqrt(1 - rearLongUse * rearLongUse);

  // Axle slip angles. The front wheels are steered; the rear wheels are not.
  // Cornering stiffness scales with vehicle mass and the authored grip tune.
  const frontAxle = wheelbase * 0.53;
  const rearAxle = wheelbase - frontAxle;
  const referenceSpeed = Math.max(2.5, absForwardSpeed);
  const frontLateralVelocity =
    lateralSpeed + state.angularVelocity * frontAxle;
  const rearLateralVelocity =
    lateralSpeed - state.angularVelocity * rearAxle;
  const frontSlipAngle =
    Math.atan2(frontLateralVelocity, referenceSpeed) - steerAngle * travelSign;
  const rearSlipAngle = Math.atan2(rearLateralVelocity, referenceSpeed);
  const speedGripFade = clamp(absForwardSpeed / 3.0, 0, 1);
  const corneringScale = clamp(spec.tireGrip / 13.4, 0.72, 1.2);
  const frontCorneringStiffness = mass * 25.5 * corneringScale;
  const rearCorneringStiffness = mass * 25.0 * corneringScale;

  const frontLateralForce = clamp(
    -frontCorneringStiffness * frontSlipAngle * speedGripFade,
    -frontLateralLimit,
    frontLateralLimit,
  );
  const rearLateralForce = clamp(
    -rearCorneringStiffness * rearSlipAngle * speedGripFade,
    -rearLateralLimit,
    rearLateralLimit,
  );

  // Lateral tyre force changes both side velocity and yaw. The yaw inertia is
  // estimated from the vehicle's wheelbase and track width; damping removes
  // residual oscillation without forcing the car back to the track tangent.
  const yawMoment =
    frontAxle * frontLateralForce - rearAxle * rearLateralForce;
  const yawInertia =
    Math.max(1, (mass * (wheelbase * wheelbase + spec.trackWidth * spec.trackWidth)) * 0.27);
  const yawAcceleration = yawMoment / yawInertia;
  let yawRate =
    (state.angularVelocity + yawAcceleration * stepDt) *
    Math.exp(-0.32 * stepDt);
  yawRate = clamp(yawRate, -3.6, 3.6);

  // Equations of motion in the rotating body frame. These cross-coupling
  // terms are important when the car is yawing while carrying lateral speed.
  const totalLateralForce = frontLateralForce + rearLateralForce;
  const forwardAcceleration =
    longitudinalAcceleration + yawRate * lateralSpeed;
  const lateralAcceleration =
    totalLateralForce / mass - yawRate * forwardSpeed;

  let nextForwardSpeed = forwardSpeed + forwardAcceleration * stepDt;
  let nextLateralSpeed = lateralSpeed + lateralAcceleration * stepDt;

  // Do not let reverse or forward speed grow without limit.
  nextForwardSpeed = clamp(nextForwardSpeed, -18, topSpeedMs * 1.015);
  if (
    throttle < 0.01 &&
    brake < 0.01 &&
    !handbrake &&
    Math.abs(nextForwardSpeed) < 0.12
  ) {
    nextForwardSpeed = 0;
  }
  if (Math.abs(nextLateralSpeed) < 0.025) {
    nextLateralSpeed = 0;
  }

  const nextYaw = state.yaw + yawRate * stepDt;
  const nextSin = Math.sin(nextYaw);
  const nextCos = Math.cos(nextYaw);
  const nextVx =
    nextForwardSpeed * nextSin + nextLateralSpeed * nextCos;
  const nextVz =
    nextForwardSpeed * nextCos - nextLateralSpeed * nextSin;
  const nextX = state.x + nextVx * stepDt;
  const nextZ = state.z + nextVz * stepDt;

  const slipRatio =
    Math.abs(nextLateralSpeed) / Math.max(4, Math.abs(nextForwardSpeed));
  const rearSlipMagnitude = Math.abs(rearSlipAngle);
  const isDrifting =
    (Math.abs(nextForwardSpeed) > 7 &&
      (slipRatio > 0.18 || rearSlipMagnitude > 0.17)) ||
    (handbrake && Math.abs(nextForwardSpeed) > 5);
  const driftIntensity = isDrifting
    ? clamp(
        Math.max(slipRatio - 0.11, rearSlipMagnitude * 0.6) * 2.1 +
          (handbrake ? 0.38 : 0),
        0,
        1,
      )
    : 0;

  // Chassis pitch and roll follow longitudinal and lateral acceleration.
  const targetPitch = clamp(-longitudinalAcceleration * 0.0022, -0.06, 0.06);
  const lateralG = yawRate * nextForwardSpeed;
  const targetRoll = clamp(lateralG * 0.0030, -0.085, 0.085);
  const pitch =
    state.pitch + (targetPitch - state.pitch) * (1 - Math.exp(-9.5 * stepDt));
  const roll =
    state.roll + (targetRoll - state.roll) * (1 - Math.exp(-9.0 * stepDt));

  const maxTravel = Math.max(0.01, spec.suspensionTravel);
  const compFL = clamp(-pitch * halfBase + roll * halfTrack, -maxTravel, maxTravel);
  const compFR = clamp(-pitch * halfBase - roll * halfTrack, -maxTravel, maxTravel);
  const compRL = clamp(pitch * halfBase + roll * halfTrack, -maxTravel, maxTravel);
  const compRR = clamp(pitch * halfBase - roll * halfTrack, -maxTravel, maxTravel);

  // Automatic 6-speed gearbox and rev response.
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

  const previousGearTop = gear > 1 ? GEAR_MAX_SPEEDS_KMH[gear - 1] * 0.72 : 0;
  const currentGearTop = gear > 0 ? GEAR_MAX_SPEEDS_KMH[gear] : 70;
  const gearFraction = clamp(
    (absKmh - previousGearTop) /
      Math.max(15, currentGearTop - previousGearTop),
    0,
    1,
  );
  const targetRpm =
    1100 +
    gearFraction * 6800 +
    (throttle > 0.1 && Math.abs(nextForwardSpeed) < 3 ? 1500 : 0);
  const rpm =
    state.rpm + (Math.min(8350, targetRpm) - state.rpm) * (1 - Math.exp(-12 * stepDt));

  const wheelAngularVelocity = nextForwardSpeed / Math.max(0.08, spec.wheelRadius);
  const wheelSpinAngle =
    state.wheelSpinAngle + wheelAngularVelocity * stepDt;
  const nextY =
    state.y + (groundY - state.y) * (1 - Math.exp(-18 * stepDt));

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
 * Resolves a track-wall collision in XZ using the sampled track right-normal.
 * The normal velocity is reflected inward and tangential velocity is damped
 * slightly to keep the car from skating along a barrier indefinitely.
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
  const clampedOffset = sign * maxAllowedOffset;
  state.x = centerX + rightX * clampedOffset;
  state.z = centerZ + rightZ * clampedOffset;

  const normalX = rightX * sign;
  const normalZ = rightZ * sign;
  const normalVelocity = state.vx * normalX + state.vz * normalZ;

  if (normalVelocity > 0) {
    state.vx -= (1 + clamp(restitution, 0, 1)) * normalVelocity * normalX;
    state.vz -= (1 + clamp(restitution, 0, 1)) * normalVelocity * normalZ;
    state.vx *= 0.94;
    state.vz *= 0.94;
    return { collided: true, impactSpeed: normalVelocity };
  }

  return { collided: false, impactSpeed: 0 };
}
