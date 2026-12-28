import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_VEHICLE_SPEC } from '../config/VehicleConfig';
import {
  createInitialVehicleState,
  resolveBarrierCollision,
  stepVehiclePhysics,
} from './VehiclePhysics';

test('vehicle accelerates forward and shifts up gears smoothly', () => {
  let state = createInitialVehicleState(0, 0, 0, 0);
  const input = { throttle: 1, brake: 0, steer: 0, handbrake: false };

  for (let i = 0; i < 180; i++) {
    state = stepVehiclePhysics(state, input, PLAYER_VEHICLE_SPEC, 1 / 60, 0);
  }

  assert.ok(state.speedKmh > 100, `Expected speed > 100 km/h, got ${state.speedKmh}`);
  assert.ok(state.gear >= 3, `Expected gear >= 3, got ${state.gear}`);
  assert.ok(state.z > 40, `Expected forward +Z travel, got ${state.z}`);
  assert.ok(state.wheelSpinAngle > 10, 'Expected wheel rotation to advance');
});

test('braking slows vehicle and engages reverse when stopped', () => {
  let state = createInitialVehicleState(0, 0, 0, 0);
  // Build up forward speed
  for (let i = 0; i < 60; i++) {
    state = stepVehiclePhysics(
      state,
      { throttle: 1, brake: 0, steer: 0, handbrake: false },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }
  const peakSpeed = state.forwardSpeed;
  assert.ok(peakSpeed > 10);

  // Brake to stop
  for (let i = 0; i < 90; i++) {
    state = stepVehiclePhysics(
      state,
      { throttle: 0, brake: 1, steer: 0, handbrake: false },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }

  assert.ok(state.forwardSpeed < 0, `Expected reverse speed < 0, got ${state.forwardSpeed}`);
  assert.equal(state.gear, -1);
});

test('speed-dependent steering reduces steer angle at high velocity', () => {
  let slowState = createInitialVehicleState(0, 0, 0, 0);
  slowState.vx = 0;
  slowState.vz = 8; // ~29 km/h
  for (let i = 0; i < 30; i++) {
    slowState = stepVehiclePhysics(
      slowState,
      { throttle: 0.4, brake: 0, steer: 1, handbrake: false },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }

  let fastState = createInitialVehicleState(0, 0, 0, 0);
  fastState.vx = 0;
  fastState.vz = 65; // ~234 km/h
  for (let i = 0; i < 30; i++) {
    fastState = stepVehiclePhysics(
      fastState,
      { throttle: 1, brake: 0, steer: 1, handbrake: false },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }

  assert.ok(
    Math.abs(fastState.steerAngle) < Math.abs(slowState.steerAngle),
    `Expected smaller steer angle at high speed (${fastState.steerAngle} vs ${slowState.steerAngle})`,
  );
});

test('handbrake initiates drift state and increases slip', () => {
  let state = createInitialVehicleState(0, 0, 0, 0);
  state.vz = 32; // ~115 km/h

  for (let i = 0; i < 20; i++) {
    state = stepVehiclePhysics(
      state,
      { throttle: 0.6, brake: 0, steer: 1, handbrake: true },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }

  assert.equal(state.isDrifting, true);
  assert.ok(state.driftIntensity > 0.2, `Expected drift intensity > 0.2, got ${state.driftIntensity}`);
});

test('barrier collision clamps lateral position and bounces outward velocity', () => {
  const state = createInitialVehicleState(12, 0, 0, 0);
  state.vx = 18; // Moving right into barrier (+X)
  state.vz = 20;

  const result = resolveBarrierCollision(
    state,
    0,
    0,
    1,
    0,
    12,
    8.5,
    0.35,
  );

  assert.equal(result.collided, true);
  assert.ok(result.impactSpeed > 15);
  assert.equal(state.x, 8.5);
  assert.ok(state.vx < 0, 'Expected velocity to rebound inward');
});


test('tyre forces produce a stable left turn without teleporting the car', () => {
  let state = createInitialVehicleState(0, 0, 0, 0);
  state.vz = 25;

  for (let i = 0; i < 60; i++) {
    state = stepVehiclePhysics(
      state,
      { throttle: 0.25, brake: 0, steer: 0.32, handbrake: false },
      PLAYER_VEHICLE_SPEC,
      1 / 60,
      0,
    );
  }

  assert.ok(state.yaw > 0, `Expected positive left-turn yaw, got ${state.yaw}`);
  assert.ok(state.speedKmh > 40, `Expected the car to retain speed, got ${state.speedKmh}`);
  assert.ok(Number.isFinite(state.lateralSpeed));
  assert.ok(Math.abs(state.angularVelocity) < 3.6);
});

test('wet surfaces reduce available tyre grip compared with dry asphalt', () => {
  const runTurn = (grip: number) => {
    let state = createInitialVehicleState(0, 0, 0, 0);
    state.vz = 28;
    state.surfaceGripMultiplier = grip;
    for (let i = 0; i < 45; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 0.1, brake: 0, steer: 0.42, handbrake: false },
        PLAYER_VEHICLE_SPEC,
        1 / 60,
        0,
      );
    }
    return state;
  };

  const dry = runTurn(1);
  const wet = runTurn(0.52);
  assert.ok(
    Math.abs(dry.angularVelocity) > Math.abs(wet.angularVelocity),
    `Expected lower wet-weather yaw response (${dry.angularVelocity} dry vs ${wet.angularVelocity} wet)`,
  );
});

test('physics results remain close at 60 Hz and 120 Hz integration rates', () => {
  const run = (dt: number, steps: number) => {
    let state = createInitialVehicleState(0, 0, 0, 0);
    for (let i = 0; i < steps; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 0.8, brake: 0, steer: 0.12, handbrake: false },
        PLAYER_VEHICLE_SPEC,
        dt,
        0,
      );
    }
    return state;
  };

  const at60 = run(1 / 60, 60);
  const at120 = run(1 / 120, 120);
  assert.ok(Math.abs(at60.speedKmh - at120.speedKmh) < 2.5);
  assert.ok(Math.abs(at60.yaw - at120.yaw) < 0.08);
});
