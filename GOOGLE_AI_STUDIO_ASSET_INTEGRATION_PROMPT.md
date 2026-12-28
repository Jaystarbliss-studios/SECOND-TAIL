# SECOND TAIL — Google AI Studio Asset Integration Prompt

Copy the implementation prompt below into Google AI Studio after pulling the updated main branch.

---

# GOOGLE AI STUDIO IMPLEMENTATION PROMPT — SECOND TAIL ASSET INTEGRATION

You are continuing an existing application. Do not rebuild SECOND TAIL from scratch.

Repository: https://github.com/Jaystarbliss-studios/SECOND-TAIL
Branch: main

## First inspect the current implementation

The repository already contains a functioning Three.js / React / Vite / TypeScript racing-game codebase. It includes:
- src/core/Game.ts with the live race loop and current player/AI vehicles.
- src/assets/AssetLoader.ts with GLTF/GLB and texture loading.
- src/assets/AssetRegistry.ts with four currently active vehicle entries.
- src/vehicles/VehicleController.ts, VehicleModel.ts, VehiclePhysics.ts and WheelSystem.ts.
- src/environment/EnvironmentManager.ts with procedural scenery and instancing.
- src/materials/ProceduralTextures.ts with temporary procedural placeholder textures.
- src/core/Renderer.ts with ACES tone mapping and an existing UnrealBloomPass on high quality.
- ASSET_INTEGRATION_GUIDE.md.

Build on those systems. Do not replace working gameplay, physics, AI, track, HUD, audio, camera or race logic unnecessarily.

## 1. Verify the already-imported assets

The initial asset import has already completed and has been committed to main. Do not download the files again unless the manifest or local assets are missing or corrupted.

First inspect:
- public/assets/catalog/download-manifest.json
- public/assets/catalog/ambientcg-library.json
- public/assets/catalog/vehicle-library.json
- ASSET_CREDITS.md

The current verified import contains:
- 30 Mint car GLBs.
- 1,000 AmbientCG catalogue records (metadata index).
- 18 downloaded AmbientCG PBR/terrain packages with 125 extracted JPG/PNG image maps.
- 5 downloaded 2K Poly Haven HDRIs.

Confirm the files listed in the manifest exist in the checkout. A future refresh can be performed with:

~~~bash
npm run assets:download
~~~

The refresh command downloads a fresh catalogue and starter set. Do not run --download-all-catalog by default. The 1,000-entry catalogue is a searchable index, not 1,000 full binary texture packages; loading or downloading every record is not appropriate for the game's startup or main Git repository. Use the existing index for browsing and lazy/on-demand acquisition.

## 2. Integrate the 30 cars

- Inspect each downloaded GLB using GLTFLoader and record dimensions, orientation, mesh/material count and file size.
- Use the catalogue to make all 30 cars discoverable in a vehicle garage/selection interface.
- Add a sensible distinction between hero/player cars, AI opponents, traffic/background cars and showroom previews.
- Do not load all 30 GLBs into the gameplay scene simultaneously. Load the selected player model and only the opponent models needed for the current race. Lazy-load catalogue previews.
- Preserve the physics/controller abstraction. A visual GLB must be a child of the existing vehicle visual rig; it must not replace VehicleController or the physics body.
- Detect wheel nodes by known names first. If absent, inspect mesh hierarchy and disconnected geometry islands. Where four separate wheel meshes can be reliably identified, create steering/spin pivots and bind them to WheelSystem.
- If a model has one joined mesh or wheel positions cannot be identified confidently, label it as a static visual/traffic/showroom model. Do not pretend that wheels steer or rotate.
- Keep the existing procedural car as a guaranteed fallback.
- Validate model scale, axis orientation, ground contact, centre of mass, wheelbase and track width per vehicle.
- Update AssetRegistry so its player and AI entries point to confirmed local files only. Provide graceful fallback if any model is missing.

## 3. Integrate the 1,000-entry surface/environment catalogue

- Treat ambientcg-library.json as a metadata index, not as 1,000 files that should all be loaded into memory.
- Add a simple asset browser/catalogue interface, with search and filters for material, terrain, HDRI and 3D model.
- Add a lazy asset-loading path for selected items only.
- Use downloaded starter PBR materials for asphalt, road markings, gravel/runoff, grass, soil, concrete and metallic track structures where matching assets exist.
- For each material, map the correct file to base colour, normal, roughness, ambient occlusion and metalness. Respect sRGB versus linear texture colour spaces.
- Extract archive files and preserve original map names and licence metadata.
- Use downloaded HDRIs through the correct Three.js equirectangular-to-PMREM workflow. Dispose of old PMREM render targets and source textures when replaced.
- Keep procedural textures as a fallback for every missing or failed external material.

