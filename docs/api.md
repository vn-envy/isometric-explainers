# Kit API reference

Generated from `kit/src` by `node tools/apidoc.mjs`. Import the kit in a topic as
`import * as K from 'isometric-explainers/kit'` (or `'../../kit/src'` inside this package) and call `K.<name>`.
`docs/building-a-world.md` explains how the pieces fit; `kit/README.md` has the longer notes.

## Start here

The functions a world uses most, by job. Each links to its module table below.

**Camera and placing**

- [`cam`](#cam) a camera: zoom k (screen px per world unit) and the world point f that it draws at screen point (sx, sy)
- [`camAt`](#cam) a camera whose focus sits at a fraction of the frame: camAt(k, focus, .4, .55)
- [`camLerp`](#cam) glide: zoom interpolates in log space, the focus glides in world space, the screen anchor in screen space
- [`scr`](#cam) the screen point of world point q seen by camera c (label anchors, leaders, caption anchors)
- [`A`](#frame) pick a value by aspect: A(horizontal, vertical)
- [`FR`](#frame) the current frame: aspect, W x H, safe area, text scale, vertical (true in 9:16); setAspect changes it when a cut loads, so read it at draw time
- [`setLOD`](#iso) set the curve detail to the camera zoom: ringPts and visibleArc (and cylAxis, frustum, ellipseW, built on them) then sample about 9 px a segment; call setLOD(c.k) in draw() before building curved shapes at camera c

**Shapes in the world (metres or schematic units)**

- [`box`](#iso) an axis-aligned box in world numbers: low corner (u0, v0, w0), positive size du x dv x dw; returns its three visible faces, the +v side ('mid', o.left), the +u side ('shade', o.right) and the top ('face', o.top); o.stroke, o.w
- [`cyl`](#iso) an upright cylinder (axis along +w) in world numbers: base centre (u, v, w0), radius r, height h; side tone 'mid', top 'face' (o.side, o.face override)
- [`cylAxis`](#iso) P2 cylinder along any axis: side = hull of both end rings, the cap facing the eye on top
- [`frustum`](#iso) N2 frustum / stepped tower: convex hull of horizontal rings [[h, r], ...] plus the top cap
- [`plate3`](#iso) P7 thin plate in any plane: back copy offset along the hidden side in `back`, front in `fill`
- [`tube`](#iso) P6 outlined tube along a 3-D polyline; the width is fixed on screen
- [`loft`](#iso) N4 lofted, twisted thin plate (blades, vanes, wings).
- [`stage`](#iso) the stage tile: a terrain slab S x S x T whose two visible sides are section faces, with up to 3 strata lines
- [`ghost`](#iso) N3 ghost state: fill none, shade stroke, dashed.

**Flat shapes from projected points (pts.map(K.proj))**

- [`proj`](#iso) P for a world point [u, v, w]: the projected point poly, line, dot, circ and ring take (for a screen pixel use scr)
- [`poly`](#iso) a filled polygon through points already projected with P / proj (pts.map(K.proj)), not world points; fill and stroke are token names (default 'face' and 'stroke', stroke null for none), w the width before SW (default 1.7)
- [`line`](#iso) a polyline through points already projected with P / proj, not world points; stroke is a token name (default 'detail'), w the width before SW (default 2.2)

**Drawing at a camera**

- [`em`](#svg) emit isogen shapes (built from world numbers or projected points) for a role in a state at a camera, as an SVG string, painted in array order.
- [`place`](#cam) move isogen shapes (their points already projected: box, cyl, poly of proj points ...) to screen pixels at camera c, in place, scaling radii by k; em() calls it, so call it yourself only for shapes you emit another way (for one world point use scr)
- [`path`](#svg) a screen polyline
- [`circle`](#svg) a screen circle (an SVG string): centre c and radius r in px, fill a colour; o.stroke, o.w, o.op, o.dash
- [`arrowHead`](#svg) a filled arrow head at p1 coming from p0
- [`monoText`](#text) mono text at (x, baseline y).

**Colour (roles, never hex)**

- [`col`](#palette) one token of a role: col('power', 'detail')
- [`live`](#palette) the live colour of a role's phenomenon (comets, current dashes, wavefronts)
- [`accent`](#palette) the accent (caption rims, leaders, plate rims, progress) of a role
- [`page`](#palette) page tokens: bg, ink, muted, surface, track
- [`markOn`](#palette) the colour of a role's meaning-carrying mark drawn ON a given colour: its live colour when that keeps 3:1 against the colour beneath (WCAG 1.4.11), else the first of its stroke / card / the page ink that does
- [`textOn`](#palette) text in an accent colour falls back to ink where the accent would read below WCAG AA (4.5:1) on its plate

**Invisible things and QA marks**

- [`mark`](#phen) register a live mark: fg drawn on `on` (default the page).
- [`moving`](#phen) declare the screen box of world points as moving this frame (captions must not cover it; qa.mjs checks)
- [`action`](#phen) declare the beat's ACTION this frame (the subject itself moving: a vehicle driving, hopping, rolling): a moving region for the caption check, and QA wants no new label, plate or note to appear while it runs, nor within 1 s before it starts (show the plates first, then let the action play: one new thing at a time)
- [`keepClear`](#phen) keep a screen box clear of every text (a force arrow's head, the point a label must not hide): screen points, a pad
- [`current`](#phen) electric current: a dashed line on the conductor's axis, dashes travelling source -> load at constant speed.
- [`waveArcs`](#phen) directed beam: wavefront arcs in the screen-facing plane through the axis (a section through the beam).
- [`arcArrow`](#phen) rotation sense: 90-120 deg of a world ring in the plane of rotation (e1, e2), with a filled head; draw 0..1
- [`packet`](#labels) the product's packet glyph (data riding a physical path)

**Labels and captions (timed by the beat's Clock)**

- [`label`](#labels) a part label for item `id` on a hairline from the part (from) to the plate (to)
- [`tagItem`](#labels) an accent tag chip for item `id`
- [`qtyItem`](#labels) a quantity plate for item `id`
- [`hair`](#labels) a hairline from a part to a label point, with a port dot on the part; `id` is the text it leads to (QA checks the line crosses no other text)
- [`capH`](#timeline) a caption beside its anchor (16:9): side 'right' puts the plate to the anchor's right; x / y pin the plate's corner
- [`capV`](#timeline) a caption as a band at the top or bottom of the frame (9:16), its leader dropping to the anchor
- [`bubble`](#bubble) draw-on: source circle 0-.3 s, tangents .2-.5, rim traced from the tangent points .35-.85, content .6-.9; leaving 0..1 reverses

**Time**

- [`seg`](#ease) 0..1 progress of t through [a, b]
- [`clamp`](#ease) x limited to [a, b] (default 0..1)
- [`lerp`](#ease) a + (b - a) * s
- [`inOut`](#ease) cubic ease in and out on 0..1 (not clamped: ease(x) clamps x first)
- [`trap`](#ease) a trapezoid speed profile (accelerate, cruise, decelerate) integrated to 0..1
- [`integrator`](#ease) a running integral of rate(t) on a fixed grid, for anything whose speed changes over time (rotors, flows): returns phase(t) = integral of rate from 0 to t, exact for the same t on every frame

## iso

Isometric geometry.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `V3` | type | `type V3 = [number, number, number];` |  |
| `V2` | type | `type V2 = [number, number];` |  |
| `Shape` | type | `type Shape = any;` |  |
| `Tones` | type | `type Tones = { top?: string; left?: string; right?: string };` |  |
| `P` | const | `P: (u: number, v: number, w?: number) => V2` | the isometric projection of world (u, v, w): [(u - v) cos 30, (u + v) / 2 - w] (+u goes right and down on screen, +v left and down, +w up) |
| `poly` | const | `poly: (pts: number[][], fill?: string, stroke?: string \| null, w?: number, o?: any) => Shape` | a filled polygon through points already projected with P / proj (pts.map(K.proj)), not world points; fill and stroke are token names (default 'face' and 'stroke', stroke null for none), w the width before SW (default 1.7) |
| `line` | const | `line: (pts: number[][], stroke?: string, w?: number, o?: any) => Shape` | a polyline through points already projected with P / proj, not world points; stroke is a token name (default 'detail'), w the width before SW (default 2.2) |
| `dot` | const | `dot: (p: number[], r: number, fill?: string, o?: any) => Shape` | a filled circle at a projected point p, radius r in world units (scaled by the camera's k) |
| `circ` | const | `circ: (p: number[], r: number, fill?: string, stroke?: string, w?: number, o?: any) => Shape` | a circle at a projected point p, radius r in world units (fill default 'none', stroke default 'detail') |
| `ring` | const | `ring: (p: number[], r: number, stroke?: string, w?: number, o?: any) => Shape` | a flat horizontal ring (w = const) of radius r in world units around a projected centre p, drawn as an ellipse |
| `G` | const | `G: (cls: string, ch: Shape[], o?: any) => Shape` |  |
| `cyl` | const | `cyl: (u: number, v: number, w0: number, r: number, h: number, o?: any) => Shape` | an upright cylinder (axis along +w) in world numbers: base centre (u, v, w0), radius r, height h; side tone 'mid', top 'face' (o.side, o.face override) |
| `box` | const | `box: (u0: number, v0: number, w0: number, du: number, dv: number, dw: number, o?: any) => Shape[]` | an axis-aligned box in world numbers: low corner (u0, v0, w0), positive size du x dv x dw; returns its three visible faces, the +v side ('mid', o.left), the +u side ('shade', o.right) and the top ('face', o.top); o.stroke, o.w |
| `boxT` | const | `boxT: (u0: number, v0: number, w0: number, du: number, dv: number, dw: number, tf: any, o?: any) => Shape[]` |  |
| `clipBox` | const | `clipBox: (...a: any[]) => Shape[]` |  |
| `onU` | const | `onU: (pr: number[][], u: number, fill?: string, stroke?: string \| null, w?: number) => Shape` |  |
| `onV` | const | `onV: (pr: number[][], v: number, fill?: string, stroke?: string \| null, w?: number) => Shape` |  |
| `onW` | const | `onW: (pr: number[][], w0: number, fill?: string, stroke?: string \| null, w?: number) => Shape` |  |
| `plateU` | const | `plateU: (pr: number[][], u: number, d: number, fill: string) => Shape[]` |  |
| `plateW` | const | `plateW: (pr: number[][], w0: number, t: number, fill: string) => Shape[]` |  |
| `prism` | const | `prism: (profile: number[][], w0: number, h: number, o?: any) => Shape[]` |  |
| `circleP` | const | `circleP: (r: number, n?: number, cx?: number, cy?: number) => V2[]` |  |
| `rectP` | const | `rectP: (w: number, h: number, cx?: number, cy?: number) => V2[]` |  |
| `hexP` | const | `hexP: (r: number) => V2[]` |  |
| `gearP` | const | `gearP: (r: number, teeth: number, depth: number) => V2[]` |  |
| `arrowP` | const | `arrowP: (len: number, shaft: number, head: number, headLen: number) => V2[]` |  |
| `rot2` | const | `rot2: (pr: number[][], deg: number, cx?: number, cy?: number) => V2[]` |  |
| `shift2` | const | `shift2: (pr: number[][], dx: number, dy: number) => V2[]` |  |
| `thickPath` | const | `thickPath: (pts: number[][], t: number) => V2[]` |  |
| `walk` | const | `walk: (sh: Shape[], fn: (s: any) => void) => void` |  |
| `isoEmit` | const | `isoEmit: (shapes: Shape[], p: Record<string, string>, animated: boolean, S: number) => string` |  |
| `VIEW` | const | `VIEW: V3` | (1,1,1) projects to a point: it is the eye direction |
| `add` | const | `add: (a: V3, b: V3): V3` |  |
| `sub` | const | `sub: (a: V3, b: V3): V3` |  |
| `mul` | const | `mul: (a: V3, k: number): V3` |  |
| `dot3` | const | `dot3: (a: V3, b: V3)` |  |
| `cross` | const | `cross: (a: V3, b: V3): V3` |  |
| `len3` | const | `len3: (a: V3)` |  |
| `unit` | const | `unit: (a: V3): V3` |  |
| `lerp3` | const | `lerp3: (a: V3, b: V3, s: number): V3` |  |
| `proj` | const | `proj: (q: V3): V2` | P for a world point [u, v, w]: the projected point poly, line, dot, circ and ring take (for a screen pixel use scr) |
| `mean` | const | `mean: (ps: V3[]): V3` |  |
| `depth` | const | `depth: (q: V3)` | painter's depth u + v + w: a larger value is nearer the eye, so draw the smallest first |
| `rotAxis` | function | `rotAxis(v: V3, a: V3, ang: number): V3` | rotate v about unit axis a by ang (rad), Rodrigues |
| `U` | const | `U: V3` |  |
| `Vv` | const | `Vv: V3` |  |
| `Wz` | const | `Wz: V3` |  |
| `tone` | function | `tone(n: V3, t: Tones = {})` | the tone token of a visible face from its outward normal n: mostly +w is 'face' (t.top), mostly +v 'mid' (t.left), mostly +u 'shade' (t.right) |
| `ONE` | const | `ONE: (c: string): Tones` |  |
| `hull` | function | `hull(pts: V2[]): V2[]` |  |
| `basis` | function | `basis(axis: V3): [V3, V3]` |  |
| `setLOD` | const | `setLOD: (k: number)` | set the curve detail to the camera zoom: ringPts and visibleArc (and cylAxis, frustum, ellipseW, built on them) then sample about 9 px a segment; call setLOD(c.k) in draw() before building curved shapes at camera c |
| `nFor` | const | `nFor: (r: number)` |  |
| `ringPts` | const | `ringPts: (c: V3, axis: V3, r: number, n?: number): V3[]` |  |
| `ringFrame` | const | `ringFrame: (c: V3, e1: V3, e2: V3, r: number, n = 36, a0 = 0, a1 = Math.PI * 2): V3[]` | ring with an explicit in-plane frame (so marks on it turn with a part); a0..a1 radians |
| `cylAxis` | function | `cylAxis(p0: V3, p1: V3, r: number, t: Tones = {}, o: { side?: string; cap?: string; stroke?: string; w?: number } = {}): Shape[]` | P2 cylinder along any axis: side = hull of both end rings, the cap facing the eye on top |
| `extrude` | function | `extrude(profile: V2[], origin: V3, e1: V3, e2: V3, dep: V3, t: Tones = {}, o: { cap?: string; band?: string; stroke?: string; w?: number } = {}): Shape[]` | P3 extrusion of a 2-D profile along any direction; visible walls whose normals turn < 40 deg merge into one band |
| `lathe` | function | `lathe(u: number, v: number, w0: number, prof: V2[], fill = 'mid', o: { cap?: string } = {}): Shape[]` | P4 lathe about a vertical axis from a [radius, height] profile (pinches on tall thin bodies: use frustum) |
| `union` | function | `union(parts: { c?: V3; r?: number; pts?: V2[] }[], fill: string): Shape[]` | P5 outlined union ("blob"): only the outer silhouette keeps an outline (clouds, foliage) |
| `sphere` | const | `sphere: (c: V3, r: number, fill = 'mid')` |  |
| `ellipsoidPts` | function | `ellipsoidPts(c: V3, a: V3, b: V3, h: V3, clip?: (q: V3) => boolean, n = 24): V3[]` | P8 convex smooth solid: any convex body projects to the hull of its sampled surface points |
| `convex` | const | `convex: (pts3: V3[], fill: string, stroke?: string, w?: number)` |  |
| `sectionW` | function | `sectionW(c: V3, a: V3, b: V3, h: V3, wc: number, n = 48): V3[]` | flat cut of an ellipsoid at w = wc (its section ellipse), for half-solids |
| `puff` | const | `puff: (c: V3, r: number, wmin: number)` | a sphere clipped to w >= wmin: flat-bottomed puffs (clouds, foliage, mounds), for union() |
| `visibleArc` | function | `visibleArc(c: V3, axis: V3, r: number, n?: number): V2[]` | P9 visible half of a ring around an axis (bands, seams, the front arcs of the wrap rule) |
| `ellipseW` | const | `ellipseW: (c: V3, r: number)` |  |
| `tube` | function | `tube(pts: V3[], width: number, fill = 'mid', outline = 1.4): Shape[]` | P6 outlined tube along a 3-D polyline; the width is fixed on screen |
| `plate3` | function | `plate3(profile: V2[], origin: V3, e1: V3, e2: V3, t: number, fill: string, back = 'shade'): Shape[]` | P7 thin plate in any plane: back copy offset along the hidden side in `back`, front in `fill` |
| `onPlane` | function | `onPlane(profile: V2[], origin: V3, e1: V3, e2: V3, fill: string, stroke: string \| null = null, w?: number)` | flat mark on any plane (generalised onU/onV/onW) |
| `lineOn` | function | `lineOn(pts: V2[], origin: V3, e1: V3, e2: V3, stroke: string, w: number)` |  |
| `leafP` | const | `leafP: (L: number, Wd: number, n = 16): V2[]` |  |
| `stadiumP` | const | `stadiumP: (L: number, R: number, n = 14): V2[]` |  |
| `archP` | const | `archP: (Wd: number, H: number, R: number, n = 12): V2[]` |  |
| `boxQ` | function | `boxQ(o: V3, a: V3, b: V3, c: V3, ov: Record<string, string> = {}, sty: { stroke?: string; w?: number } = {}): Shape[]` | N1 oriented box: origin + edge vectors a, b, c. |
| `frustum` | function | `frustum(c: V3, rings: V2[], fill = 'mid', cap = 'face'): Shape[]` | N2 frustum / stepped tower: convex hull of horizontal rings [[h, r], ...] plus the top cap |
| `ghost` | function | `ghost(shapes: Shape[], stroke = 'shade'): Shape[]` | N3 ghost state: fill none, shade stroke, dashed. |
| `glass` | function | `glass(shapes: Shape[]): Shape[]` | glass state: fill none, solid shade outline (something genuinely transparent) |
| `loft` | function | `loft(st: { c: V3; le: V3; chord: number; off: number }[], thick: number, o: { fill?: string; back?: string } = {}): Shape[]` | N4 lofted, twisted thin plate (blades, vanes, wings). |
| `stage` | function | `stage(u0: number, v0: number, u1: number, v1: number, T: number, strata: number[] = [.35, .7]): Shape[]` | the stage tile: a terrain slab S x S x T whose two visible sides are section faces, with up to 3 strata lines |
| `along` | function | `along(pts: V3[], s: number): V3` | a cumulative-length point along a world polyline (s in 0..1) |

## ease

x limited to [a, b] (default 0..1)

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `clamp` | const | `clamp: (x: number, a = 0, b = 1)` | x limited to [a, b] (default 0..1) |
| `seg` | const | `seg: (t: number, a: number, b: number)` | 0..1 progress of t through [a, b] |
| `frac` | const | `frac: (t: number, a: number, d: number)` | 0..1 progress of t through [a, a + d] |
| `lerp` | const | `lerp: (a: number, b: number, s: number)` | a + (b - a) * s |
| `inOut` | const | `inOut: (x: number)` | cubic ease in and out on 0..1 (not clamped: ease(x) clamps x first) |
| `ease` | const | `ease: (x: number)` |  |
| `out3` | const | `out3: (x: number)` |  |
| `smooth` | const | `smooth: (x: number)` |  |
| `bez` | function | `bez(x1: number, y1: number, x2: number, y2: number)` | cubic-bezier(x1,y1,x2,y2) solved numerically |
| `EASE` | const | `EASE` | the house ease, cubic-bezier(.45, 0, .25, 1) |
| `trap` | const | `trap: (x: number, f = .12)` | a trapezoid speed profile (accelerate, cruise, decelerate) integrated to 0..1 |
| `rng` | function | `rng(seed: number)` | deterministic pseudo-random sequence (never Math.random in a frame) |
| `integrator` | function | `integrator(rate: (t: number) => number, until: number, dt = 1 / 600)` | a running integral of rate(t) on a fixed grid, for anything whose speed changes over time (rotors, flows): returns phase(t) = integral of rate from 0 to t, exact for the same t on every frame |

## frame

The frame.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `Aspect` | type | `type Aspect = '16x9' \| '9x16';` |  |
| `Rect` | type | `type Rect = { x0: number; y0: number; x1: number; y1: number };` |  |
| `ASPECTS` | const | `ASPECTS: Record<Aspect, Spec>` |  |
| `FR` | const | `FR` | the current frame: aspect, W x H, safe area, text scale, vertical (true in 9:16); setAspect changes it when a cut loads, so read it at draw time |
| `setAspect` | function | `setAspect(a: Aspect)` |  |
| `A` | const | `A: (h: T, v: T): T` | pick a value by aspect: A(horizontal, vertical) |
| `at` | const | `at: (fx: number, fy: number): [number, number]` | a point given as fractions of the frame |
| `inset` | const | `inset: (r: Rect, m: number): Rect` | the safe rectangle shrunk by m px |
| `centreX` | const | `centreX: ()` |  |
| `centreY` | const | `centreY: ()` |  |

## palette

Palettes.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `Role` | type | `type Role = 'structure' \| 'ground' \| 'water' \| 'air' \| 'power' \| 'signal';` |  |
| `State` | type | `type State = 'normal' \| 'lit';` |  |
| `Tokens` | type | `type Tokens = Record<string, string>;` |  |
| `PALETTE_NAMES` | const | `PALETTE_NAMES: string[]` |  |
| `setPalette` | function | `setPalette(name: string)` |  |
| `paletteName` | const | `paletteName: ()` |  |
| `paletteKind` | const | `paletteKind: (): 'colour' \| 'mono' \| 'accent'` |  |
| `isDark` | const | `isDark: ()` |  |
| `markTheme` | const | `markTheme: (): string` |  |
| `page` | const | `page: (): Tokens` | page tokens: bg, ink, muted, surface, track |
| `ramp` | function | `ramp(role: Role \| string, state: State \| string = 'normal'): Tokens` | the token map for a role in a state, ready for emit(): face mid shade stroke detail mark plate card active accent ink hot go gold ... |
| `col` | const | `col: (role: Role \| string, token: string, state: State \| string = 'normal')` | one token of a role: col('power', 'detail') |
| `accent` | const | `accent: (role: Role \| string)` | the accent (caption rims, leaders, plate rims, progress) of a role |
| `live` | const | `live: (role: Role \| string)` | the live colour of a role's phenomenon (comets, current dashes, wavefronts) |
| `luminance` | function | `luminance(h: string)` |  |
| `contrast` | function | `contrast(a: string, b: string)` |  |
| `markOn` | function | `markOn(role: Role \| string, on: string, min = 3)` | the colour of a role's meaning-carrying mark drawn ON a given colour: its live colour when that keeps 3:1 against the colour beneath (WCAG 1.4.11), else the first of its stroke / card / the page ink that does |
| `textOn` | function | `textOn(fg: string, bg: string, min = 4.5)` | text in an accent colour falls back to ink where the accent would read below WCAG AA (4.5:1) on its plate |
| `inkTint` | function | `inkTint(fg: string, bg: string, min = 4.5)` | a colour as text on bg: itself if it reads at AA, else mixed toward the page ink just until it does (keeps the hue: an Indic headline's payoff word, which has no italic, is set in this colour) |
| `mixHex` | function | `mixHex(a: string, b: string, k: number)` |  |
| `grey` | function | `grey(h: string)` | greyscale by luminance (the brand mark in mono palettes) |

## cam

The camera is a world->screen affine applied when shapes are emitted (k px per world unit, a focus point f placed at * screen point sx, sy).

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `Cam` | type | `type Cam = { k: number; f: V3; sx: number; sy: number };` |  |
| `cam` | const | `cam: (k: number, f: V3, sx: number, sy: number): Cam` | a camera: zoom k (screen px per world unit) and the world point f that it draws at screen point (sx, sy) |
| `camAt` | const | `camAt: (k: number, f: V3, fx: number, fy: number): Cam` | a camera whose focus sits at a fraction of the frame: camAt(k, focus, .4, .55) |
| `scr` | function | `scr(c: Cam, q: V3): [number, number]` | the screen point of world point q seen by camera c (label anchors, leaders, caption anchors) |
| `place` | function | `place(shapes: Shape[], c: Cam)` | move isogen shapes (their points already projected: box, cyl, poly of proj points ...) to screen pixels at camera c, in place, scaling radii by k; em() calls it, so call it yourself only for shapes you emit another way (for one world point use scr) |
| `camLerp` | function | `camLerp(a: Cam, b: Cam, s: number): Cam` | glide: zoom interpolates in log space, the focus glides in world space, the screen anchor in screen space |
| `camPush` | function | `camPush(c: Cam, q: V3, z: number): Cam` | micro push: zoom by (1 + z) about the world point q (keeps q fixed on screen) |
| `fit` | function | `fit(pts: V3[], r: Rect \| [number, number, number, number], o: { pad?: number; kMax?: number; kMin?: number; ax?: number; ay?: number } = {}): Cam` | the camera that frames world points `pts` inside screen rect `r` (fractions of the frame if <= 1.5) with padding; kMax caps the zoom. |
| `rayPoint` | function | `rayPoint(x: number, y: number): V3` | a world point (w = 0 plane) whose projection is screen-iso point (x, y) |
| `screenBox` | function | `screenBox(c: Cam, pts: V3[]): Rect` | screen bounding box of world points under a camera |
| `shotFit` | function | `shotFit(pts: V3[], h: [number, number, number, number], v: [number, number, number, number], o: { pad?: number; kMax?: number; kMin?: number; ax?: number; ay?: number } = {}): Cam` | a shot that frames world points in a screen rectangle per aspect: h for 16:9, v for 9:16 (fractions of the frame) |
| `camMove` | const | `camMove: (c: Cam, fx: number, fy: number, zoom = 1): Cam` | the same camera with its focus placed at another screen point (fractions), and optionally zoomed |

## svg

Raw SVG helpers and the house emitter.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `SW` | const | `SW` | the stroke multiplier (1.3): em() multiplies every isogen stroke width by it, so multiply your own raw-SVG widths by it too (2.2 * SW) to match |
| `DASH` | const | `DASH` | 6.5 5.2: ghosts, fields, envelopes, rays |
| `f1` | const | `f1: (n: number)` | a number rounded to one decimal, as a string, for SVG attributes |
| `pt` | const | `pt: (p: number[])` |  |
| `pth` | const | `pth: (pts: number[][], close = false)` | an SVG path 'd' through screen points (close to end with Z) |
| `opAttr` | const | `opAttr: (op?: number)` | an SVG opacity attribute with its leading space (op clamped to 0..1), or '' when op is undefined or at least .999 |
| `em` | function | `em(shapes: Shape[], c: Cam, role: Role \| string = 'structure', state: State \| string = 'normal', o: { op?: number; tok?: Tokens } = {}): string` | emit isogen shapes (built from world numbers or projected points) for a role in a state at a camera, as an SVG string, painted in array order. |
| `path` | function | `path(pts: number[][], stroke: string, w: number, o: PathOpt = {})` | a screen polyline |
| `circle` | function | `circle(c: number[], r: number, fill: string, o: { stroke?: string; w?: number; op?: number; dash?: string } = {})` | a screen circle (an SVG string): centre c and radius r in px, fill a colour; o.stroke, o.w, o.op, o.dash |
| `plen` | const | `plen: (pts: number[][])` |  |
| `subPath` | function | `subPath(pts: number[][], a: number, b: number): number[][]` | the sub-polyline from fraction a to b of its length |
| `pointAt` | function | `pointAt(pts: number[][], f: number): [number, number, number]` | point and heading at fraction f of a screen polyline: [x, y, angle] |
| `headAt` | function | `headAt(p: number[], ang: number, size: number, fill: string, op = 1)` | a filled arrow head at p pointing along ang |
| `arrowHead` | function | `arrowHead(p1: number[], p0: number[], c: string, len = 13, op = 1)` | a filled arrow head at p1 coming from p0 |
| `arcPts` | const | `arcPts: (cx: number, cy: number, r: number, a0: number, a1: number, n = 64)` |  |
| `unit2` | const | `unit2: (v: number[])` |  |
| `uid` | const | `uid: (p: string)` | unique ids for clip paths within a frame |
| `resetIds` | const | `resetIds: ()` |  |
| `TextBox` | type | `type TextBox = { id: string; kind: string; text: string; x: number; y: number; w: number; h: number; size: number; fg: string; bg: string; op: number };` |  |
| `Region` | type | `type Region = { kind: string; x: number; y: number; w: number; h: number; action?: boolean };` | a screen region: `action` marks the region of a beat's ACTION (the subject itself moving: a car driving, hopping, rolling), as opposed to a running phenomenon (a spinning fan, a beam): QA wants no new label while an action runs |
| `Mark` | type | `type Mark = { id: string; kind: string; fg: string; bg: string; op: number };` | a phenomenon mark that carries meaning (a live beam, a footprint ring, current): its colour, the colour it is drawn on and its opacity; QA wants 3:1 between the two after the opacity (WCAG 1.4.11, non-text contrast) |
| `Leader` | type | `type Leader = { id: string; x0: number; y0: number; x1: number; y1: number; part?: 1 };` | a leader line (a caption's or a label's hairline), owned by the text it leads to: QA wants it across no other text |
| `REG` | const | `REG` |  |
| `regText` | function | `regText(b: Omit<TextBox, 'bg'> & { bg?: string })` |  |
| `regSub` | function | `regSub(b: Omit<TextBox, 'size' \| 'fg' \| 'bg' \| 'op'>)` | a part of a registered text (a narrated caption's sentence): not a text of its own for the layout checks, but its box, so QA can find the moment it appears in the final MP4 |
| `regMark` | function | `regMark(m: Mark)` | register a meaning-carrying mark for the non-text contrast check (only marks drawn at op >= .5 count, and none while a card, the title or the end card veils the world: those fades are transitions, not what the viewer reads) |
| `regMoving` | function | `regMoving(kind: string, x0: number, y0: number, x1: number, y1: number, action = false)` | declare a screen region where something moves this frame (rotor disc, live beam): captions must stay off it |
| `regLeader` | function | `regLeader(id: string, a: number[], b: number[], op = 1, part = false)` | register a leader line from a to b, owned by the text `id` it leads to (only while it is visible: op >= .5); `part`: a leader withdrawing from a subject that has left (it no longer starts on what it names) |
| `regKeep` | function | `regKeep(kind: string, x0: number, y0: number, x1: number, y1: number, op = 1)` | register a screen box that no text may cover (a force arrow's head, the tip of a meaning-carrying mark) |
| `resetReg` | function | `resetReg()` |  |
| `quiet` | function | `quiet(fn: () => T): T` | draw something without registering its text (e.g. |
| `under` | function | `under(a: number, fn: () => T): T` | draw something under a card of opacity a: its texts count as visible only while 1 - a >= .5 |

## text

Type.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `FONT` | const | `FONT` |  |
| `INDIC` | const | `INDIC: Record<'deva' \| 'beng' \| 'telu', { family: string; face: string; re: RegExp; lang: string; sample: string }>` | The Indic faces (Noto Sans Devanagari, Bengali, Telugu; SIL OFL 1.1, fonts/): each family is its script subset plus its own Latin subset (unicode-range), so an English term inside Indic text (cold-gas, kN) is drawn in the same design. |
| `Script` | type | `type Script = keyof typeof INDIC;` |  |
| `scriptOf` | function | `scriptOf(s: string): Script \| null` |  |
| `sansFor` | const | `sansFor: (s: string)` | the prose family for a text: Inter for Latin, the script's Noto face for Indic |
| `capSize` | const | `capSize: (s: string)` | the caption body size in caption units: Latin 13 (40 px on the 9:16 frame); Indic 14.5 (45 px there, 38 px on the 16:9 frame), because its vowel signs, nukta and halant conjuncts are the smallest marks on screen and read on a phone about 390 pt wide |
| `linePitch` | const | `linePitch: (s: string)` | caption line pitch in caption units: Latin 19 (1.46 em of 13); Indic glyphs stand tall (top vowel signs and below-base marks), so 1.65 em of 14.5 = 24 |
| `LINE_BEFORE` | const | `LINE_BEFORE: Record<string, Set<string>>` | Indic line breaks (Hindi first). |
| `CLAUSE_START` | const | `CLAUSE_START: Record<string, Set<string>>` | the conjunctions that open a clause: a narrated sentence's two lines may break before one (caption.ts capLayout) |
| `lineUnits` | function | `lineUnits(text: string): string[]` |  |
| `measure` | function | `measure(text: string, size: number, weight: number \| string, family: string, style = 'normal')` |  |
| `resetMeasure` | const | `resetMeasure: ()` |  |
| `esc` | const | `esc: (s: string)` |  |
| `monoAdvance` | const | `monoAdvance: (size: number, ls = 0, weight = 500)` |  |
| `monoWidth` | const | `monoWidth: (text: string, size: number, ls = 0, weight = 500)` |  |
| `monoText` | function | `monoText(x: number, y: number, text: string, size: number, fill: string, o: { ls?: number; anchor?: 'start' \| 'middle' \| 'end'; weight?: number; op?: number; regOp?: number; noReg?: boolean; kind?: string; id?: string; …` | mono text at (x, baseline y). |
| `wrapText` | function | `wrapText(text: string, max: number, size: number, weight: number \| string, family: string, style = 'normal')` | greedy wrap to max width |
| `payoff` | function | `payoff(title: string): { t: string; it: boolean }[]` | a headline with one *payoff* word in italic: "How a wind turbine makes *electricity*" -> segments |
| `plainTitle` | const | `plainTitle: (title: string)` |  |
| `headFamily` | const | `headFamily: (title: string)` | the headline face: Instrument Serif (payoff in italic), or for an Indic headline its Noto face (payoff in colour) |
| `headStyle` | const | `headStyle: (title: string, it: boolean)` |  |
| `serifBreak` | function | `serifBreak(title: string, size: number, max: number)` |  |
| `serifLines` | function | `serifLines(title: string, x: number, y: number, size: number, lineH: number, max: number, fill: string, o: { anchor?: 'start' \| 'middle'; op?: number; regOp?: number; kind?: string; id?: string; bg?: string; lines?: { t…` | serif headline lines (wrapped to max, or the given line breaks), with the payoff word in italic; returns svg + box |

## pacing

Pacing is enforced by the kit, not left to taste (the publisher's rule: the pace must be understandable).

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `Pace` | type | `type Pace = { name: 'long' \| 'short'; /** reading: the floor, per word, and the characters-per-second ceiling (all counted from a text being fully shown) */ minHold: number; perWord: number; maxCps: number; /** QA: minimum seconds between two text appearances…` |  |
| `PACES` | const | `PACES: Record<'long' \| 'short', Pace>` |  |
| `WINDOWS` | const | `WINDOWS: Record<'long' \| 'short' \| 'x', [number, number]>` | THE length windows, stated once (tools/lib.mjs WINDOWS carries the same numbers for QA; selftest checks they match): long 4:40-5:20, short 2:00-2:50, the X trim at most 2:20 (X without Premium). |
| `LANG_WINDOWS` | const | `LANG_WINDOWS: Record<string, Record<'long' \| 'short' \| 'x', [number, number]>>` | the length windows PER LANGUAGE, stated once (tools/lib.mjs LANG_WINDOWS carries the same numbers; selftest checks they match). |
| `windowOf` | function | `windowOf(name: string, lang?: string): [number, number] \| null` | the window a cut must land in for THIS topic and language: the house window for the language (LANG_WINDOWS; English is WINDOWS), unless the publisher decided another one for this topic alone and it is recorded in its topic.json `windows` (tools/lib.mjs windowsFor validates the record and tools/build.mjs embeds the ranges as window.__WINDOWS; QA reads the same topic.json). |
| `VOICE_PACE` | const | `VOICE_PACE: Record<'long' \| 'short', { gap: number; pad: number }>` | narration timing per profile: the pause between two spoken sentences (onsets snap to the frame grid after it) and the tail pad after the voice ends before the caption may start to leave. |
| `PACE` | const | `PACE: Pace` | the current cut's profile (set by buildTimeline from the cut; captions, cards and labels read it) |
| `setPace` | function | `setPace(name: 'long' \| 'short')` |  |
| `wordsOf` | const | `wordsOf: (s: string)` |  |
| `graphemes` | const | `graphemes: (s: string): string[]` | grapheme clusters (Intl.Segmenter): a Devanagari, Bengali or Telugu letter with its vowel signs and virama is ONE unit, so typing and counting never cut a letter apart. |
| `charsOf` | const | `charsOf: (s: string)` | characters for reading time and load: grapheme clusters (identical to code points for Latin text) |
| `readTime` | function | `readTime(text: string, P: Pace = PACE)` | seconds of reading once a text is fully shown: max(minHold + perWord x words, chars / maxCps) |
| `typeRate` | function | `typeRate(text: string, P: Pace = PACE)` | the caption types in quickly (done within typeSecs), so the reader, not the caret, sets the pace |
| `typeDur` | const | `typeDur: (text: string, P: Pace = PACE)` |  |
| `payTypeK` | const | `payTypeK` | a hand-off payload types in left to right over the first 40 % of its trip |
| `needTime` | function | `needTime(kind: string, text: string, P: Pace = PACE, travel = 0)` | how long a text of this kind must stay on screen from its appearance: typing (captions) + reading |

## caption

The live caption: one per beat, the beat's voice (story-player geometry x TS).

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `CapSide` | type | `type CapSide = 'left' \| 'right' \| 'up' \| 'down';` |  |
| `CapPlace` | type | `type CapPlace = { /** screen point on the lit subject where the leader starts */ anchor: [number, number]; /** which side of the anchor the plate sits on (16:9 default 'right'); or a band in 9:16 */ side?: CapSide; band?: 'top' \| 'bottom'; /** px between anch…` |  |
| `capLayout` | function | `capLayout(text: string, sentences?: string[])` | the caption's lines. |
| `capPlace` | function | `capPlace(text: string, c: CapPlace, sentences?: string[])` | where the plate goes: box [x, y, w, h] in px, the anchor actually used, the port (plate units) and the side |
| `CapVoice` | type | `type CapVoice = { sentences: string[]; on: number[]; end: number };` | a narrated caption: its sentences and their voice onsets / the voice's end (absolute seconds) |
| `CapDraw` | type | `type CapDraw = { id: string; text: string; n: number; of: number; acc: string; place: CapPlace; time: number; voice?: CapVoice };` |  |
| `caption` | function | `caption(c: CapDraw, tl: number, leaving: number)` | draw the caption at tl seconds since it started building; leaving 0..1 undraws it in reverse. |

## labels

Words in the scene besides the caption: the payload plate (a quantity riding its physical path: it types in left to * right over the first 40 % of the trip and checks at 92 %; physical quantities never show scramble glyphs, only data * packets may, with scramble: true), chips (scale chips, SLOWED / TIME-LAPSE / NOT TO SCALE tags), * part labels (at most 4 on screen), quantity plates, notes, dimension lines, scale breaks, transcript step tags and the * packet glyph.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `clampBox` | function | `clampBox(x: number, y: number, w: number, h: number): [number, number]` | clamp a box [x, y, w, h] into the safe area |
| `payload` | function | `payload(label: string, at: number[], k: number, acc: string, t: number, o: { id?: string; alpha?: number; dx?: number; dy?: number; anchor?: 'above' \| 'below' \| 'left' \| 'right' \| 'center'; decoded?: boolean; scramble?:…` | payload plate at screen point `at`. |
| `chip` | function | `chip(x: number, y: number, text: string, acc: string, o: { id?: string; anchor?: 'start' \| 'middle' \| 'end'; op?: number; size?: number; ls?: number; color?: string; rimOp?: number; rimW?: number; h?: number; padX?: num…` | a mono chip: rx-2 plate with mono text. |
| `chipBox` | function | `chipBox(text: string, size = 17 * FR.U)` | the box a chip would take (for layout decisions) |
| `tag` | const | `tag: (x: number, y: number, text: string, acc: string, op: number, anchor: 'start' \| 'middle' \| 'end' = 'middle', id?: string)` | an accent tag: SLOWED x20, TIME-LAPSE x5, SCHEMATIC, NOT TO SCALE |
| `plateLabel` | const | `plateLabel: (x: number, y: number, text: string, acc: string, op: number, anchor: 'start' \| 'middle' \| 'end' = 'middle', id?: string)` | part label on a payload-style plate (mono 11 x TS uppercase) |
| `hair` | function | `hair(from: number[], to: number[], op: number, id?: string)` | a hairline from a part to a label point, with a port dot on the part; `id` is the text it leads to (QA checks the line crosses no other text) |
| `partLabel` | function | `partLabel(from: number[], to: number[], text: string, acc: string, op = 1, anchor?: 'start' \| 'middle' \| 'end', id?: string)` | a part label at the end of a straight hairline from its part (horizontal or vertical leaders read best). |
| `qty` | const | `qty: (x: number, y: number, text: string, acc: string, o: { op?: number; anchor?: 'start' \| 'middle' \| 'end'; id?: string } = {})` | a quantity plate (already decoded, no status mark, case kept) |
| `note` | const | `note: (x: number, y: number, text: string, op = 1, anchor: 'start' \| 'middle' \| 'end' = 'middle', fill?: string, id?: string)` | bare mono text in muted (dimension labels, distances beside a scale break), on a halo of the page colour so a line that runs behind it (a field line, a streamline, the dimension's own arc) never strikes through the words |
| `dimLine` | function | `dimLine(a: V3, b: V3, perp: V3, label: string, c: Cam, draw = 1, o: { lx?: number; ly?: number; anchor?: 'start' \| 'middle' \| 'end'; op?: number; id?: string; labelOp?: number } = {})` | dimension line along a world axis (>= 24 px off the object), ticks along the perpendicular world axis |
| `scaleBreak` | function | `scaleBreak(m: number[], dir: number[], half = 13, colr?: string)` | scale break across a screen path at m with direction dir: two parallel slanted strokes, 26 px, 10 px apart |
| `stepTag` | function | `stepTag(x: number, y: number, label: string, acc: string, op: number, id?: string)` | story-player transcript tag: a past subject keeps its step number with a check |
| `packet` | function | `packet(x: number, y: number, fill: string, r = 6, op = 1)` | the product's packet glyph (data riding a physical path) |
| `aim` | const | `aim: (a: number[], b: number[], op = 1, colr?: string)` | a dotted aim line (a direction, not a signal) |
| `label` | const | `label: (b: Clock, id: string, t: number, from: number[], to: number[], anchor?: 'start' \| 'middle' \| 'end', op = 1)` | a part label for item `id` on a hairline from the part (from) to the plate (to) |
| `tagItem` | const | `tagItem: (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' \| 'middle' \| 'end' = 'middle', op = 1)` | an accent tag chip for item `id` |
| `qtyItem` | const | `qtyItem: (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' \| 'middle' \| 'end' = 'middle', op = 1)` | a quantity plate for item `id` |
| `noteItem` | const | `noteItem: (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' \| 'middle' \| 'end' = 'middle', op = 1)` | a bare mono note for item `id` |
| `dimItem` | function | `dimItem(b: Clock, id: string, t: number, a: V3, bb: V3, perp: V3, c: Cam, o: { lx?: number; ly?: number; anchor?: 'start' \| 'middle' \| 'end' } = {})` | a dimension line whose label is item `id` (the line draws on over .5 s before the label's time) |

## phen

The phenomena vocabulary (grammar 7): every invisible thing has exactly one drawing, its motion is a pure function * of t, linear for constant phenomena, and its speed is honest (or tagged SLOWED xN / TIME-LAPSE xN).

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `mark` | const | `mark: (kind: string, fg: string, op: number, on?: string, id?: string, look = 1)` | register a live mark: fg drawn on `on` (default the page). |
| `REST` | const | `REST` |  |
| `stream` | function | `stream(c: Cam, pts: V3[], phase: number, o: { role?: string; op?: number; live?: boolean; n?: number; len?: number; fade?: number; spacing?: number; base?: boolean; on?: string } = {})` | air / fluid flow: a faint path along the flow with `n` comets riding it. |
| `arcArrow` | function | `arcArrow(c: Cam, centre: V3, e1: V3, e2: V3, r: number, a0: number, a1: number, colr: string, draw = 1, op = 1, on?: string)` | rotation sense: 90-120 deg of a world ring in the plane of rotation (e1, e2), with a filled head; draw 0..1 |
| `current` | function | `current(S: number[][], phase: number, o: { role?: string; op?: number; dash?: [number, number]; w?: number; color?: string; on?: string } = {})` | electric current: a dashed line on the conductor's axis, dashes travelling source -> load at constant speed. |
| `conductor` | function | `conductor(S: number[][], w: number, o: { role?: string; lit?: boolean; op?: number } = {})` | a conductor drawn as a tube in screen space (edge + fill), optionally live |
| `fieldLoop` | function | `fieldLoop(S: number[][], t: number, o: { role?: string; op?: number; period?: number; offset?: number; knock?: boolean } = {})` | a closed field loop (screen points) drawn dashed in the source's colour, with one chevron travelling along it |
| `waveArcs` | function | `waveArcs(c: Cam, src: V3, axis: V3, half: number, spacing: number, phase: number, d0: number, d1: number, colr: string, o: { op?: number; packet?: [number, number]; clipW?: (q: V3) => number; fadeIn?: number; fadeOut?: …` | directed beam: wavefront arcs in the screen-facing plane through the axis (a section through the beam). |
| `cone` | function | `cone(c: Cam, src: V3, axis: V3, half: number, d0: number, d1: number, role: string, op = 1, o: { fillOp?: number; edges?: boolean; w0?: number } = {})` | beam envelope: dashed edges (and an optional faint fill) from d0 to d1; w0 = width at the aperture |
| `rings` | function | `rings(c: Cam, centre: V3, t: number, o: { role?: string; op?: number; r0?: number; r1?: number; period?: number; n?: number; on?: string } = {})` | broadcast / omni signal: expanding flat rings on the ground plane around a point; t in seconds |
| `rays` | function | `rays(c: Cam, segs: V3[][], t: number, o: { op?: number; speed?: number; color?: string; w?: number; draw?: number; on?: string } = {})` | light rays: straight dashed rays (hot), travelling from `from` to `to` (world points), optionally bouncing |
| `heat` | function | `heat(c: Cam, base: V3[], t: number, o: { op?: number; rise?: number; amp?: number; color?: string } = {})` | heat: wavy lines rising off a hot surface (world points along the surface), staggered, 1.2 s each |
| `particles` | function | `particles(paths: number[][][], t: number, o: { role?: string; op?: number; r?: number; speed?: number; color?: string; seed?: number } = {})` | particles: dots along screen paths at seeded deterministic phases (molecules, droplets, charge). |
| `force` | function | `force(c: Cam, at: V3, e1: V3, e2: V3, len: number, colr: string, grow = 1, op = 1)` | a flat force arrow lying in the plane (e1 along the force, e2 across), growing from its point of action |
| `pulse` | const | `pulse: (p: number[], k: number, colr: string)` | a focus pulse (rays converging, a receiver lighting): ring r 4 -> 12 px, fading |
| `screenArc` | const | `screenArc: (cx: number, cy: number, r: number, a0: number, a1: number, colr: string, w: number, op = 1)` | arc drawn in screen space around a screen centre (time counters, sweeps) |
| `moving` | function | `moving(kind: string, c: Cam, pts: V3[], o: { action?: boolean } = {})` | declare the screen box of world points as moving this frame (captions must not cover it; qa.mjs checks) |
| `action` | const | `action: (kind: string, c: Cam, pts: V3[])` | declare the beat's ACTION this frame (the subject itself moving: a vehicle driving, hopping, rolling): a moving region for the caption check, and QA wants no new label, plate or note to appear while it runs, nor within 1 s before it starts (show the plates first, then let the action play: one new thing at a time) |
| `keepClear` | function | `keepClear(kind: string, pts: number[][], op = 1, pad = 2)` | keep a screen box clear of every text (a force arrow's head, the point a label must not hide): screen points, a pad |

## bubble

Scale jumps.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `tangents` | function | `tangents(c1: number[], ra: number, c2: number[], rb: number)` |  |
| `Bubble` | type | `type Bubble = { src: number[]; r1: number; c: number[]; r2: number; acc: string; chip?: string; chipA?: number; chipOp?: number; chipId?: string; inner: () => string; noTangents?: boolean; cone?: 'apart' };` | cone: 'apart' leaves the source circle and the tangents out of bubble(): the scene draws them with bubbleCone() in a layer UNDER its plates and labels, so a zoom line never strikes through a text (QA checks the lines either way) |
| `bubbleCone` | function | `bubbleCone(b: Bubble, tl: number, leaving = 0)` | the bubble's source circle and its two tangents (the zoom cone). |
| `bubble` | function | `bubble(b: Bubble, tl: number, leaving = 0)` | draw-on: source circle 0-.3 s, tangents .2-.5, rim traced from the tangent points .35-.85, content .6-.9; leaving 0..1 reverses |
| `Transit` | type | `type Transit = { /** progress 0..1 (0 = only the outer world, 1 = only the inner world) */ p: number; /** source point on the outer world's screen, and its circle radius */ src: number[]; r1: number; /** where the bubble starts (screen) and its starting radiu…` |  |
| `transit` | function | `transit(d: Transit, outer: () => string, inner: (c: Cam) => string)` | draws a dive frame: outer world, source circle + tangents, then the growing circle showing the inner world |

## cards

Header, progress line, title card, chapter card and end card, laid out per aspect inside the safe area.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `layoutHeader` | function | `layoutHeader(title: string)` | lay out the header for the current aspect and title; sets FR.header and FR.world |
| `header` | function | `header(title: string, chapter: { cur: string \| null; prev: string \| null; at: number }, progress: number, acc: string, op: number, t: number, o: { fade?: boolean } = {})` | header: the question (serif, payoff word italic), the chapter label (mono, muted) and the progress line. |
| `titleCard` | function | `titleCard(title: string, eyebrow: string, t: number, at: number, a: number, morph: number, o: { headline?: boolean; acc?: string } = {})` | title card: eyebrow and headline (one item, appearing at `at`), over the established scene; a = the scrim's opacity; morph 0..1 glides the headline into the header's question |
| `chapterCard` | function | `chapterCard(title: string, n: number, of: number, t: number, textAt: number, a: number)` | chapter card (long cut): covers the world region, leaves the header; one item (number + title) at textAt |
| `endCard` | function | `endCard(l: number, nameAt: number, soonAt: number)` | end card: mark, the brand name (at nameAt), the tagline pill (at soonAt). |

## timeline

The timeline: one world, two cuts.

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `ItemDef` | type | `type ItemDef = { /** a stable id; the same id in consecutive beats with until 'keep' is one continuous item */ id: string; /** what it says: drives its reading time and is what the helpers draw */ text: string; /** 'reveal': before the caption (scheduled from…` |  |
| `HandDef` | type | `type HandDef = { text: string; travel?: number };` |  |
| `DiveDef` | type | `type DiveDef = { /** the world point magnified (in the outer world), the source circle radius (px) and the magnification */ src: V3; r1: number; m?: number; /** where the bubble starts, as fractions of the frame (default: free sky) */ c0?: [number, number]; /…` |  |
| `Enter` | type | `type Enter = 'glide' \| { dive: DiveDef } \| { surface: DiveDef };` |  |
| `CapPlaceLike` | type | `type CapPlaceLike = { anchor: [number, number]; side?: 'left' \| 'right' \| 'up' \| 'down'; band?: 'top' \| 'bottom'; gap?: number; x?: number; y?: number; shift?: number; lead?: number };` |  |
| `capH` | const | `capH: (anchor: [number, number], side: 'left' \| 'right' \| 'up' \| 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): CapPlaceLike` | a caption beside its anchor (16:9): side 'right' puts the plate to the anchor's right; x / y pin the plate's corner |
| `capV` | const | `capV: (anchor: [number, number], band: 'top' \| 'bottom', shift = 0): CapPlaceLike` | a caption as a band at the top or bottom of the frame (9:16), its leader dropping to the anchor |
| `Pay` | type | `type Pay = { pts: number[][]; dx?: number; dy?: number; anchor?: 'above' \| 'below' \| 'left' \| 'right' \| 'center' };` |  |
| `View` | type | `type View = { /** which level of the world draw() paints */ level: string; cam: Cam; /** the world state draw() needs (lit parts, phenomenon strengths, cuts) */ ws?: any; /** overlay svg (labels, chips, arcs, dimension lines); hidden while a dive or surface r…` |  |
| `CuePush` | type | `type CuePush = (cue: string, at: number, n?: number, gain?: number, pan?: number) => void;` |  |
| `BeatDef` | type | `type BeatDef = { /** the beat's accent role: caption rim, leader, plates, progress, the live phenomenon */ acc: Role; /** the caption: what happens and why (the long cut's words; <= 22 words) */ text: string; /** a tighter caption for the short cut (default: …` |  |
| `BeatRef` | type | `type BeatRef = string \| { id: string; text?: string; say?: string; extra?: number; hand?: HandDef \| false; items?: string[] \| false; push?: number; reveal?: number; move?: number };` |  |
| `ChapterSpec` | type | `type ChapterSpec = { title: string; beats: BeatRef[] };` |  |
| `CutSpec` | type | `type CutSpec = { name: string; aspect: Aspect; chapters: ChapterSpec[]; /** full chapter cards between chapters (default: long cut yes, short cut no) */ chapterCards?: boolean; /** the captionless final hold: a beat id of the world (default 'hold') and its se…` |  |
| `TextEvent` | type | `type TextEvent = { id: string; kind: string; text: string; at: number; until: number; beat?: string };` |  |
| `VoiceSentence` | type | `type VoiceSentence = { text: string; dur: number; hash?: string };` | one spoken sentence: its words on screen (the target language) and the measured length of its stored clip |
| `VoiceBeat` | type | `type VoiceBeat = { text: string; sentences: VoiceSentence[] };` |  |
| `VoiceSpec` | type | `type VoiceSpec = { lang: string; title?: string; headline?: string; beats: Record<string, VoiceBeat>; gap?: number; pad?: number; captionsOnly?: boolean };` | a cut's narration in one language, built by tools/voice.mjs from the stored clips (never from a live call): per beat, the caption in the target language and its sentences with their durations. |
| `Clock` | class | `Clock` | one beat's resolved times plus the helpers a scene draws with |
| `Chapter` | type | `type Chapter = { title: string; at: number; end: number; card?: { a: number; textAt: number; out: number; b: number; text: string; n: number } };` |  |
| `Timeline` | type | `type Timeline = { cut: CutSpec; aspect: Aspect; beats: Clock[]; story: Clock[]; hold: Clock; chapters: Chapter[]; title: { at: number; read: number; morphA: number; morphB: number; text: string; eyebrow: string; headline?: string }; labelEvents: { at: number;…` |  |
| `WorldLike` | type | `type WorldLike = { slug: string; title: string; number?: string; beats: Record<string, BeatDef> };` |  |
| `buildTimeline` | function | `buildTimeline(world: WorldLike, cut: CutSpec, extraEach = 0, voice: VoiceSpec \| null = null): Timeline` | build a cut's timeline. |
| `camDistance` | function | `camDistance(a: Cam, b: Cam)` | a rough screen distance between two cameras (px at the frame edge), to skip moves that would not move |
| `remap` | function | `remap(a: Cam, b: Cam, p: number[]): [number, number]` | where screen point p (under camera a) lands under camera b |
| `camSpeed` | function | `camSpeed(f: (t: number) => Cam, t: number, dt = 1 / 30)` | camera speed at the frame edge, px/s, between t and t + dt |
| `clampT` | const | `clampT` |  |

## runtime

The runtime: a topic mounts ONE world and its cuts, and the kit does the page contract (like the reels engine).

| Name | Kind | Signature | What it does |
|---|---|---|---|
| `World` | type | `type World = { slug: string; /** headline with one *payoff* word: "How a wind turbine makes *electricity*" */ title: string; /** episode number for the long cut's title eyebrow ("HOW IT WORKS · 01") */ number?: string; /** the beat library both cuts draw from…` |  |
| `Cuts` | type | `type Cuts = { long: CutSpec; short: CutSpec };` |  |
| `narratedLang` | const | `narratedLang: ()` | the language of the cut being laid out: its narration's (hi, bn, te), or undefined with voice off. |
| `mount` | function | `mount(world: World, cuts: Cuts)` | mount a topic: its world and its two cuts |
