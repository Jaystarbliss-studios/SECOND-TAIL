import { ALL_VEHICLE_CATALOG, type VehicleCatalogRecord } from './vehicleCatalogData';
import type { VehicleRigMode } from './glbInspector';

export interface VehicleAssetEntry {
  id: string;
  catalogId?: string;
  label: string;
  /** Relative URL under public/, e.g. '/assets/vehicles/realistic-modern-car.glb'. Set to null to use procedural GT model. */
  modelUrl: string | null;
  targetLengthMeters: number;
  forwardYawOffset: number;
  rigMode: VehicleRigMode;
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

export interface LocalAmbientCGMaterialEntry {
  id: string;
  title: string;
  category: 'asphalt' | 'road' | 'gravel' | 'grass' | 'ground' | 'concrete';
  basePath: string;
  previewUrl: string;
  colorUrl: string;
  normalGlUrl: string;
  roughnessUrl: string;
  aoUrl: string | null;
  displacementUrl: string;
  defaultRepeat: [number, number];
  sourceUrl: string;
  licence: 'CC0-1.0';
}

export interface LocalPolyHavenHDRIEntry {
  id: string;
  title: string;
  url: string;
  resolution: '2k';
  sourceUrl: string;
  licence: 'CC0-1.0';
  mood: 'daylight' | 'sunset' | 'overcast';
}

export const LOCAL_AMBIENTCG_MATERIALS: LocalAmbientCGMaterialEntry[] = [
  {
    id: 'Asphalt033',
    title: 'Asphalt 033',
    category: 'asphalt',
    basePath: '/assets/textures/ambientcg/Asphalt033',
    previewUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033.png',
    colorUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_Displacement.jpg',
    defaultRepeat: [2, 1],
    sourceUrl: 'https://ambientcg.com/a/Asphalt033',
    licence: 'CC0-1.0',
  },
  {
    id: 'Road012A',
    title: 'Road 012 A (Marked)',
    category: 'road',
    basePath: '/assets/textures/ambientcg/Road012A',
    previewUrl: '/assets/textures/ambientcg/Road012A/Road012A.png',
    colorUrl: '/assets/textures/ambientcg/Road012A/Road012A_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Road012A/Road012A_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Road012A/Road012A_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Road012A/Road012A_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Road012A/Road012A_1K-JPG_Displacement.jpg',
    defaultRepeat: [1, 1],
    sourceUrl: 'https://ambientcg.com/a/Road012A',
    licence: 'CC0-1.0',
  },
  {
    id: 'Road007',
    title: 'Road 007 (Twin Lane)',
    category: 'road',
    basePath: '/assets/textures/ambientcg/Road007',
    previewUrl: '/assets/textures/ambientcg/Road007/Road007.png',
    colorUrl: '/assets/textures/ambientcg/Road007/Road007_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Road007/Road007_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Road007/Road007_1K-JPG_Roughness.jpg',
    aoUrl: null,
    displacementUrl: '/assets/textures/ambientcg/Road007/Road007_1K-JPG_Displacement.jpg',
    defaultRepeat: [1, 1],
    sourceUrl: 'https://ambientcg.com/a/Road007',
    licence: 'CC0-1.0',
  },
  {
    id: 'Road008A',
    title: 'Road 008 A',
    category: 'road',
    basePath: '/assets/textures/ambientcg/Road008A',
    previewUrl: '/assets/textures/ambientcg/Road008A/Road008A.png',
    colorUrl: '/assets/textures/ambientcg/Road008A/Road008A_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Road008A/Road008A_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Road008A/Road008A_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Road008A/Road008A_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Road008A/Road008A_1K-JPG_Displacement.jpg',
    defaultRepeat: [1, 1],
    sourceUrl: 'https://ambientcg.com/a/Road008A',
    licence: 'CC0-1.0',
  },
  {
    id: 'Road013A',
    title: 'Road 013 A',
    category: 'road',
    basePath: '/assets/textures/ambientcg/Road013A',
    previewUrl: '/assets/textures/ambientcg/Road013A/Road013A.png',
    colorUrl: '/assets/textures/ambientcg/Road013A/Road013A_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Road013A/Road013A_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Road013A/Road013A_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Road013A/Road013A_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Road013A/Road013A_1K-JPG_Displacement.jpg',
    defaultRepeat: [1, 1],
    sourceUrl: 'https://ambientcg.com/a/Road013A',
    licence: 'CC0-1.0',
  },
  {
    id: 'Gravel023',
    title: 'Gravel 023',
    category: 'gravel',
    basePath: '/assets/textures/ambientcg/Gravel023',
    previewUrl: '/assets/textures/ambientcg/Gravel023/Gravel023.png',
    colorUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_Displacement.jpg',
    defaultRepeat: [3, 1],
    sourceUrl: 'https://ambientcg.com/a/Gravel023',
    licence: 'CC0-1.0',
  },
  {
    id: 'Gravel022',
    title: 'Gravel 022',
    category: 'gravel',
    basePath: '/assets/textures/ambientcg/Gravel022',
    previewUrl: '/assets/textures/ambientcg/Gravel022/Gravel022.png',
    colorUrl: '/assets/textures/ambientcg/Gravel022/Gravel022_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Gravel022/Gravel022_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Gravel022/Gravel022_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Gravel022/Gravel022_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Gravel022/Gravel022_1K-JPG_Displacement.jpg',
    defaultRepeat: [3, 1],
    sourceUrl: 'https://ambientcg.com/a/Gravel022',
    licence: 'CC0-1.0',
  },
  {
    id: 'Gravel026',
    title: 'Gravel 026',
    category: 'gravel',
    basePath: '/assets/textures/ambientcg/Gravel026',
    previewUrl: '/assets/textures/ambientcg/Gravel026/Gravel026.png',
    colorUrl: '/assets/textures/ambientcg/Gravel026/Gravel026_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Gravel026/Gravel026_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Gravel026/Gravel026_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Gravel026/Gravel026_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Gravel026/Gravel026_1K-JPG_Displacement.jpg',
    defaultRepeat: [3, 1],
    sourceUrl: 'https://ambientcg.com/a/Gravel026',
    licence: 'CC0-1.0',
  },
  {
    id: 'Grass001',
    title: 'Grass 001',
    category: 'grass',
    basePath: '/assets/textures/ambientcg/Grass001',
    previewUrl: '/assets/textures/ambientcg/Grass001/Grass001.png',
    colorUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_Displacement.jpg',
    defaultRepeat: [72, 72],
    sourceUrl: 'https://ambientcg.com/a/Grass001',
    licence: 'CC0-1.0',
  },
  {
    id: 'Grass003',
    title: 'Grass 003',
    category: 'grass',
    basePath: '/assets/textures/ambientcg/Grass003',
    previewUrl: '/assets/textures/ambientcg/Grass003/Grass003.png',
    colorUrl: '/assets/textures/ambientcg/Grass003/Grass003_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Grass003/Grass003_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Grass003/Grass003_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Grass003/Grass003_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Grass003/Grass003_1K-JPG_Displacement.jpg',
    defaultRepeat: [72, 72],
    sourceUrl: 'https://ambientcg.com/a/Grass003',
    licence: 'CC0-1.0',
  },
  {
    id: 'Grass004',
    title: 'Grass 004',
    category: 'grass',
    basePath: '/assets/textures/ambientcg/Grass004',
    previewUrl: '/assets/textures/ambientcg/Grass004/Grass004.png',
    colorUrl: '/assets/textures/ambientcg/Grass004/Grass004_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Grass004/Grass004_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Grass004/Grass004_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Grass004/Grass004_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Grass004/Grass004_1K-JPG_Displacement.jpg',
    defaultRepeat: [72, 72],
    sourceUrl: 'https://ambientcg.com/a/Grass004',
    licence: 'CC0-1.0',
  },
  {
    id: 'Ground081',
    title: 'Ground 081',
    category: 'ground',
    basePath: '/assets/textures/ambientcg/Ground081',
    previewUrl: '/assets/textures/ambientcg/Ground081/Ground081.png',
    colorUrl: '/assets/textures/ambientcg/Ground081/Ground081_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Ground081/Ground081_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Ground081/Ground081_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Ground081/Ground081_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Ground081/Ground081_1K-JPG_Displacement.jpg',
    defaultRepeat: [64, 64],
    sourceUrl: 'https://ambientcg.com/a/Ground081',
    licence: 'CC0-1.0',
  },
  {
    id: 'Ground079S',
    title: 'Ground 079 S (Rocky)',
    category: 'ground',
    basePath: '/assets/textures/ambientcg/Ground079S',
    previewUrl: '/assets/textures/ambientcg/Ground079S/Ground079S.png',
    colorUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_Displacement.jpg',
    defaultRepeat: [2, 2],
    sourceUrl: 'https://ambientcg.com/a/Ground079S',
    licence: 'CC0-1.0',
  },
  {
    id: 'Ground079L',
    title: 'Ground 079 L',
    category: 'ground',
    basePath: '/assets/textures/ambientcg/Ground079L',
    previewUrl: '/assets/textures/ambientcg/Ground079L/Ground079L.png',
    colorUrl: '/assets/textures/ambientcg/Ground079L/Ground079L_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Ground079L/Ground079L_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Ground079L/Ground079L_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Ground079L/Ground079L_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Ground079L/Ground079L_1K-JPG_Displacement.jpg',
    defaultRepeat: [48, 48],
    sourceUrl: 'https://ambientcg.com/a/Ground079L',
    licence: 'CC0-1.0',
  },
  {
    id: 'Ground109',
    title: 'Ground 109',
    category: 'ground',
    basePath: '/assets/textures/ambientcg/Ground109',
    previewUrl: '/assets/textures/ambientcg/Ground109/Ground109.png',
    colorUrl: '/assets/textures/ambientcg/Ground109/Ground109_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Ground109/Ground109_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Ground109/Ground109_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Ground109/Ground109_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Ground109/Ground109_1K-JPG_Displacement.jpg',
    defaultRepeat: [64, 64],
    sourceUrl: 'https://ambientcg.com/a/Ground109',
    licence: 'CC0-1.0',
  },
  {
    id: 'Concrete049',
    title: 'Concrete 049',
    category: 'concrete',
    basePath: '/assets/textures/ambientcg/Concrete049',
    previewUrl: '/assets/textures/ambientcg/Concrete049/Concrete049.png',
    colorUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_Displacement.jpg',
    defaultRepeat: [4, 2],
    sourceUrl: 'https://ambientcg.com/a/Concrete049',
    licence: 'CC0-1.0',
  },
  {
    id: 'Concrete047A',
    title: 'Concrete 047 A',
    category: 'concrete',
    basePath: '/assets/textures/ambientcg/Concrete047A',
    previewUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A.png',
    colorUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/Concrete047A/Concrete047A_1K-JPG_Displacement.jpg',
    defaultRepeat: [4, 2],
    sourceUrl: 'https://ambientcg.com/a/Concrete047A',
    licence: 'CC0-1.0',
  },
  {
    id: 'PavingStones054',
    title: 'Paving Stones 054',
    category: 'concrete',
    basePath: '/assets/textures/ambientcg/PavingStones054',
    previewUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054.png',
    colorUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054_1K-JPG_Color.jpg',
    normalGlUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054_1K-JPG_NormalGL.jpg',
    roughnessUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054_1K-JPG_Roughness.jpg',
    aoUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054_1K-JPG_AmbientOcclusion.jpg',
    displacementUrl: '/assets/textures/ambientcg/PavingStones054/PavingStones054_1K-JPG_Displacement.jpg',
    defaultRepeat: [3, 1],
    sourceUrl: 'https://ambientcg.com/a/PavingStones054',
    licence: 'CC0-1.0',
  },
];

export const LOCAL_POLYHAVEN_HDRIS: LocalPolyHavenHDRIEntry[] = [
  {
    id: 'industrial_sunset_puresky',
    title: 'Industrial Sunset (Pure Sky)',
    url: '/assets/hdri/polyhaven_industrial_sunset_puresky_2k.hdr',
    resolution: '2k',
    sourceUrl: 'https://polyhaven.com/a/industrial_sunset_puresky',
    licence: 'CC0-1.0',
    mood: 'daylight',
  },
  {
    id: 'industrial_sunset_02_puresky',
    title: 'Industrial Sunset 02 (Pure Sky)',
    url: '/assets/hdri/polyhaven_industrial_sunset_02_puresky_2k.hdr',
    resolution: '2k',
    sourceUrl: 'https://polyhaven.com/a/industrial_sunset_02_puresky',
    licence: 'CC0-1.0',
    mood: 'sunset',
  },
  {
    id: 'cedar_bridge_sunset_1',
    title: 'Cedar Bridge Sunset 1',
    url: '/assets/hdri/polyhaven_cedar_bridge_sunset_1_2k.hdr',
    resolution: '2k',
    sourceUrl: 'https://polyhaven.com/a/cedar_bridge_sunset_1',
    licence: 'CC0-1.0',
    mood: 'sunset',
  },
  {
    id: 'sunset_jhbcentral',
    title: 'Joburg Central Sunset',
    url: '/assets/hdri/polyhaven_sunset_jhbcentral_2k.hdr',
    resolution: '2k',
    sourceUrl: 'https://polyhaven.com/a/sunset_jhbcentral',
    licence: 'CC0-1.0',
    mood: 'sunset',
  },
  {
    id: 'glasshouse_sunset',
    title: 'Glasshouse Sunset',
    url: '/assets/hdri/polyhaven_glasshouse_sunset_2k.hdr',
    resolution: '2k',
    sourceUrl: 'https://polyhaven.com/a/glasshouse_sunset',
    licence: 'CC0-1.0',
    mood: 'overcast',
  },
];

export function catalogRecordToVehicleEntry(record: VehicleCatalogRecord): VehicleAssetEntry {
  return {
    id: record.id,
    catalogId: record.id,
    label: record.label,
    modelUrl: record.localUrl,
    targetLengthMeters: record.targetLengthMeters,
    forwardYawOffset: record.forwardAxis === '-Z' ? Math.PI : 0,
    rigMode: record.rigMode,
    wheelNodeNames: {
      fl: 'Wheel_FL',
      fr: 'Wheel_FR',
      rl: 'Wheel_RL',
      rr: 'Wheel_RR',
    },
    steeringWheelNodeName: 'SteeringWheel',
  };
}

export function getCatalogVehicleEntry(vehicleCatalogId: string): VehicleAssetEntry {
  const found =
    ALL_VEHICLE_CATALOG.find((v) => v.id === vehicleCatalogId) ?? ALL_VEHICLE_CATALOG[0];
  return catalogRecordToVehicleEntry(found);
}

export const ASSET_REGISTRY: {
  vehicles: Record<string, VehicleAssetEntry>;
  environment: Record<string, EnvironmentAssetEntry>;
} = {
  vehicles: {
    player_gt: {
      id: 'player_gt',
      catalogId: 'realistic_modern_car',
      label: 'Realistic Modern Car',
      modelUrl: '/assets/vehicles/realistic-modern-car.glb',
      targetLengthMeters: 4.64,
      forwardYawOffset: 0,
      rigMode: 'island-4wheel-rig',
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
      label: 'Silver Sedan Car',
      modelUrl: '/assets/vehicles/silver-sedan-car.glb',
      targetLengthMeters: 4.64,
      forwardYawOffset: 0,
      rigMode: 'island-4wheel-rig',
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
    opponent_gt_amber: {
      id: 'opponent_gt_amber',
      label: 'GT Race Car',
      modelUrl: '/assets/vehicles/gt-race-car.glb',
      targetLengthMeters: 4.72,
      forwardYawOffset: 0,
      rigMode: 'static-shell',
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
    opponent_gt_cobalt: {
      id: 'opponent_gt_cobalt',
      label: 'Blue Sports Car',
      modelUrl: '/assets/vehicles/blue-sports-car.glb',
      targetLengthMeters: 4.52,
      forwardYawOffset: 0,
      rigMode: 'static-shell',
      wheelNodeNames: {
        fl: 'Wheel_FL',
        fr: 'Wheel_FR',
        rl: 'Wheel_RL',
        rr: 'Wheel_RR',
      },
    },
  },
  environment: {
    asphalt_pbr: {
      id: 'Asphalt033',
      category: 'roads',
      assetUrl: '/assets/textures/ambientcg/Asphalt033/Asphalt033_1K-JPG_Color.jpg',
    },
    apron_pbr: {
      id: 'Gravel023',
      category: 'textures',
      assetUrl: '/assets/textures/ambientcg/Gravel023/Gravel023_1K-JPG_Color.jpg',
    },
    terrain_pbr: {
      id: 'Grass001',
      category: 'textures',
      assetUrl: '/assets/textures/ambientcg/Grass001/Grass001_1K-JPG_Color.jpg',
    },
    concrete_pbr: {
      id: 'Concrete049',
      category: 'environment',
      assetUrl: '/assets/textures/ambientcg/Concrete049/Concrete049_1K-JPG_Color.jpg',
    },
    rock_pbr: {
      id: 'Ground079S',
      category: 'environment',
      assetUrl: '/assets/textures/ambientcg/Ground079S/Ground079S_1K-JPG_Color.jpg',
    },
    circuit_hdri: {
      id: 'industrial_sunset_puresky',
      category: 'hdri',
      assetUrl: '/assets/hdri/polyhaven_industrial_sunset_puresky_2k.hdr',
    },
  },
};

export function findLocalAmbientCGMaterial(id: string): LocalAmbientCGMaterialEntry | undefined {
  return LOCAL_AMBIENTCG_MATERIALS.find((m) => m.id === id);
}

export function findLocalPolyHavenHDRI(id: string): LocalPolyHavenHDRIEntry | undefined {
  return LOCAL_POLYHAVEN_HDRIS.find((h) => h.id === id);
}
