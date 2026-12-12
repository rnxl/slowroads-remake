# City pursuit build

Current vehicle lineup: Tesla Roadster coupe, Cybertruck, huge three-axle double-decker, and Sur-Ron. See [VEHICLES.md](VEHICLES.md) for the current models and validation. The original city implementation notes follow.

This build replaces the previous position-on-a-path driving code with Cannon ES rigid bodies. It remains an independent browser game. Pixel equality with Slow Roads and visual equality with its Steam version have not been established.

## Driving and world

- HILLS with the COUPE is the default. CITY is available in the World menu. A deterministic 160 m street grid streams a 5×5 set of blocks around the vehicle. Roads, crosswalks, sidewalks, windowed buildings, shops, rooftop equipment, street lamps, benches, and trees are generated locally. Buildings and raised sidewalks have solid colliders.
- The 180 km/h default cap is editable inside Vehicle. Positive decimal values and `inf` work; invalid text preserves the previous valid cap and shows an error. There is no artificial speed ceiling in `inf`; floating-point precision and collision resolution still limit extreme speeds.
- The three vehicles have mass, gravity, tire forces, spring/damper suspension, speed-sensitive steering, braking, weight transfer, and collision impulses. Physics advances at 120 Hz with bounded catch-up. A near-zero static brake correction removes solver jitter. A finite speed cap constrains horizontal velocity; vertical gravity remains active.
- The classic LBX recreation has a 1.26 m wheelbase, approximately 0.83 m seat height, 0.78 m bars, and 19-inch spoked rims with knobby tires. Original geometry includes forged-style frame spars, battery, motor, controller fins, fork tubes, clamps, brake discs, calipers, pegs, swingarm, coil shock, sprockets, chain, headlight, rear light, hoses, display and text decals. Factory CAD accuracy is unverified. Classic proportions were researched from [Sur-Ron Global](https://sur-ronglobal.com/surron-light-bee-x/); the [UK MY25 reference](https://surron.co.uk/light-bee-x/) differs in specification and was used for visual construction details only. Reference photos are not bundled.
- The bike's 131 kg simulated mass includes 56 kg bike plus 75 kg rider. An always-active balance controller applies roll and pitch torque to keep the bike upright and right it after impacts. It stays active while stopped, riding, and airborne, without disabling gravity. This is a game simulation, not a calibrated model of factory performance. Unlimited engine power intentionally exceeds real LBX capability.
- Traffic uses 14 physical cars with lane following and proximity braking. Thirty pedestrians walk on sidewalks and crossings, receive collision impulses, and recover. Switching either group off removes its scene objects and physics bodies. Police are independent of both switches.

## Automatic wheelies

On the Sur-Ron, Z toggles the wheelie assist. Accelerate above walking speed to lift; balance continues automatically without holding Z or the throttle. Z again or braking lowers the front. The bike-only HUD button also works with a mouse or touch and shows the actual pitch and balance state.

An angular motor applies pitch torque to the existing rigid body. The suspension and rear tire remain physical, the front wheel loses contact during a wheelie, and gravity remains active. Pitch and pitch-rate feedback hold the wheelie. Landing assistance and moderated bike braking reduce abrupt nose-down rotation. Wheelie lift requires tire support; always-on normal balance continues in the air and after a crash. It rights the bike with torque while the bike still falls under gravity. Reset clears contact history and the stunt. Coupe/coach controls are unaffected.

Six additional simulation tests cover sustained rear-wheel balance, coasting, lowering, braking, airborne behavior/reset, and isolation from car controls. Four additional checks verify always-on balance at rest, while riding, after a sideways nudge or crash, and while falling through the air. The complete suite now has 26 tests.

The live browser showed a 49° wheelie at 80.9 km/h with rear contact and no front contact, then maintained a 32° wheelie while coasting with no throttle. Braking lowered the front tire; both tires contacted the road and the always-on balance flag remained active. The game was left unpaused with the Sur-Ron selected and normal traffic settings restored. No console errors were observed.

## Police

The clarified rule is **reach 120 km/h with a cap of 180 or higher**, including `inf`. Three marked cars spawn on roads behind the player, use predictive targets and intersection routing, and pursue with their own tire and suspension simulation. Light bars flash red/blue; synthesized sirens play when sound is enabled. Collisions affect both cars. Police have a finite 310 km/h cap, so an unlimited player can outrun them.

The chase clears immediately when Police is disabled or the cap drops below 180. Keep all units more than 210 m away for 12 seconds to escape. A nearby unit below 6 m with player speed below 12 km/h for 3 seconds causes a bust. R resets the player and pursuit. Hold B to look behind. Police use local game AI rather than a navigation mesh; crowded intersections and impacts can strand a unit.

## Verification

The later classic-layout update moves speed-cap controls into Vehicle and road-user switches into World, removes the fixed bottom bar, and restores the original HUD spacing. HILLS + COUPE is the new default and is migrated once for older saved settings. Other preferences are retained.

All car types now share correctly sized rounded tires, alloy rims, and hubs. Coach and traffic body panels have wheel openings so they no longer cover the tires and rims. Wheel render transforms are computed without calling Cannon's contact-resetting update method. Player cars receive stronger grip, roll stabilization, more responsive cornering, gentler brakes, reduced bounce, and automatic brake hold near standstill. The five new checks cover wheel dimensions, visual/physics pose agreement without contact mutation, coupe/coach recovery after a sideways knock, open wheel-arch geometry, and idle hold on a slope. The complete current suite has 31 passing tests.

Live browser checks confirmed the migrated HILLS + COUPE settings, the speed entry inside Vehicle, road-user switches inside World, and the absence of the fixed bottom bar. The narrow layout had equal document and viewport widths (319 px). Coupe and coach wheels were inspected from the side; the city also rendered traffic and three police units during a 134.1 km/h pursuit without console errors. On returning to HILLS, the coupe accelerated, turned, braked to 0 km/h with all four tire contacts, and remained stopped. The game was left running and unpaused in HILLS with COUPE and the chase camera selected.

Evidence rung: **exercised in a local HTTP browser**, with independent automated simulation tests. Standalone packaging is checked separately.

- `npm run check` checks the game, world, vehicle, physics, AI, graphics and server modules.
- `npm test` runs 16 checks against the actual Cannon simulation, steering controller, and pursuit state machine: parsing, speed/police thresholds, escape/bust state transitions, all-vehicle suspension, finite/unlimited velocity, brakes, walls, momentum transfer between cars, pedestrian collision/removal, bike lean/reset, AI steering, a physical police catch/arrest, pedestrian walking/balance/recovery, progressive keyboard steering, precision/speed steering limits, and stable full-input turns at 180 km/h on the coupe and bike. Pedestrian locomotion is an active character force controller with its own horizontal damping and ground-friction tuning.
- Browser: default cap 180; standby at 102.8 km/h; pursuit with three cars above 120; 179.8 km/h at the 180 cap; changing to 100 clamped speed and removed the police; `inf` reached 239.3 km/h. Invalid input displayed an error. Vehicle collisions changed heading and speed.
- Browser: LBX reached 134.3 km/h with both wheels contacting the ground and started a pursuit. A subsequent collision disabled balancing. Traffic/pedestrian/police switches changed live body counts and chase status. Browser console showed no errors during these checks.
- The self-contained `Play.html` bundle loaded and rendered through HTTP with no console errors. Source, textures, fonts, styles, physics, and licenses are embedded. Direct `file://` execution was not exercised because the test browser blocks file URLs.
- Desktop 1440×900 bike and night views were inspected. At 390×844 the document width equalled the viewport width and the bottom speed entry, help, and switches remained inside the viewport. HILLS also drove 21.3 m with four tire contacts and no console error after switching from CITY.
- Local evidence is in `.city/evidence/`. Smoothed browser telemetry near 60 FPS in the desktop checks is a sample, not a cross-device benchmark. Physical touch input and factory vehicle performance are not verified.

Rendering uses original procedural meshes plus the existing bundled CC0 surface textures. Three.js and Cannon ES licenses are embedded in the standalone file. No deployment or external upload was performed in this pass.
