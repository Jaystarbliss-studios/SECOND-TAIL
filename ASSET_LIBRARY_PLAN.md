# SECOND TAIL — Free Asset Library Plan

## Imported asset snapshot — 28 December 2026

The initial asset import has completed and the files are committed to the main branch:

- 30 validated Mint car GLBs (all 30 download attempts succeeded).
- 1,000 AmbientCG catalogue records for materials, terrain, HDRIs and 3D models.
- 18 downloaded AmbientCG PBR/terrain packages, containing 125 extracted JPG/PNG image maps.
- 5 downloaded 2K Poly Haven HDRIs.
- 163 tracked asset files, approximately 231.6 MB in total, including catalogue metadata.

The manifest at `public/assets/catalog/download-manifest.json` is the source of truth for file-level results.

## What the downloader supports

The repository includes a download pipeline designed to add:

- 30 downloadable, generic-brand Mint vehicle GLBs.
- A searchable metadata catalogue of up to 1,000 ambientCG assets covering PBR materials, terrains, HDRIs and 3D models.
- A compact starter selection of high-relevance ambientCG PBR/terrain archives.
- A starter selection of 2K Poly Haven HDRIs.
- A generated download manifest and asset credits record.

## Important size decision

The 1,000 ambientCG records are a searchable metadata catalogue. They are not all downloaded as raw high-resolution files during the default run. Hundreds or thousands of full PBR packages can become several gigabytes, slow Git operations, increase hosting bandwidth and harm game startup. The downloader gets the searchable index while downloading a compact starter selection. The game should load additional items on demand.

Use the --download-all-catalog option only when a separate asset-storage destination and bandwidth budget have been planned.

## Sources and licences

- Mint: the realistic car library advertises free GLB models under CC0 1.0. The downloader checks each model page for CC0 text before saving a GLB.
- ambientCG: downloadable materials, models and other assets are CC0 1.0, including commercial use and inclusion of raw files in games.
- Poly Haven: its asset files are CC0 1.0. Its live API asks applications using the API to identify Poly Haven and send a project-specific User-Agent; the downloader does both and writes an asset credit record.

Retain source URLs and licence metadata in the generated manifest. Re-check a source page if a model is removed or its terms change.

## Current-game integration notes

The current game already has a modular loader and an asset registry. It currently instantiates one player car and three AI opponents using the procedural vehicle controller. The asset registry has four active vehicle IDs; the 30-car catalogue is separate so adding 30 files does not accidentally cause 30 GLBs to load in each race.

Most free Mint models are static GLBs. A model page can report one mesh and embedded textures, so the loader must inspect geometry and must not assume separate named wheel objects. Use models with reliably separated wheel meshes for fully animated cars; static models remain useful for garage previews, traffic and background vehicles.

## Commands

From the repository root:

~~~bash
npm run assets:download
~~~

The default run requests 30 cars, 1,000 catalogue records, 18 starter PBR/terrain packs and 5 Poly Haven HDRIs.

To change the starter size:

~~~bash
npm run assets:download -- --cars 30 --catalog-limit 1000 --core-materials 24 --core-hdris 6
~~~

For a full bulk material/terrain download (not recommended for the main Git repository):

~~~bash
npm run assets:download -- --download-all-catalog
~~~

Useful switches: --skip-cars, --skip-ambientcg, --skip-polyhaven.

## Generated outputs

- public/assets/vehicles/*.glb
- public/assets/textures/ambientcg/<asset-id>/
- public/assets/terrain/ambientcg/<asset-id>/
- public/assets/hdri/polyhaven_*.hdr
- public/assets/catalog/ambientcg-library.json
- public/assets/catalog/vehicle-library.json
- public/assets/catalog/download-manifest.json
- ASSET_CREDITS.md

The script validates GLB magic bytes. A catalogue record is not counted as a successfully downloaded binary.
