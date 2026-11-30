# How satellites *send and receive* signals from Earth: script and sources

One world (a ground station and five houses on a land tile at Atlanta, a geostationary satellite at 105° W, Earth to
scale with its geostationary ring), two cuts:

- **Long cut** (`long.ts`, 16:9, about 5:10): the SLOWER cut. Seven chapters with chapter cards, 11 story beats, a recap
  of three lines that reopens each part (the station, the satellite, the rooftops), the final hold and the end card.
- **Short cut** (`short.ts`, 9:16, about 2:28): the nine key beats with their shorter captions, no chapter cards. It is
  over X's 2:20, so its X trim (`xDrop: ['shift']`, about 2:12) is made for X.

The kit times every beat from its words with each cut's pace profile (`kit/src/pacing.ts`): the long cut holds each
caption, after it is typed, for 3.0 s + 0.35 s per word at no more than 10 characters a second (the short: 2.5 s +
0.3 s/word, 12 characters a second), counts every label in the beat's reading load, brings labels in one at a time
after the caption is typed, and eases every big camera move and dive over at least 2.5 s (short 1.6 s). The camera is
at rest whenever a text appears. `node tools/timeline.mjs satellite-comms` prints the computed times.

This example was first a 60 s, nine-beat film. The long cut keeps those ideas and adds `why` and `edge`; the library
also holds `ring`, `spread` and `focus` (rows below, marked library), which did not fit a slower 5 minutes.

## The world (one consistent system in every beat)

| Level | What | Unit |
|---|---|---|
| L0 | Earth to scale, the geostationary ring at 42 164 km from Earth's centre (6.6 Earth radii); the satellite glyph is NOT TO SCALE | 1 u = 1 000 km |
| L1 | A land tile at Atlanta: a 9 m uplink dish with its cabinet, five houses with home dishes; the satellite drawn ×3 across one scale break `~37 400 km` (NOT TO SCALE) | 1 u ≈ 1 m |
| L2 | The satellite through a ×7.0 magnifier: the bus opened by a section sweep, the transponder chain | schematic |
| L3 | SECTION A–A: the true-shape section of a home offset dish, the one flat drawing | schematic |

| Spec | Value | Source |
|---|---|---|
| Geostationary altitude / radius / period | 35 786 km above the equator; 42 164 km from Earth's centre; one sidereal day, 23 h 56 min | [S1] [S2] [S7] |
| Uplink / downlink band (Ku, fixed-satellite service) | 14.0-14.5 GHz up, 11.7-12.2 GHz down; shown 14.0 and 11.7 GHz | [S5] |
| Frequency shift | 14.0 − 2.3 = 11.7 GHz (derived from the two band edges) | [S5], derived |
| Transponder chain | input filter → low-noise amplifier → mixer + local oscillator → output filter → power amplifier (travelling-wave tube) | [S3] [S6] |
| Space Ku-band travelling-wave tube | about 150 W | [S10] |
| Uplink dish beam width | 70 λ / D = 70 × 0.0214 m / 9 m ≈ 0.17° | [S8], derived |
| Beam width at the satellite | 2 × 37 417 km × tan(0.085°) ≈ 110 km, shown `~100 km wide here` | derived from [S8] |
| Satellite slot | 105° W, an example slot over the Americas | (example) |
| Look angles from Atlanta (33.8° N, 84.4° W) to 105° W | elevation 44.9°, azimuth 214.1°, slant range 37 417 km; shown `az 214° · el 45°`, `~37 400 km` | [S4], recomputed |
| Footprint EIRP and dish size | 50 dBW ≈ 50 cm dish; 44 dBW ≈ 95-120 cm dish (shown 1.1 m) | [S11] |
| Offset dish | the beam arrives about 22° off the face's own axis (it varies by dish) | [S12] |
| One hop, up and back down | 2 × 37 417 km / 299 792 km/s = 0.2496 s, shown `250 ms` | [S9], derived; [S7] gives about 240 ms from the equator |

## Long cut: chapter by chapter

Each row is one beat. Numbers on screen ride on mono plates; the caption says what happens and why.

### 1 · Up and back down

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `loop` | A dish sends a signal up to a satellite, which sends it back down to a whole region. | uplink column and downlink fan (violet); `UPLINK · 14.0 GHz`, `DOWNLINK · 11.7 GHz`; scale break `~37 400 km`; NOT TO SCALE | [S3] [S5] [S6]; [S4] (slant range) |
| `why` | Earth is curved, so two dishes far apart cannot see each other. A satellite high above can see both. | surface to L0: Atlanta and Los Angeles on the globe, the straight line from Atlanta leaves into space (`STRAIGHT ON: INTO SPACE`), both see the satellite | [S13] ("radio waves ... travel by line of sight and so are obstructed by the curve of the Earth") |

