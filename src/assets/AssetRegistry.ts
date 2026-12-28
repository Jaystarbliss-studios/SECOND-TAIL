export interface VehicleAssetEntry {
  id: string;
  label: string;
  /** Relative URL under public/, e.g. '/assets/vehicles/gt_supercar.glb'. Set to null to use procedural GT model. */
  modelUrl: string | null;
  targetLengthMeters: number;
  wheelNodeNames: {
    fl: string;
    fr: string;
    rl: string;
    rr: string;
  };
  steeringWheelNodeName?: string;
}

export interface EnvironmentAssetEntry {
  id: string;
  category: 'environment' | 'roads' | 'vegetation' | 'textures' | 'hdri' | 'audio' | 'effects';
  assetUrl: string | null;
  targetHeightMeters?: number;
}

/**
 * Central asset manifest for SECOND TAIL.
 *
 * By default all entries point to `null` (100% zero-404 procedural generation).
 * To swap in a downloaded GLB/glTF model or HDRI from Mint, Quaternius, Poly Haven,
 * or ambientCG, place the file in `public/assets/<category>/` and set its URL here.
 */
export const ASSET_REGISTRY: {
  vehicles: Record<string, VehicleAssetEntry>;
  environment: Record<string, EnvironmentAssetEntry>;
} = {
  vehicles: {
    player_gt: {
      id: 'player_gt',
      label: 'Player GT Supercar',
      modelUrl: null,
      targetLengthMeters: 4.56,
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
      steeringWheelNodeName: 'SteeringWheel',
    },
    opponent_gt_silver: {
      id: 'opponent_gt_silver',
      label: 'Opponent Silver V8',
      modelUrl: null,
      targetLengthMeters: 4.56,
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
    opponent_gt_amber: {
      id: 'opponent_gt_amber',
      label: 'Opponent Solstice GT3',
      modelUrl: null,
      targetLengthMeters: 4.56,
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
    opponent_gt_cobalt: {
      id: 'opponent_gt_cobalt',
      label: 'Opponent Borealis RS',
      modelUrl: null,
      targetLengthMeters: 4.56,
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
  },
  environment: {
    pine_tree: {
      id: 'pine_tree',
      category: 'vegetation',
      assetUrl: null,
      targetHeightMeters: 11,
    },
    boulder: {
      id: 'boulder',
      category: 'environment',
      assetUrl: null,
      targetHeightMeters: 2.8,
    },
    grandstand: {
      id: 'grandstand',
      category: 'environment',
      assetUrl: null,
      targetHeightMeters: 14,
    },
    asphalt_albedo: {
      id: 'asphalt_albedo',
      category: 'textures',
      assetUrl: null,
    },
    circuit_hdri: {
      id: 'circuit_hdri',
      category: 'hdri',
      assetUrl: null,
    },
  },
};
