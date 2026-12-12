# Slow Roads recreation

A standalone, playable browser driving recreation, built with Three.js and Cannon ES. The default is the classic countryside (HILLS) with the Tesla Roadster coupe. The optional CITY location adds traffic, pedestrians and police pursuits. The scene, vehicles, vegetation, and simulation are independently implemented. Surface textures from Poly Haven are bundled under CC0, together with the renderer, physics engine, fonts, and license notices.

The new vehicle lineup replaces the coupe with a Tesla Roadster-style sports car, adds a Tesla Cybertruck, and replaces the coach with a 14.4-metre double-decker bus on six wheels. The Sur-Ron remains available. These are original game models built from reference images, not factory CAD. Render geometry and physics share dimensions, axle positions and cameras; see [VEHICLES.md](VEHICLES.md).

The realism pass adds curved coupe panels with smoothly cut wheel arches, separate projector headlights and tail lamps, grille detail, window seals, panel seams, reflective glass and clearcoat, and matching bodywork on traffic and police cars. Lighting is less washed out, tree crowns use overlapping foliage, road edges have gravel shoulders, and night headlights reach farther. The graphics upgrade also includes layered terrain materials with normal maps, detailed asphalt, 3D trees and wind-animated grass near the road, distant forest detail, atmospheric clouds and haze, environment reflections, a smoother coupe with detailed wheels and interior, illuminated rear lights, and stronger headlights. Geometry detail falls with distance; the low, high, and ultra presets also change vegetation density.

The requested pixel-for-pixel fidelity has **not** been achieved. Terrain generation, surface detail, vehicle models, and physics differ from the original at [slowroads.io](https://slowroads.io/). The original game is by [topograph.io](https://topograph.io/).

## Run locally

Double-click **Play.html** to play the self-contained version in a browser. It bundles the game, renderer, fonts, and license notices into one file. Node.js and a server are not needed for this version.

For the editable multi-file version:

With Node.js installed:

```powershell
node server.mjs
```

Open http://127.0.0.1:5178. The `dist` folder is already built; starting the server does not require npm dependencies or external assets.

To update vendored dependencies, run `npm ci` followed by `npm run build`. `npm run check` checks JavaScript syntax.

To regenerate the self-contained file, install esbuild and run `node scripts/portable.mjs`, or pass an existing esbuild module path as its first argument.

## Controls

| Input | Action |
| --- | --- |
| W / Up | Accelerate |
| A / D or Left / Right | Steer |
| S / Down | Brake, then reverse |
| Space | Handbrake |
| Shift | Boost |
| F | Toggle autodrive |
| C | Change camera |
| Hold B | Look behind |
| Hold X | Precision steering for small corrections |
| Z (Sur-Ron) | Toggle wheelie; balance is always on |
| R | Reset onto the road |
| Q / E | Change season |
| P / Escape | Pause |
| H | Hide interface; click the world or press H to restore |
| M | Toggle synthesized sound |

World, Style, and Vehicle controls set the location, road style, world seed, season, time, weather, vehicle, paint, and camera. Settings include units, volume, driving side, render quality, and field of view. Preferences are stored in this browser.

The speed cap defaults to **180 km/h**. Type any positive number into the speed-cap field in Vehicle and press Enter. Type **inf** for unlimited acceleration. The cap always uses km/h, including when the speedometer uses miles. Traffic, pedestrians, and police have independent switches inside World. The fixed bottom options bar has been removed; these controls use the existing panel design.

In CITY, police start pursuing when speed reaches **120 km/h and the selected cap is at least 180**; `inf` qualifies. A lower cap or disabling Police clears the chase. Escape by keeping every police unit more than 210 m away for 12 seconds. A police unit within 6 m while the player stays below 12 km/h for 3 seconds causes a bust. Press R to reset. Police pursuit is a city feature; HILLS and OFF-WORLD remain free-drive locations.

All four vehicles use rigid bodies, gravity, suspension raycasts, tire friction, braking and collision impulses. The bike has two contact patches and an always-active balance controller that helps it remain upright and recover after impacts. Engine force and `inf` are game tuning; the simulation is not a calibrated vehicle engineering model. The detailed classic Sur-Ron Light Bee X recreation is built from original geometry and published proportions; it is not verified against factory CAD. See [CITY.md](CITY.md).

Touch controls appear on devices with a coarse pointer. Mobile layout is checked separately from physical touch input.

Steering builds progressively with a held key and returns to centre quickly on release. Low-speed steering has a tighter lock for city corners; high-speed steering limits the demanded lateral acceleration for controlled lane changes. The chase camera smooths changes in direction while following vehicle movement directly. Cars use more forgiving tire grip, roll stabilization, gentler braking and less collision bounce, with automatic brake hold near standstill to prevent rolling away on hills. Coupe, coach, traffic and police wheels share rounded tires and alloy rims matched to the suspension dimensions. Coupe, coach and traffic wheel arches leave space around the tires. The Hills collision surface follows the curved road coordinates at 1-metre spacing near the road, with revised car suspension damping to reduce right-side bobbing and contact dropouts. Broad terrain fields remain outside the road corridor. Rendering wheel poses preserves the physics engine tire contacts.

On the Sur-Ron, press **Z once** (or tap the **WHEELIE [Z]** button) and accelerate. Above walking speed, the front tire lifts and the bike balances itself on the rear tire, including while coasting. Press **Z again**, **S / Down**, or **Space** to lower it. No key needs to be held for balance. R resets the stunt. Balance is always on while stopped, riding, in the air, and during wheelies. It applies torque to right the bike after a bump or crash while gravity and collisions remain active. Wheelie lift requires ground support.

## Rendering and verification

The current city/physics changes and validation are described in [CITY.md](CITY.md). The current realism pass, suspension fix and measured verification are recorded in [GRAPHICS.md](GRAPHICS.md). Local city captures and telemetry are in `.city/evidence/`; the earlier web-reference pixel comparison is historical evidence from the initial build.

World chunks are recycled to support an endless route. Vegetation is instanced; road markings and barriers are batched to reduce draw calls. Deterministic capture mode at `/?capture=1` loads the default parked scene, hides the tutorial, and freezes driving for screenshot comparisons.

Evidence is saved under `.reanimate/slowroads/` and excluded from source publication. Comparison sheets show reference, recreation, and pixel difference from left to right. These are static appearance checks; they do not establish identical motion, physics, or the original generator.

## Third-party licenses

- Three.js: MIT, bundled in `dist/vendor/THREE-LICENSE.txt`.
- Cannon ES: MIT, bundled in `dist/vendor/CANNON-LICENSE.txt`.
- Sono and Space Grotesk: SIL Open Font License, bundled in `dist/fonts/`.
- Poly Haven surface textures: CC0 1.0 Universal, source and hash records in `dist/assets/provenance.json` and license information in `dist/assets/LICENSE.txt`.
- No original Slow Roads game models, textures, or game source are bundled.