### 2 · The orbit

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `orbit` | At 35 786 km above the equator it circles once a day, as fast as Earth turns, so it seems to stand still. | L0: the satellite over its pin through a sidereal-day time-lapse (8 steps of 45°); dimension `35 786 km`; chip `TIME-LAPSE · 23 h 56 min` | [S1] [S2] [S7] |
| `ring` (library) | Every geostationary satellite shares this one ring above the equator, each parked in its own slot. | the ring with other satellites in their slots; ours lit, `OURS: 105° W` | [S7] ("must all occupy a single ring above the equator"; "a limited number of orbital slots") |

### 3 · The uplink

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `uplink` | A big dish squeezes the signal into a narrow beam, so most of its power reaches the satellite. | dive to L1 at Atlanta: the 9 m dish lit, the beam column; `beam 0.17°`; hand-off `UPLINK · 14.0 GHz` rides up | [S8] (beam width 70 λ / D), derived |
| `spread` (library) | Even a beam this narrow spreads out. By the time it reaches orbit it is about 100 km wide. | the column widens to the satellite end across the break; `~100 km wide here`; NOT TO SCALE | derived from [S8] and [S4] |

### 4 · Inside the satellite

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `catch` | On board, a filter keeps only the uplink band, and a low-noise amplifier lifts the faint signal. | ×7.0 magnifier on the bus (`ZOOM ×7.0`), section sweep; `FILTER`, `LOW-NOISE AMP`; `14.0 GHz` rides the chain | [S3] [S6] |
| `shift` | It shifts the signal to a new frequency, so its loud output cannot drown out the faint input. | `MIXER`, `OSCILLATOR` (pulsing), `14.0 − 2.3 = 11.7 GHz`, `OUTPUT FILTER` | [S3] [S5] [S6] |
| `power` | Sunlight on the solar wings makes electricity, which powers the final amplifier: a travelling-wave tube. | `SOLAR WING`, sunlight, then current to `TRAVELLING-WAVE TUBE`; `~150 W · 11.7 GHz`; hand-off `DOWNLINK · 11.7 GHz` | [S6] [S10] |

### 5 · Down to you

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `footprint` | The downlink spreads over a whole country. Every dish inside this footprint can pick it up. | surface to L0: the downlink beam and three footprint contours on the globe, solid in the signal colour that keeps 3:1 on the planet in every palette, with a tint that is strongest at the centre; receivers light in order of distance; NOT TO SCALE | [S11] (footprint maps); contour radii 900 / 1 600 / 2 300 km are a schematic country-sized beam |
| `edge` | The signal is weaker toward the edge of the footprint, so dishes there need to be bigger. | the camera eases in on the footprint; a small ring marks the centre (`50 dBW · 50 cm dish`), a bigger one the outer contour's east point, where Boston sits (`44 dBW · 1.1 m dish`) | [S11] |
| `aim` | Every dish aims at the same still point in the sky, so none of them ever has to move. | dive to the rooftops: parallel aim lines from every dish; N arrow; `az 214° · el 45°` | [S7] ("eliminates the need for ground stations to have movable antennas"); [S4] (look angles) |
| `focus` (library) | Its curve gathers the faint signal and reflects it into the receiver at its focus, the LNB. | cutting line A–A, then `SECTION A–A · SIDE VIEW`: parallel rays reflect into the focus; `LNB`; `22°` | [S8] (parabola focus); [S12] (offset angle) |

### 6 · The delay

| Beat | Caption | On screen | Sources |
|---|---|---|---|
| `delay` | Even at the speed of light, the trip up and back down takes about a quarter of a second. | the packet rides up and down with a counter, `SLOWED ×10`, `250 ms`; scale break `~37 400 km` | [S9] (c = 299 792 km/s), [S4] (slant range), derived; [S7] |

### 7 · Recap

Three lines, each reopening its part with a slow camera move (the recap is not a static shot):

| Beat | Caption | Reopens | Sources |
|---|---|---|---|
| `r-up` | A big dish beams the signal up to a satellite 35 786 km high. | the station, uplink live | as `uplink`, `orbit` |
| `r-chain` | On board it is filtered, shifted to a new frequency and amplified. | the satellite, lit | as chapter 4 |
| `r-down` | Then it comes back down, and every dish in the footprint can pick it up. | the rooftops, downlink live, the hero dish lit | as `footprint` |

(Library recap lines not in this cut: `r-orbit`, `r-dish`, `r-delay`.)

Then the final hold (everything at rest strength, no text) and the end card (the brand from brand.json).

## Short cut

Six chapter labels (no cards), nine story beats in this order, with their `short` captions where they differ. The hook:
the headline from 0.25 s over the tile at full strength, gliding into the header at about 2.5 s; the first caption lands
at about 4 s. In the footprint beat the satellite stays just off the frame's bottom-left (under the platform UI it
would be hidden) and its downlink comes in from the corner:

