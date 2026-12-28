# SECOND TAIL — Asset Integration Guide

**SECOND TAIL** decouples vehicle physics, track splines, AI navigation, camera rigs, and race rules from the visual meshes. You can replace any procedural car, tree, building, road texture, or sky HDRI with downloaded external assets (GLB/glTF, PNG/JPG, HDR) without modifying gameplay code.

## 1. Directory Structure

Place downloaded assets under `public/assets/`:

```text
public/assets/
  vehicles/      # .glb / .gltf car models (e.g. amg_gt.glb, gt3_rival.glb)
  environment/   # Grandstands, barriers, rocks, timing towers (.glb)
  roads/         # Modular curb or gantry models (.glb)
  vegetation/    # Trees, bushes, grass clumps (.glb)
  textures/      # Seamless PBR maps (asphalt_albedo.jpg, asphalt_normal.jpg)
  hdri/          # Equirectangular .hdr sky/lighting maps (e.g. polyhaven_sunset.hdr)
  audio/         # Optional engine/ambient loops
  effects/       # Optional particle sprites
```

## 2. Replacing Vehicles with Downloaded GLB Models (e.g. Mint / Sketchfab / itch.io)

1. Export or inspect your `.glb` so the car faces **`+Z` forward** with **`+Y` up**.
2. Name the four wheel meshes or pivot groups (e.g., `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`), and optionally `SteeringWheel` for Cockpit Cam.
3. Place the `.glb` file in `public/assets/vehicles/my_car.glb`.
4. Open `src/assets/AssetRegistry.ts` and update the corresponding vehicle entry:

```ts
player_gt: {
  id: 'player_gt',
  label: 'Mercedes-AMG GT R',
  modelUrl: '/assets/vehicles/amg_gt_r.glb',
  targetLengthMeters: 4.56,
  wheelNodeNames: {
    fl: 'Wheel_FL',
    fr: 'Wheel_FR',
    rl: 'Wheel_RL',
    rr: 'Wheel_RR',
  },
  steeringWheelNodeName: 'SteeringWheel',
},
```

### What Automatically Works When Swapping a GLB
- **Scale & Grounding**: `AssetLoader.loadVehicleModel()` measures the GLB bounding box, scales it to `targetLengthMeters`, and grounds the tires flush at `y = 0`.
- **Wheel Spin & Steering**: `VehicleController` wraps detected `Wheel_FL/FR` nodes in steering knuckles so front wheels turn with steering and all 4 wheels rotate with forward speed.
- **Suspension Pitch & Roll**: Applied to the chassis pivot while keeping the contact shadow grounded on the asphalt.
- **Physics, Collisions, AI & Cameras**: Driven purely by `VehicleConfig.ts` and `VehiclePhysics.ts`.

## 3. Tuning Handling & Proportions (`src/config/VehicleConfig.ts`)

Adjust `wheelbase`, `trackWidth`, `wheelRadius`, `massKg`, `maxEngineForce`, `tireGrip`, and `driftGrip` per vehicle without touching physics math.

## 4. Swapping Asphalt / PBR Textures & HDRIs

- **Asphalt / Ground Textures** (from ambientCG): Place seamless albedo, normal, and roughness maps into `public/assets/textures/` and load them via `AssetLoader.loadTexture(url, isColorMap)`.
- **Environment Lighting** (from Poly Haven): Place an `.hdr` file in `public/assets/hdri/` and load it via `AssetLoader.loadHDRI()` into `PMREMGenerator.fromEquirectangular()` to drive `scene.environment` and `scene.background`.
