# Wasteland Fury

A self-contained WebGL 2 desert driving game built with React, TypeScript, Three.js, and Vite. All runtime art, fonts, and material textures are served locally.

## Run

```sh
npm install
npm run dev
```

`npm run build` creates the production app in `dist/`. Serve the entire directory over HTTP, including its `fonts`, `images`, and `textures` subdirectories.

## Driving

| Input                        | Action                         |
| ---------------------------- | ------------------------------ |
| A / D or left / right arrows | Steer                          |
| W / S or up / down arrows    | Accelerate / brake             |
| Space or Shift               | Hold nitro                     |
| F                            | Fire the fictional roof turret |
| Escape or P                  | Pause / resume                 |

Cruise throttle and steering assist can be disabled in **Options > Driving**. The touch layout supports simultaneous analog steering, pedals, nitro, and turret input. Landscape driving requests a native orientation lock where the browser permits it. A rotated viewport with appropriately transformed touch coordinates provides a fallback on portrait-locked devices. Turning off Landscape driving allows portrait play.

Survive increasing traffic and obstacles. Collect scrap for points, repair kits for armor, and fuel cells for nitro. Close calls and clearing barrels or raiders award bonus points. Each 500 meters advances the difficulty. The best score and selected loadout persist in local storage.

## Rendering and Simulation

- `src/game/Landscape.ts`: stationary, streamed terrain, a winding trail, sandstone formations, roadside markers, and the carved lake basin. Wheel contact uses barycentric interpolation on the rendered triangles.
- `src/game/Game.ts`: fixed-step handling, sprung body motion, independent wheel contact, chase camera, scoring, and audio. Brake input takes priority over acceleration.
- `src/game/Bodywork.ts` and `Vehicle.ts`: a lofted fastback body, flared arches, tread blocks, alloy wheels, stamped armor, cabin details, shutters, rear-facing exhausts, and the roof turret.
- `src/game/Water.ts`: a fixed lake with a localized inlet current, view-dependent optical absorption, shallow-bed caustics, and a mirrored camera. Reflection projection is calculated in reflector-local space.
- `src/game/Atmosphere.ts`: sun-lit, ray-marched cloud density over a panoramic environment. The post-processing pass separately integrates low-altitude dust fog using scene depth.
- `src/game/PostFX.ts`: N8AO, volumetric fog, HDR bloom, and ACES filmic tone mapping. Captured surroundings provide specular environment lighting; a bounded probe prevents invalid highlights propagating through the bloom pyramid.
- `src/ui`: an interactive garage with orbit inspection, control handbook, sector briefing, and persistent graphics and driving options.

Graphics presets and the advanced-shader master switch work during a paused run. Individual effects can be changed without resetting the car, score, or location. Render resolution adapts under sustained low frame rates.

## Assets

The menu key art, horizon environment, foliage, and surface material plates were generated for this project. Normal maps are baked from the local material plates. The title screen is cinematic key art; the driving scene and garage are rendered in real time.

Anton, Barlow, Barlow Condensed, and IBM Plex Mono are self-hosted. Their SIL Open Font Licenses are included in `public/fonts/licenses/`.
