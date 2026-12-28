# SECOND TAIL — Asset Integration Guide

SECOND TAIL decouples vehicle physics, track splines, AI navigation, camera rigs, race rules and visual meshes. Downloaded assets are local files under public/assets/; never use embedded viewer iframes as game objects.

## 1. Download the starter library

Install dependencies and run:

~~~bash
npm run assets:download
~~~

The downloader:
- Downloads up to 30 free Mint car GLBs listed in src/assets/vehicle-library.json.
- Builds a searchable metadata index of up to 1,000 ambientCG materials, terrain assets, HDRIs and 3D models.
- Downloads a small starter set of relevant ambientCG PBR/terrain archives.
- Downloads a small set of 2K Poly Haven HDRIs.
- Writes public/assets/catalog/download-manifest.json and ASSET_CREDITS.md.

The 1,000 records are catalogue entries, not 1,000 high-resolution binary downloads. This keeps Git, deployment size and initial game loading under control. Use on-demand selection for additional entries.

## 2. Directory structure

~~~text
public/assets/
  vehicles/      # .glb / .gltf car models
  environment/   # grandstands, barriers, rocks, timing towers
  roads/         # modular road/curb/gantry models
  vegetation/    # trees, bushes, foliage
  textures/      # PBR map sets
  terrain/       # ground/terrain assets and materials
  hdri/          # equirectangular .hdr files
  audio/         # engine/ambient loops
  effects/       # particle sprites
  catalog/       # vehicle index, ambientCG index, download manifest
~~~

## 3. Loading vehicles

Use Three.js GLTFLoader. The vehicle visual model must remain separate from VehicleController and VehiclePhysics.

- Validate each GLB's format, size, axes, dimensions, centre and materials.
- Normalize scale using a known real-world target length.
- Confirm the model's forward axis and rotate the model root if needed.
- Ground the tyres on the road.
- Look for named wheel nodes first. Otherwise inspect separate mesh objects and disconnected geometry islands.
- Only bind steering/spin pivots after all four wheels are identified accurately.
- If the file is a single joined mesh with no separable wheels, use it for a showroom/traffic visual or keep the procedural vehicle as the driving fallback.
- Keep the 30-car catalogue separate from the four active race vehicles; load only one player and the opponents required for a race.

## 4. PBR material maps

For ambientCG/Poly Haven surface materials:
- Base colour/albedo: use the appropriate colour space (sRGB).
- Normal, roughness, metalness, ambient occlusion and height: use linear data textures (not sRGB).
- Set repeat wrapping, anisotropy and map tiling according to real-world dimensions.
- Do not connect a grayscale roughness map to the AO slot or vice versa.
- Check any normal-map green-channel convention before applying.
- Preserve procedural placeholders as error fallbacks.

## 5. HDRI environment lighting

Use the current Three.js RGBE loader for Radiance HDR images (check the installed Three.js version; do not assume an obsolete loader exists). Convert equirectangular environment textures with PMREMGenerator and assign the resulting texture to scene.environment. Dispose old source textures and render targets when replacing an environment.

## 6. Licensing and performance

- Use only assets whose source licence permits the intended game use.
- Retain URLs and licence details in ASSET_CREDITS.md and the generated manifest.
- Prefer 1K/2K maps in real-time scenes.
- Use compression, mipmaps, LOD and on-demand loading.
- Never load the full 1,000-entry catalogue into the GPU.
- Keep large binary downloads out of a single Git commit if they exceed repository or hosting budgets; use a dedicated asset CDN or storage service when appropriate.

See ASSET_LIBRARY_PLAN.md and GOOGLE_AI_STUDIO_ASSET_INTEGRATION_PROMPT.md for the next implementation stage.
