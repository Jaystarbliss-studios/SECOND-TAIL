# SECOND TAIL — Asset Directory

This project uses local Three.js assets. Do not embed external 3D viewers or use iframes for gameplay models.

## Download the free starter library

From the project root, run:

~~~bash
npm run assets:download
~~~

The script downloads 30 free CC0 vehicle GLBs, creates a searchable metadata catalogue of up to 1,000 ambientCG assets, downloads a modest starter set of PBR/terrain archives and downloads 2K Poly Haven HDRIs. See ASSET_LIBRARY_PLAN.md and ASSET_CREDITS.md.

## Directory layout

- vehicles/ — local GLB car models
- environment/ — buildings, barriers, rocks, grandstands and props
- roads/ — modular curbs, gantries and track objects
- vegetation/ — trees, bushes and foliage
- textures/ — PBR texture maps and extracted ambientCG archives
- terrain/ — terrain and ground material assets
- hdri/ — equirectangular HDRI environment maps
- audio/ — engine, tyre, collision and ambient audio
- effects/ — particle sprites and effects
- catalog/ — generated searchable asset indices and download manifests

## Important

The 1,000-entry ambientCG index is metadata for browsing and on-demand selection. The game must not preload all catalogue assets. Only download and load the selected assets required for the current vehicle/track. Avoid committing multi-gigabyte raw texture libraries to the main repository; use a suitable asset CDN or separate storage service if the library grows substantially.

Most Mint car files are static GLBs. Inspect mesh hierarchy before enabling wheel animation. A static model can still be used for garage previews or traffic, but must not be advertised as having animated steering wheels unless they actually do.
