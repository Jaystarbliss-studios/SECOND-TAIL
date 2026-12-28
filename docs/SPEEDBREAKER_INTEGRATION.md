# SpeedBreaker Integration Notes

Updated: 28 December 2026

## Why this is an adaptation, not a source-code transplant

The referenced SpeedBreaker repository is a native recompilation of the Xbox 360 version of *Need for Speed: Most Wanted (2005)*. It is not a standalone web racing engine or a reusable Three.js car-physics library. Its vehicle behaviour is tied to the original game's recompiled code, and its renderer is a C++ / Vulkan platform backend. The repository also states that it does not contain the original game files.

SpeedBreaker's own source is GPL-3.0-or-later. SECOND TAIL is a separate React / TypeScript / Three.js game. No SpeedBreaker C++ source or proprietary Need for Speed game data has been copied into SECOND TAIL. Relevant engineering ideas are reimplemented independently for the browser runtime.

## Concepts adapted in SECOND TAIL

| SpeedBreaker area | SECOND TAIL equivalent |
| --- | --- |
| Internal render scale and device-aware quality | High / Balanced pixel-ratio profiles in `GameRenderer` |
| Automatic anisotropic filtering | High uses the GPU's reported maximum; Balanced caps texture anisotropy at 4x |
| Automatic shadow quality | High uses up to 2048px shadow maps; Balanced uses up to 1024px, capped by GPU limits |
| Bloom modes and image clarity | Existing Unreal Bloom pass refined and placed before the final OutputPass |
| Upscaling and presentation quality | Native browser/device-resolution rendering with quality-aware pixel ratio |
| USB wheel / controller input mapping | Browser Gamepad API steering, trigger throttle/brake and handbrake mapping |
| Stable frame pacing | Fixed 60Hz simulation accumulator with a bounded catch-up budget |
| Car handling | Independent front/rear tyre slip forces, load transfer, combined-grip limits and handbrake rear-grip reduction |
| Race-image readability | Tighter chase camera framing and a restrained speed-dependent FOV |
| Vehicle surface quality | PBR-preserving clearcoat on bodywork, with tyres, glass, carbon and fabric excluded |

## Vehicle physics boundary

The source repository's car behaviour is part of the recompiled Need for Speed game. There is no isolated SpeedBreaker vehicle-physics package that can be dropped into the SECOND TAIL TypeScript simulation. SECOND TAIL therefore retains its own vehicle controller and implements a browser-native tyre-force model instead.

The updated model computes front and rear slip angles, limits lateral tyre force against each axle's normal load, accounts for longitudinal braking/drive force consuming part of the friction budget, and applies lateral forces to both yaw and side velocity. Wet/runoff grip and handbrake rear-axle grip are included.

## Asset appearance and race-start consistency

The game now waits for its initial local GLB/PBR loading before enabling the manual Start Race action. Scripted autostart also waits for the same asset-loading promise. The race camera no longer expands the field of view aggressively with speed, which previously made the car occupy less of the screen than in the title/showcase view.

The 30 local vehicle GLBs, extracted PBR surface sets, and Poly Haven HDRIs remain the project's own asset library. The asset loader preserves source mesh transforms when splitting joined wheel geometry and keeps chassis/wheel material instances independent during paint enhancement.

## Features not transplanted

The following remain specific to SpeedBreaker's native recompiler or platform backend and are not direct browser-game dependencies:

- Recompiled Need for Speed executable/gameplay code.
- Its Vulkan GPU backend and Xbox 360 EDRAM/shader translation.
- SDL-specific USB wheel drivers and force-feedback implementation.
- Native HDR display output and platform-specific upscaler integration.

SECOND TAIL uses browser and Three.js equivalents where appropriate. Actual steering-wheel force feedback and platform HDR output are not claimed as implemented.