| Chapter | Beat | Caption in the short cut |
|---|---|---|
| Up and down | `loop` | A dish sends a signal up to a satellite, which sends it back down to a whole region. |
| The orbit | `orbit` | 35 786 km above the equator, it circles once a day, so it seems to stand still. |
| The uplink | `uplink` | A big dish squeezes the signal into a narrow beam, so most of it reaches the satellite. |
| On board | `catch` | On board, a filter keeps only the uplink signal, and an amplifier lifts it. |
| On board | `shift` | It shifts the signal to a new frequency, so its loud output cannot drown out the faint input. (dropped in the X trim) |
| On board | `power` | Sunlight on the solar wings powers the final amplifier, a travelling-wave tube. |
| Down to you | `footprint` | The downlink spreads over a whole country. Every dish inside this footprint can pick it up. |
| Down to you | `aim` | Every dish aims at the same still point in the sky, so none of them ever has to move. |
| The delay | `delay` | Even at the speed of light, the trip up and back down takes about a quarter of a second. |

## Numbers and how they were rounded

- `35 786 km` is the altitude above the equator [S1] [S7]; the period is one sidereal day, 23 h 56 min 4 s, shown as
  `23 h 56 min` [S7].
- `~37 400 km` is the slant range from Atlanta to 105° W (37 417 km, recomputed with the method in [S4]); it is longer
  than the altitude because Atlanta is not under the satellite.
- `beam 0.17°`: the half-power beam width of a parabolic dish is about 70 λ / D degrees [S8]; λ = c / 14.0 GHz =
  0.0214 m, D = 9 m.
- `~100 km wide here`: 0.17° over 37 417 km is about 110 km; the label says about 100 km.
- `14.0 − 2.3 = 11.7 GHz`: the lower edges of the Ku uplink and downlink bands [S5]; the mixer's sum product
  (16.3 GHz) is removed by the output filter [S3] [S6].
- `~150 W`: a typical space Ku-band travelling-wave tube [S10].
- `50 dBW · 50 cm dish` and `44 dBW · 1.1 m dish`: the dish-size rows of the footprint tables [S11] (44 dBW is
  95-120 cm; shown as 1.1 m).
- `az 214° · el 45°`: the look angles from Atlanta to 105° W (214.1°, 44.9°), with the method of [S4].
- `22°`: the typical offset of an offset dish's beam from its face's axis [S12]; it varies by dish.
- `250 ms`: 2 × 37 417 km / 299 792 km/s = 0.2496 s [S9]; [S7] gives about 240 ms for a station on the equator
  (directly under the satellite the minimum is 0.239 s).
- Post copy "about 75 000 km, up and back down": 2 × 37 417 km = 74 834 km (from Atlanta; [S4], derived).
- `ZOOM ×7.0`, `SLOWED ×10`, `TIME-LAPSE`, `NOT TO SCALE` are honest labels for what the drawing does, not claims.

## Sources

- **[S1]** ESA, Types of orbits. https://www.esa.int/Enabling_Support/Space_Transportation/Types_of_orbits
- **[S2]** NASA Earth Observatory, Catalog of Earth Satellite Orbits. https://science.nasa.gov/earth/earth-observatory/catalog-of-earth-satellite-orbits
- **[S3]** S. V. Hum, University of Toronto ECE422, Satellite Links. https://www.waves.utoronto.ca/prof/svhum/ece422/notes/23-satellite.pdf
- **[S4]** G. D. Durgin, Georgia Tech ECE 6390, ASD5 Earth Station Look Angles. https://propagation.ece.gatech.edu/ECE6390/notes/ASD5.pdf
- **[S5]** 47 CFR § 25.202, Frequencies, frequency tolerance, and emission limits. https://www.law.cornell.edu/cfr/text/47/25.202
- **[S6]** Wikipedia, Transponder (satellite communications). https://en.wikipedia.org/wiki/Transponder_(satellite_communications)
- **[S7]** Wikipedia, Geostationary orbit. https://en.wikipedia.org/wiki/Geostationary_orbit
- **[S8]** Wikipedia, Parabolic antenna. https://en.wikipedia.org/wiki/Parabolic_antenna
- **[S9]** NIST CODATA, speed of light in vacuum. https://physics.nist.gov/cgi-bin/cuu/Value?c
- **[S10]** Thales, Travelling Wave Tubes for Space. https://www.thalesgroup.com/en/solutions-catalogue/space/travelling-wave-tubes-space-navigation
- **[S11]** LyngSat footprint tables (EIRP and dish size). https://lyngsat.com/maps/footprints/Eutelsat-9B-Wide.html
- **[S12]** Satellite Signals (satsig), 22 deg offset dish. https://www.satsig.net/22-deg-offset-dish.htm
- **[S13]** Wikipedia, Communications satellite. https://en.wikipedia.org/wiki/Communications_satellite

The world is drawn only with isogen and the kit's primitives (no icon-archive art). The sound is the kit's synthesized
cues and music bed (no samples, never the Envato sprite).
