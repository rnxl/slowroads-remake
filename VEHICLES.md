# Roadster, Cybertruck and huge bus

Updated 2026-12-12.

The default coupe has been replaced with an original Tesla Roadster-style sports car. The vehicle selector now includes four vehicles; Hills remains the default map and the normal cap remains 180 km/h.

| Vehicle | Model and driving changes |
| --- | --- |
| Tesla Roadster | Low 1.28 m silhouette, curved bonnet and fender sections, wide rear haunches, continuous dark glass canopy, slim LED headlights, wrapping rear lights, diffuser, Tesla text/badge details, sports wheels, cockpit and dashboard. The approximate model length is 4.6 m. |
| Tesla Cybertruck | Wedge-shaped stainless body, tapered cab, dark glass roof/windscreen, angular black wheel flares, full-width light bars, tonneau ribs, door seams, mirrors, bumpers and a cabin. A separate four-wheel chassis follows the approximate 5.683 m length and 3.635 m wheelbase. |
| Mega double-decker | A 14.4 m bus with two passenger decks, three axles and six individually simulated wheels. Includes window pillars, seats, doors, route displays, roof equipment, mirrors, luggage panel seams and separate lights. Its mass is 21 tonnes in the game, with matching collision geometry and a longer chase camera. |
| Sur-Ron Light Bee X | Preserved, including always-active balance and toggled wheelies. |

The Roadster and Cybertruck geometry was created here from visual references. These are approximations for this game, not licensed Tesla CAD or calibrated Tesla performance simulations. Reference pages: [Tesla Roadster](https://www.tesla.com/roadster), [Roadster photo reference](https://de.motor1.com/news/386804/neuer-tesla-roadster-reichweite-preis-daten/), [Tesla Cybertruck dimensions](https://www.tesla.com/ownersmanual/cybertruck/en_us/GUID-12A976DD-EB60-431B-AFF1-5A37E95006DB.html). Reference images are not included in the game bundle.

City traffic uses the new Roadster body and includes Cybertrucks. Police use a Roadster variant with black/white livery, labels and flashing roof lights. The 120 km/h pursuit threshold, cap eligibility and road-user switches remain available.

`dist/vehicle-specs.js` owns dimensions, axle placement and camera offsets for both rendering and physics. The bus has six suspension raycasts. `syncVehicle` positions every wheel while preserving contact flags; its test now includes all six bus wheels and the Cybertruck. Dark glazing writes depth correctly so seats/bodywork cannot render through it. The previous curved-road collision and suspension fix remains in place.

## Verification

Evidence rung: **exercised in the local HTTP browser preview**.

- All 37 automated checks passed, including all-wheel suspension contact, model-to-physics wheel alignment, bus/truck acceleration, braking, steering, speed caps, resets, road collision streaming, police pursuits and Sur-Ron balance/wheelies.
- All three new models were loaded and visually inspected. The Roadster, Cybertruck and bus were driven in normal browser gameplay. Recorded bus telemetry had six grounded tires and no collisions during that road sample. Truck telemetry had four grounded tires and no collisions in its recorded Hills sample.
- The updated city loaded 14 traffic vehicles, 30 pedestrians and three chasing police units. The new police models were instantiated successfully in the live pursuit.
- The bus camera was checked at desktop size and in a 390-pixel-wide layout; no horizontal page overflow was observed. Touch input itself was not exercised.
- Syntax and self-contained bundle checks passed. A temporary HTTP copy of the bundled file loaded, drove the Roadster with four grounded tires, and logged no console errors or warnings. `Play.html` and the ZIP are rebuilt from the same source. Direct double-click execution remains distinct from the HTTP browser check.

Screenshots, source backups and raw browser telemetry for this pass are under `.models/`. Earlier suspension measurements under `.realism/` describe the earlier vehicle dimensions; the road regression suite also passes with the new Roadster chassis.
