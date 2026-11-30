# How a falling rocket lands *upright*: script and sources

Why now: a giant reusable rocket flew its 15th test flight on 13 Nov 2026 [S2], with plans announced beforehand to
bring both of its stages back to its launch tower [S1]; a preview (9 Nov) and a briefing (14 Nov) covered it. No platform
trend list or view counts were verified. The video explains the generic mechanism by which a falling booster flies
back and lands upright, on a pad on legs. It names no company, vehicle, place or person, shows no tower, and makes no
claim about how this flight went beyond the hook's "tried": the booster was reported diverted to an offshore
splashdown, and AP reported it "fell into the Gulf of Mexico in flames" [S2]; no cited source covers the ship's outcome.

## Long cut, chapter by chapter

| Chapter | Beat | Caption | On screen | Sources |
|---|---|---|---|---|
| 1 · Coming home | `hook` | A giant rocket tried this week to bring both its stages home. How does a falling rocket land upright? | A generic booster (a tall cylinder with an engine bell, four lattice fins, four folding legs) descends on its engine's plume onto a pad on a ground tile: A BOOSTER | [S2] (lifting off ... at 22:47:36 UTC on November 13); [S1] (the booster should return to the launch tower and be caught; the next day SpaceX will try to catch the ship too) |
| 2 · Turning back | `sep` | When the booster drops away from the rest of the rocket, it is still racing upwards and away from its launch site. | The whole flight path (dashed); the upper stage flies on and away; the booster's velocity arrow points up and away: UPPER STAGE, STILL CLIMBING | [S4] (classic ascent phase; the vehicle flies forwards in the ascent phase and rearwards in the approach and landing phases); [S3] (the boostback burn ... sends the rocket shooting back toward the launch pad) |
| | `flip` | Small thrusters, or its swivelling engines, turn it round until its engines point the way it is travelling. | Puffs near the top turn the booster round: THRUSTERS | [S4] (tilt-over manoeuvre relying on RCS (reaction and control system) thrusters ... can be also performed by deflection of the main engine with TVC; the angle of attack varies from 0 to 180°) |
| | `boost` | A short engine burn, the boostback, cancels its speed away from the pad and sends it heading back towards it. | The engine's plume; the thrust arrow points back towards the pad; the velocity arrow shrinks and turns back: BOOSTBACK BURN | [S3] (the boostback burn, which sends the rocket shooting back toward the launch pad); [S4] ('boost-back' phase with targeting the landing site) |
| 3 · Falling | `falls` | Engines off, it falls tail first. Lower down the air is thicker, so at the same speed it meets more drag. | It turns engines-down and falls; the drag arrow (against its motion) grows; its weight points down: DRAG, WEIGHT | [S4] (flies ... rearwards in the approach and landing phases; aerodynamic guided approach phase); [S7] (drag D is equal to the drag coefficient Cd times the density rho (ρ) times half of the velocity V squared); [S8] (the pressure decreases exponentially; the air density depends on both the temperature and the pressure); [S5] (weight ... is always directed towards the center of the earth) |
| | `fins` | Lattice-shaped fins near its top tilt to steer it, guiding it down towards the landing pad. | The fins lit, the booster rocking slightly as it steers; the pad lit: GRID FINS, LANDING PAD | [S3] (endo-atmospheric control with fins; grid fins, stowed for launch ... and deployed for entry: "lattice" and "near its top" rest on the chapter's Fig. 5 photo); [S4] (deployed for the aerodynamic descent / approach phase) |
| 4 · The landing burn | `burn` | Near the ground the engines light again. Their thrust is bigger than its weight, so the falling rocket slows down. | The plume; the thrust arrow longer than the weight arrow; the velocity arrow shrinking: THRUST, WEIGHT | [S3] (the landing burn); [S5] (four forces; add up the forces ... net external force; the resulting motion ... described by Newton's laws of motion) |
| | `gimbal` | The engines swivel to tilt their thrust, turning the rocket so that it stays upright. | The booster leans; its engine bell and thrust arrow tilt; it straightens: ENGINES SWIVEL | [S6] (the thrust line is now inclined to the rocket center line ...; a torque is generated about the center of gravity) |
| | `hover` | It cannot afford to hover: every second its engines hold it up wastes fuel, so the burn is kept short and late. | A fuel gauge draining as it descends on the burn: FUEL | [S3] (throttling down to a hover is technically challenging and inefficient; every second spent hovering is wasted propellant) |
| 5 · Touchdown | `zero` | It is timed so its speed falls to zero at exactly the moment it reaches the ground. | A speed gauge falling to zero as the legs unfold and it touches down: SPEED | [S3] (the rocket has to hit zero velocity at exactly zero altitude) |
| | `touch` | Legs soak up the landing, and the booster can be checked, refuelled and flown again, not thrown away. | Standing on the pad: LANDING LEGS | [S3] (a dedicated system, such as landing legs, is usually used to attenuate the loads of landing; rockets that ... can be refueled and reused like an airplane instead of being thrown away after a single flight) |
| Recap | `r-turn` | After it drops away, the booster turns round and burns its engines to head back towards its launch site. | The turn and the boostback | [S3] [S4] |
| | `r-fall` | It falls tail first, slowed by the air's drag and steered by its fins. | The fall | [S3] [S4] [S7] |
| | `r-burn` | A late burn, swivelling to stay upright, brings its speed to zero just as it lands. | The landing | [S3] [S5] [S6] |

## Short cut

The hook, `flip`, `boost`, `falls`, `fins`, `burn` (short: "Near the ground the engines light again. Thrust bigger
than its weight slows the falling rocket down."), `hover` and `zero`. No claim that is not in the long cut.

## Numbers and how they were rounded

- No numbers are on screen. The sources' vehicle figures (engine counts, thrust, throttle limits, landing precision)
  are left out on purpose.

## What it corrects

- A booster does not hover down gently: hovering wastes fuel, so the landing burn is kept short and late, timed to
  reach zero speed at the ground [S3] ("short and late" is our inference from "every second spent hovering is wasted
  propellant").
- Thrust bigger than weight does not make a falling rocket go up: while it is still falling, it only slows it [S5].
- The boostback is not momentum carrying it back like a boomerang: an engine burn cancels its speed away from the
  pad and sends it back [S3] [S4].

## Simplified on purpose

- Nothing is to scale: the booster, the pad, the path's height and distance, and the arrows are drawn for clarity.
- The path lies in one flat plane; the real path is three-dimensional, and the drawing compresses its height and
  distance.
- The speed and fuel gauges show only the trend (speed falling to zero, fuel being used), not real amounts.
- One engine bell stands for the engines; the fins are drawn as simple lattice panels; the booster lands on legs on a
  pad (some boosters are designed to be caught by arms on their launch tower instead [S1], which the video leaves out;
  the post copy says so).
- "Engines off" for the whole fall: some boosters fire a brief entry burn partway down, which the video leaves out.
- Drag also grows with speed squared [S7]; near its top speed the drag levels off close to the weight, which the drawing
  does not show.

## Left out on purpose

- The company, the vehicle, the place, the people, and how this week's flight went; tower catches; the upper stage's
  own return; landing on a ship at sea; the guidance software.

## Sources

- **[S1]** Astronomy magazine, What's launching this week: SpaceX goes for a Starship double catch (9 Nov 2026): "About
  six and a half minutes after liftoff, the Super Heavy booster should return to the launch tower and be caught by its
  chopstick arms."; "... Ship must run that same landing maneuver over Starbase, settling into the tower's arms
  instead." (the next day the ship is to be caught too: "that same landing maneuver" refers to the ship's own earlier
  practice landings at sea, where it "flips upright, fires its engines, and sets down on the water")
- **[S2]** SpaceNexus, SpaceNexus Daily, Saturday, November 14, 2026: "Launch Library 2 records Starship Flight 15
  lifting off from Starbase, Texas at 22:47:36 UTC on November 13."; "After hot staging, SpaceX posted that Super Heavy
  diverted to an offshore splashdown in the Gulf."; "AP reported the booster fell into the Gulf of Mexico in flames." (the
  briefing says it is AI-generated; the liftoff time rests on Launch Library 2, the diversion on the company's posts)
- **[S3]** National Academies, Blackmore, Autonomous Precision Landing of Space Rockets, in Frontiers of Engineering
  (2017): "The first opportunity to shrink dispersions is the boostback burn"; the boostback burn, "which sends the
  rocket shooting back toward the launch pad."; "For F9R, controlling dispersions requires precision boostback burn
  targeting, endo-atmospheric control with fins"; "F9R's grid fins, stowed for launch (left) and deployed for entry
  (right)."; "The landing burn is the last opportunity to reduce the dispersions"; "For large rocket engines,
  throttling down to a hover is technically challenging and inefficient"; "every second spent hovering is wasted
  propellant."; "For F9R, the rocket has to hit zero velocity at exactly zero altitude."; "A dedicated system, such as
  landing legs, is usually used to attenuate the loads of landing"; "make rockets that, after putting a payload into
  orbit, can be refueled and reused like an airplane" "instead of being thrown away after a single flight".
- **[S4]** DLR and CNES, Klevanski et al., Aerodynamic studies in preparation for CALLISTO (IAC 2018): the "toss-back"
  flight profile: "classic ascent phase", "attitude change phase, called 'tilt-over'-manoeuvre", "'boost-back' phase
  with targeting the landing site", "aerodynamic guided approach phase", "final landing boost and touchdown"; "too high
  in some cases to perform a tilt-over manoeuvre relying on RCS (reaction and control system) thrusters only. As
  alternative, the tilt-over-manoeuvre can be also performed by deflection of the main engine with TVC while the engine
  is still running."; "the vehicle flies forwards in the ascent phase and rearwards in the approach and landing phases,
  during the tilt-over manoeuvre the angle of attack varies from 0 to 180°."
- **[S5]** NASA Glenn Research Center, Four Forces on a Rocket: "In flight, a rocket is subjected to four forces;
  weight, thrust, and the aerodynamic forces, lift and drag."; "The weight force is always directed towards the center
  of the earth ..."; "If we add up the forces, being careful to account for the direction, we obtain a net external force
  on the rocket."; "The resulting motion of the rocket is described by Newton's laws of motion."
- **[S6]** NASA Glenn Research Center, Gimbaled Thrust: "the thrust line is now inclined to the rocket center line at
  an angle a called the gimbal angle."; "Since the thrust no longer passes through the center of gravity, a torque is
  generated about the center of gravity".
- **[S7]** NASA Glenn Research Center, The Drag Equation: "The drag equation states that drag D is equal to the drag
  coefficient Cd times the density rho (ρ) times half of the velocity V squared times the reference area A."
- **[S8]** NASA Glenn Research Center, Earth Atmosphere Model (Metric Units): "In the troposphere, the temperature
  decreases linearly and the pressure decreases exponentially."; "The air density depends on both the temperature and
  the pressure through the equation of state".
