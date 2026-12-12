# Graphics and vehicle updates

The current Roadster / Cybertruck / huge double-decker replacement is documented in [VEHICLES.md](VEHICLES.md). Its 37-test validation and live driving checks supersede the vehicle descriptions below.

## Earlier graphics and suspension realism pass

Updated 2026-12-11. The official [Slow Roads Steam screenshots](https://store.steampowered.com/app/3431300/Slow_Roads/) were used as visual reference. All vehicle and scenery geometry here is independently implemented; this is not the Steam game or a pixel-equivalent copy.

## Visible changes

- The coupe uses curved body sections, smoothly clipped wheel arches, fender trim, a shaped roof, window gaskets, pillars, door and hood seams, handles, mirrors and an interior.
- Headlights have separate housings, metallic reflectors, twin projectors and outer lenses. The front grille, bumpers, plates, rear lamps, reflectors and exhausts are separate details. Brake lamps still respond to braking.
- Paint has clearcoat and environment reflections; tinted glass has sharper reflections. A procedural reflection horizon gives both materials more visible shape. No additional commercial game assets are bundled.
- Traffic and police use the curved body geometry at lower detail, sloping windscreens, separate side glazing/pillars, mirrors, lamps, plates, grilles and bumpers. Coach lights, grille, mirrors and lower trim were improved.
- Countryside foliage now uses overlapping leaf clusters and needle branches. The opaque cone/sphere crown cores were removed. Nearby broadleaf density was increased, and city roadside trees share the foliage geometry.
- Daylight has lower fill light and exposure, meadow colors are less saturated, road edges have gravel shoulders, and headlights illuminate a longer stretch of road at night.
- Vehicle parts are batched by material; terrain vegetation remains instanced. Existing low/high/ultra quality controls remain available.

## Right-side bobbing fix

The previous broad collision fields used 4-metre samples and treated world Z as road distance. The rendered road rotates its cross sections around the road curve, so the outside tires could encounter a different slope from the visible road.

The new `dist/road-physics.js` inverts those same curved cross sections and provides a 1-metre collision surface near the road, just below the visible asphalt. Short 32-metre sections maintain valid Cannon heightfield ray bounds and meet at streaming seams. The broad 4-metre terrain fields remain outside the road and are depressed beneath the fine corridor so two surfaces do not fight for tire contact. Car and coach suspension compression/rebound damping was increased; bike damping was preserved.

The captured 30-second default Hills drive at a target 17 m/s crossed multiple terrain sections. After the initial 3 seconds, there were 3,239 measured steps:

| Measure | Captured before | Current |
| --- | --- | --- |
| Front-right suspension change RMS per physics step | 1.900 mm | 0.075 mm |
| Rear-right suspension change RMS per physics step | 2.205 mm | 0.079 mm |
| Right tire contact misses | 8 total | 0 |
| Contact misses across all four tires | 8 total | 0 |

These measurements describe suspension travel changes in a repeatable local simulation, not a calibrated real-car model or a universal performance guarantee. Raw captures and the original source backup are under `.realism/`.

## Verification

Evidence rung: **exercised in the local HTTP browser preview**. Automated simulation and geometry regression tests also passed.

- All 35 automated tests passed, covering driving, speed limits, pursuits, steering, bike balance/wheelies, wheel dimensions/render poses, curved road coordinates, collision streaming seams, all-wheel suspension continuity, and body wheel-arch clearance.
- Normal live browser driving traveled 92.76 m and reached 121.4 km/h with four grounded tires and no collisions in the recorded sample.
- A live city drive reached 166.8 km/h with 14 civilian cars, 30 pedestrians and three police cars in pursuit. The player remained grounded on four tires with no collisions in that sample.
- Day/showcase, chase, interior, night and coach views were inspected. JavaScript syntax checks passed. The final reload had no console errors or warnings.
- The self-contained `Play.html` was rebuilt from the same source and checked for embedded styles, fonts, textures and renderer/physics code. A temporary HTTP copy loaded successfully, rendered the updated city foliage and 14 traffic cars without console errors, and drove at 45.8 km/h with four grounded tires. Direct file-URL execution is not available in the in-app browser; this HTTP bundle validation is distinct from double-click validation.

Local screenshots and browser telemetry are under `.realism/evidence/`. The game retains HILLS + COUPE, day, the normal road and a 180 km/h cap by default. City, the bike, unlimited speed entry and road-user switches remain available.
