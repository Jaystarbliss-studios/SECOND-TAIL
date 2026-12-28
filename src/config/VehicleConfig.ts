export interface VehicleSpec {
  id: string;
  name: string;
  number: string;
  paintHex: number;
  accentHex: number;
  caliperHex: number;
  massKg: number;
  wheelbase: number; // meters front-to-rear axle
  trackWidth: number; // meters left-to-right wheel center
  wheelRadius: number;
  wheelWidth: number;
  chassisLength: number;
  chassisWidth: number;
  chassisHeight: number;
  groundClearance: number;
  maxEngineForce: number; // Newtons
  maxBrakeForce: number;
  reverseForce: number;
  topSpeedKmh: number;
  maxSteerAngle: number; // radians
  speedSteerFalloff: number; // higher = gentler steering at high speed
  tireGrip: number; // lateral cornering stiffness
  driftGrip: number; // lateral grip when handbrake engaged
  rollingResistance: number;
  aeroDragCoeff: number;
  downforceCoeff: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  suspensionTravel: number;
  aiBaseSkill?: number; // 0.85 - 1.02 pace multiplier
  aiLaneOffset?: number; // preferred lateral offset in meters
}

export const PLAYER_VEHICLE_SPEC: VehicleSpec = {
  id: 'player_gt',
  name: 'Valkyrie GT-R',
  number: '01',
  paintHex: 0xc81d25, // Rosso Corsa / Metallic Crimson
  accentHex: 0x181a1f,
  caliperHex: 0xf59e0b,
  massKg: 1320,
  wheelbase: 2.74,
  trackWidth: 1.78,
  wheelRadius: 0.35,
  wheelWidth: 0.29,
  chassisLength: 4.56,
  chassisWidth: 1.96,
  chassisHeight: 1.24,
  groundClearance: 0.14,
  maxEngineForce: 24800,
  maxBrakeForce: 30000,
  reverseForce: 9600,
  topSpeedKmh: 326,
  maxSteerAngle: 0.56,
  speedSteerFalloff: 0.019,
  tireGrip: 13.4,
  driftGrip: 3.8,
  rollingResistance: 185,
  aeroDragCoeff: 0.28,
  downforceCoeff: 3.6,
  suspensionStiffness: 40,
  suspensionDamping: 6.5,
  suspensionTravel: 0.12,
};

export const AI_VEHICLE_SPECS: VehicleSpec[] = [
  {
    ...PLAYER_VEHICLE_SPEC,
    id: 'opponent_gt_silver',
    name: 'Apex Silver V8',
    number: '07',
    paintHex: 0xb8c2d0, // Liquid Silver
    accentHex: 0x12151a,
    caliperHex: 0xef4444,
    topSpeedKmh: 322,
    maxEngineForce: 24200,
    aiBaseSkill: 1.03,
    aiLaneOffset: -2.2,
  },
  {
    ...PLAYER_VEHICLE_SPEC,
    id: 'opponent_gt_amber',
    name: 'Solstice GT3',
    number: '24',
    paintHex: 0xe65c1c, // Sunset Orange
    accentHex: 0x15171c,
    caliperHex: 0xfbbf24,
    topSpeedKmh: 316,
    maxEngineForce: 23600,
    aiBaseSkill: 0.99,
    aiLaneOffset: 2.3,
  },
  {
    ...PLAYER_VEHICLE_SPEC,
    id: 'opponent_gt_cobalt',
    name: 'Borealis RS',
    number: '88',
    paintHex: 0x1d4ed8, // Deep Cobalt Blue
    accentHex: 0x0f1218,
    caliperHex: 0x22d3ee,
    topSpeedKmh: 310,
    maxEngineForce: 23000,
    aiBaseSkill: 0.95,
    aiLaneOffset: -0.4,
  },
];