## 4. Correct asset-loader issues and robustness

Inspect src/assets/AssetLoader.ts against the installed Three.js version in package.json. Fix deprecated or unavailable loader imports (for example, use the current Three.js RGBE loader if HDRLoader is not provided by the installed version).

Add:
- Loading manager/progress reporting.
- Request cancellation or safe ignored completion after game disposal.
- Caching without mutating shared GLTF scenes.
- Proper disposal of geometries, materials and textures when an asset is unloaded.
- Useful error messages that identify the URL and expected file.
- A validation utility that checks downloaded GLB signatures and returns model bounds and mesh/material counts.

## 5. Visual enhancements — build on what's already there

The current code already contains a basic bloom pass, ACES tone mapping, procedural instanced scenery, RoomEnvironment reflections and clearcoat values on procedural car materials. Do not create duplicate passes or duplicate environment systems.

### Procedural instancing
Replace or supplement primitive pine/rock geometry with real downloaded environmental assets. Create InstancedMesh batches grouped by geometry/material. Use deterministic placement, track-clearance checks, terrain height, randomised transforms and distance-based density/LOD. Do not create a separate draw call for every tree or rock.

### PBR materials
Use actual downloaded maps from ambientCG/Poly Haven. Support base colour, normal, roughness, AO and metalness. Configure repeat wrapping, anisotropy, filtering and colour space correctly. Use tiling appropriate for real-world road dimensions; avoid obvious stretching.

### Automotive clear coat
Apply MeshPhysicalMaterial clearcoat only to appropriate car paint surfaces. Keep glass, rubber, plastic, carbon and metal components on their own appropriate materials. Preserve each GLB's original material appearance unless an enhancement is deliberate and visually validated.

### Planar reflections
Add planar reflections selectively (for mirrors or bounded wet/reflection surfaces). Use clip planes, render-target resolution scaling and update throttling. Do not render a full-resolution planar reflection every frame on every surface. Use environment reflections or screen-space alternatives where more efficient.

### Emissive bloom
Tune the existing UnrealBloomPass rather than stacking another bloom pass. Ensure only headlights, taillights, brake lights and emissive fixtures bloom; avoid washing out the road, paint or HUD. Keep bloom disabled/reduced on low-end devices.

### Volumetric lighting
Add efficient atmospheric lighting/light shafts or volumetric fog using a low-resolution pass or carefully bounded effect. Avoid expensive full-resolution ray marching on mobile. Provide a quality fallback.

### Color grading
Add controllable exposure, contrast, saturation, white balance and a coherent tone-mapping/output workflow. Do not apply conflicting color transforms. Keep the HUD crisp and correctly coloured.

## 6. Performance and compatibility

- Preserve current desktop and mobile input paths.
- Keep the number of simultaneously loaded vehicles small.
- Use LOD, frustum culling, instancing and compressed textures where supported.
- Do not load 1,000 catalogue items or full-resolution textures at startup.
- Add quality tiers and sensible fallbacks for software WebGL and mobile devices.
- Prevent unbounded asset caches and dispose resources when changing vehicles or tracks.
- Use 1K/2K maps for real-time use; retain higher-resolution source variants outside the initial runtime bundle.

## 7. Verification — must actually run

Run:

~~~bash
npm install
npm run lint
npm run build
~~~

The repository currently has no npm test script. Run the available checks, and exercise race logic and vehicle physics through the existing test files or browser smoke tests if a test runner is added. Fix TypeScript/build errors and test at least one player car, one AI opponent, track loading, a PBR road material, one HDRI and one quality fallback.

Do not change repository history or delete working systems. Commit the completed implementation and downloaded asset files to main after successful verification.

## Completion report

At the end, report:
- number of cars actually downloaded and validated;
- number of ambientCG entries catalogued;
- number of PBR/terrain archives downloaded and extracted;
- number of HDRIs downloaded;
- which vehicles have working separated wheels versus static geometry;
- rendering features completed;
- build/test status;
- assets that failed and why.

The goal is a scalable, genuinely asset-backed SECOND TAIL ecosystem, not a large collection of unloaded files or placeholder claims.
