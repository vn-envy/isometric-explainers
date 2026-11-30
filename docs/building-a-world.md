# Building a world

A topic is one **world** (`topics/<slug>/world.ts`) and two **cuts** (`long.ts`, `short.ts`) that pick its beats. The
kit times everything from the words, renders the same world in both aspects and every palette, and QA checks the
result. This page is how to use it well; `docs/api.md` lists every kit function with its signature (start with its
"Start here" section), and `kit/README.md` has the longer design notes.

```
explainer new <slug> "How a heat pump moves *heat*"   # the *word* in the title is set in italics on the title card
```

`new` writes a skeleton that already renders: `world.ts` (a placeholder box with a turning wheel on a stage tile, two
beats, a recap beat and the captionless `hold`), `long.ts`, `short.ts`, `topic.json` and `script.md`. Replace the
placeholder with your machine. The skeleton's cuts are far too short on purpose (about 1:15 and 0:40): `explainer
timeline <slug>` shows how much story is missing.

Topics import the kit as `import * as K from 'isometric-explainers/kit'` (the build resolves it to `kit/src`; the
examples inside this package use the relative path `../../kit/src`, which also works).

**Where topics live.** By default `topics/` and `out/` sit in the skill folder. To keep your work elsewhere (your own
repository, a shared drive), set `EXPLAINER_HOME=/path/to/workspace`: topics go in `$EXPLAINER_HOME/topics/`, runs in
`$EXPLAINER_HOME/out/`, and an optional `$EXPLAINER_HOME/brand.json` is used if `EXPLAINER_BRAND` is not set. The
commands still run from the skill folder.

## Length and pace: plan the beats first

The words set the length. QA's `duration` check holds the long cut to 4:40-5:20 and the short cut to 2:00-2:50.

- **Long cut:** about **10-12 story beats** in 4-6 chapters, then a `Recap` chapter of 3-4 beats, to reach 4:40. The
  chapter cards (about 5 s each), the title and the final hold come on top.
- **Short cut:** about **8-10 beats** to reach 2:00. It has no chapter cards (the kit's default for the short), and no
  example gives it a recap.
- **Fewer beats fail.** Under its floor the kit adds reading room to every captioned beat, at most 2 s a beat, and says
  so (`! added 0.40 s of reading room to each of 14 beats to reach 280 s` in `explainer timeline`). When 2 s a beat is
  not enough, the cut stays short and `duration` fails: add a beat.
- **Too long:** drop a beat or tighten its words. The kit never speeds a cut up.

All eight examples sit in this range: 10-12 story beats and a 3-4 beat recap in the long cut, 8-9 beats in the short.

**Another length for one topic.** If the person you make the video for decides that this topic needs a different
window, record the decision in `topic.json` `windows`. Every other topic keeps the house windows.

```json
"windows": {
  "long": { "range": [300, 360], "decidedBy": "publisher", "date": "2026-11-30",
            "reason": "Two linked mechanisms; the publisher chose one longer cut over two videos." }
}
```

`tools/lib.mjs` `windowsFor` reads it: only `long` and `short` (the X trim's 2:20 is X's limit); `range` is `[min, max]`
in seconds, within 120-720 s for the long cut and 60-180 s for the short; `decidedBy` names who decided; `date` is
`YYYY-MM-DD`; `reason` is a sentence of at least 10 characters. A cut's record that breaks a rule is ignored (that
cut keeps the house window) and the paperwork check lists the problem. A valid one is what the page, `timeline`, QA
and the selftest use, for every language of the topic. It is a decision about the topic, not a way to pass a cut that
came out long.

## The explainer grammar

- **One world, opened in place.** The whole video is one scene: a machine on a tile, a planet and its orbit, a town under
  a sky. Beats move the camera, open a cutaway, dive into a bubble, or run time: they never cut to another scene.
- **One beat, one idea.** Each beat has one caption (at most 22 plain words), one lit subject and one live phenomenon
  (air flowing, a current, heat, a force). Labels name parts *as they act*.
- **Read, then watch.** Text arrives only when the camera is still; labels come one at a time after the caption has
  typed; a beat's action (a part moving) starts after its label. The kit enforces this; QA checks it.
- **A fixed vocabulary for invisible things.** Streams of dots for flows, dashed arrows for light, wavy arrows for heat,
  straight arrows for forces and velocities, rings for broadcast, a glow for the lit part. Reuse it so viewers learn it.
- **Honest drawing.** Real proportions where you can; where you cannot (a planet next to a spacecraft), keep a
  `SCHEMATIC · NOT TO SCALE` tag on screen. Gauges show trends, not invented numbers.

## The files

| File | What it holds |
|---|---|
| `world.ts` | Geometry (in metres, or schematic units), `draw(view, t)`, the beat library (`beats: { id: { text, short?, shot, items, view } }`, including `hold`, the captionless final hold), `setup(T)` for anything keyed to the cut's beats |
| `long.ts` | `chapters: [{ title, beats: [...] }]`: 4-6 chapters of story, then a `Recap` chapter of 3-4 beats |
| `short.ts` | The short's chapters (the hook and the most important beats, 8-10 in all), `shortText: true` (use each beat's `short` caption), `xDrop: []` (beats to drop for X's 2:20 limit if the short runs longer) |
| `topic.json` | `slug`, `topic`, `kind` (`"daily"` for a day of a series; the scaffold writes `"topic"`), `sources` (at least 3, `{ "title": "Publisher, title", "url": "https://..." }`), `post` (`youtubeTitle`, `hook`, `lines`, `hashtags`, `tags`; optional `shortsTitle`, `hashtagsX`, `sourcesLine` and others, see `docs/publishing.md`), `trend` (`what`, `where`, `seen`: required only when `kind` is `"daily"`), optional `palette` and `windows` |
| `script.md` | The script table with a source for every claim (see `docs/research-and-script.md`) |

## Coordinates, faces and draw order

The kit draws with isogen's projection (`vendor/isogen.js`), which maps a world point to the isometric plane:

```
P(u, v, w) = [ (u - v) * cos 30°,  (u + v) / 2 - w ]        (x to the right, y down, as in SVG)
```

- **Directions.** One step along +u goes right and down on screen (x +0.87, y +0.5); +v goes left and down (x -0.87,
  y +0.5); +w goes straight up (y -1). The eye looks along -(1, 1, 1), so a larger `u + v + w` is nearer the viewer.
- **Units.** World units are yours to choose: metres in most examples, `1 u = 1 m` in the scaffold. One unit along
  any axis projects to length 1, and a camera's `k` is screen pixels per world unit: `K.cam(8, [0, 0, 0], 700, 720)`
  draws world point (0, 0, 0) at pixel (700, 720), 8 px per unit.
- **Visible faces and their tones.** Only faces turned toward +u, +v or +w can be seen. `K.box(u0, v0, w0, du, dv, dw)`
  (low corner, positive sizes) emits exactly three faces: the top (+w) in `face`, the +v side (lower left on screen) in
  `mid`, the +u side (lower right) in `shade`. Override them with `{ top, left, right }`: `left` is the +v face, `right`
  the +u face. The other solids (`cylAxis`, `extrude`, `boxQ`, `loft`) tone each face by the same rule (`K.tone`):
  facing mostly +w is `face`, mostly +v is `mid`, mostly +u is `shade`. The palette gives each token its colour (in a
  dark palette `face` is the darkest of the three), so choose tokens, not lightness.
- **World numbers or projected points.** `box`, `cyl`, `prism`, `onU` / `onV` / `onW`, `stage`, `cylAxis`, `extrude`,
  `lathe`, `boxQ`, `frustum`, `plate3`, `tube` and `loft` take world numbers. The raw isogen shapes `poly`, `line`,
  `dot`, `circ` and `ring` take points **already projected**: `K.proj(q)` is `P` for a `[u, v, w]` point, so write
  `K.poly(pts.map(K.proj), 'mid')`. Given world points, `poly` reads u and v as plane coordinates and the shape lands in
  the wrong place.
- **Screen points.** Labels, leaders and caption anchors need pixels: `K.scr(c, q)` is the screen point of world point
  `q` at camera `c`. Do not use `proj` for those.
- **Draw order.** `K.em(shapes, c, role)` paints its shapes in array order and returns an SVG string; a string added
  later paints over the earlier ones. Nothing sorts between calls or within a call (only `prism`, `extrude` and `loft`
  order their own faces). So draw far to near: the ground and anything lying flat on it first, then the solid parts by
  depth, `K.depth(q)` = `u + v + w`, smallest first. Sorting parts by the depth of their centres works for separate
  parts; a long part that reaches past another may need to be split. Check the result in stills.

A small `draw()` that follows these rules (it renders as written):

```ts
function draw(v: View, t: number) {
  const c = v.cam;
  K.setLOD(c.k);                                              // curve detail for this zoom
  // the ground first, and anything lying flat on it
  let s = K.em(K.stage(-20, -20, 20, 20, 4), c, 'ground');
  s += K.em([K.poly(K.ringPts([0, 0, .02], [0, 0, 1], 6).map(K.proj), 'shade', null)], c, 'ground');
  // then the solid parts, far to near: a smaller u + v + w is farther away
  const crates: V3[] = [[4, 4, 0], [-4, -4, 0], [4, -4, 0]];
  for (const q of crates.slice().sort((a, b) => K.depth(a) - K.depth(b)))
    s += K.em(K.box(q[0] - 2, q[1] - 2, q[2], 4, 4, 4), c, 'structure');
  return s;
}
```

The crate at (-4, -4, 0) is drawn first (top of the picture) and the one at (4, 4, 0) last (nearest, at the bottom).
A label on the near crate's top corner anchors at `K.scr(c, [6, 6, 4])`.

## A beat

```ts
falls: {
  acc: 'air',
  text: 'Engines off, it falls tail first. Lower down the air is thicker, so at the same speed it meets more drag.',
  short: 'Engines off, it falls tail first, and thicker air pushes back harder.',
  shot: C.wide,
  items: [NTS, { id: 'dg', text: 'DRAG', at: 1.2 }, { id: 'wt', text: 'WEIGHT', at: 2.6 }],
  view: (b, t) => {                             // what to draw at time t of this beat (b is its Clock)
    const c = b.cam(t), f = frameAt(t);         // frameAt: this world's own pose function
    return { level: 'L1', cam: c, ws: { drag: 1, weight: 1 },
      over: K.label(b, 'dg', t, K.scr(c, dragArrowMid(f)), K.A([900, 260], [880, 1220]), 'end') + ...,
      cap: K.A(K.capH(K.scr(c, [13, 6, 0]), 'right', { x: 1180 }), K.capV(K.scr(c, [3, 20, 0]), 'top')) };
  },
},
```

**The beat's fields** (`BeatDef` in `kit/src/timeline.ts`):

- `acc`: the accent role (`structure`, `ground`, `water`, `air`, `power`, `signal`): the caption rim, leaders, plates and
  progress line take its accent colour.
- `text`: the caption, at most 22 plain words. Its length sets how long the beat holds.
- `short`: a tighter caption for the short cut (used when the cut has `shortText: true`); default `text`.
- `shot`: a function that returns the beat's camera (`K.cam(k, focus, sx, sy)`). The kit calls it after the aspect is
  set, so frame each aspect with `K.A(cam16x9, cam9x16)`.
- `enter`: how the camera arrives: `'glide'` (default), `{ dive: { src, r1, m, c0 } }` into a magnifier bubble, or
  `{ surface: { ... } }` back out of one.
- `holdCam`: `true` stays on the previous beat's last camera (no move); for a closing line or the final hold.
- `reveal`: seconds of reveal after the camera settles (a bubble opening, a cutaway), before the caption.
- `items`: the beat's labels, tags and notes, in order. The kit schedules them; see the item fields below.
- `hand`: `{ text, travel? }`: a quantity handed to the next beat. After the caption leaves, the kit types it on a
  plate that rides the path in `view.pay`.
- `extra`: extra seconds of reading hold, long cut only. A beat reference in a cut file can set it per cut:
  `{ id: 'falls', extra: 1 }`.
- `push`: the slow push-in during the hold, as a fraction of the zoom (default 0.03 in the long cut, 0.02 in the short;
  `0` for none).
- `move`: camera move seconds (default: the cut's); `0` cuts straight to the shot.
- `view(b, t)`: what to draw at time `t` (it may lie outside the beat). `b` is the beat's Clock. It returns:
  - `level`: a name for what `draw()` paints (`'L1'`, `'L2'`); your `draw()` reads `view.level`.
  - `cam`: the camera to draw with, normally `b.cam(t)` (the glide in, then the shot with its push).
  - `ws`: the world state your `draw()` reads: what is lit, phenomenon strengths, poses. Any object.
  - `over`: SVG drawn over the world: labels, tags, arrows, dimension lines. Left out while a dive or surface runs.
  - `overTop`: a second overlay drawn after `over` (a magnifier bubble); also left out during a dive or surface.
  - `pay`: `{ pts, dx?, dy?, anchor? }`: the screen path the `hand` quantity rides (drawn only when the beat has a
    `hand`).
  - `cap`: where the caption goes: `K.capH(anchor, side, { gap | x | y })` beside a still anchor in 16:9, or
    `K.capV(anchor, 'top' | 'bottom')` as a band in 9:16; pick with `K.A`.

**A beat in a cut** (`BeatRef`). In `long.ts` and `short.ts` a beat is its id (`'cube'`) or an object that changes
the beat for that cut only: `{ id, text?, extra?, hand?, items?, push?, reveal?, move? }`.

- `text`: replaces the caption in this cut (in place of `text`, and of `short` in a `shortText` cut).
- `hand: false`: no hand-off after this beat in this cut (the wind-turbine long cut drops three, as in
  `{ id: 'site', hand: false }`). A `{ text, travel? }` replaces the hand-off instead.
- `items: ['dg']`: only the listed items in this cut; `items: false`: none of them.
- `extra`, `push`, `reveal`, `move`: replace the beat's own values. A reference's `extra` counts in either cut.

**Item fields** (`ItemDef`):

- `id`: a stable name. The drawing helpers below find the item's words and times by it.
- `text`: what it says. Its characters count toward the beat's reading time, so keep two or three items a beat.
- `at`: the earliest time, in seconds after the caption's words appear. The kit may place it later: never before the
  caption has typed plus 1 s, and one item at a time (1.5 s apart in the long cut, 1.2 s in the short).
- `phase: 'reveal'`: the item comes before the caption, as the phenomenon draws (a `SCHEMATIC · NOT TO SCALE` tag);
  its `at` then counts from the camera settling (default 0.6 s).
- `until`: `'read'` (default) fades with the caption, `'beat'` stays to the end of the beat, `'keep'` carries on into
  the next beat that lists the same id.

**Drawing items** (`kit/src/labels.ts`). Each helper draws item `id` with its own words at its scheduled time and
fades it in and out (`b.op(id, t)`), so call it on every frame of the beat:

- `K.label(b, id, t, from, to, anchor?)`: an upper-case part label: a hairline from the part's screen point `from` to
  the plate at `to`.
- `K.tagItem(b, id, t, x, y, anchor?)`: an accent tag chip at screen point (x, y).
- `K.qtyItem(b, id, t, x, y, anchor?)`: a quantity plate that keeps its case (units such as kg or m/s).
- `K.noteItem(b, id, t, x, y, anchor?)`: a bare mono note on a halo of the page colour.
- `K.dimItem(b, id, t, a, bb, perp, c, { lx, ly, anchor })`: a dimension line between world points `a` and `bb`, ticks
  along world direction `perp`, labelled with the item; the line draws on just before the label appears.

**The Clock** `b` holds the times the kit computed. `b.a`, `b.textAt`, `b.settleEnd`, `b.readEnd`, `b.b` are the
beat's start, caption time, camera settle, end of reading and end; `b.at(id)` is an item's time. Key motion to them:
the cause starts after `settleEnd`, a part moves after its label. `b.live(t)` ramps 0 to 1 once the camera settles;
`b.capUp(t)` is true while the caption is up.

- `K.A(h, v)` picks the 16:9 value or the 9:16 value. Frame every beat twice. It evaluates both arguments, so give it
  values or placements, never two drawing calls (use `K.FR.vertical ? drawA() : drawB()` for those).
- **Poses.** Keep a `pose(t)` function (what is where, at what angle) and derive everything from it: the drawing, the
  label anchors and the motion. Make each beat's last pose equal the next beat's first pose, and fade only on real
  jumps; then nothing snaps.

## Layout rules (QA enforces them)

- **16:9:** the caption sits beside the subject (the 34 px caption plate is about 710 px wide: leave it room, usually on
  the right with `K.capH(..., 'right', { x: 1180 })`).
- **9:16:** the caption is a band above (or below) the picture (`K.capV(anchor, 'top')`); the subject sits in the middle of
  the phone, left of x 900; nothing important in the platform UI zones (top 12 %, bottom 22 %, right 12 %).
- **Caption anchors are still points** (a corner of the stage, a point in the sky), never a moving part, and in 9:16 they
  sit below the caption band so the leader has room (at least 30 px).
- **Every leader starts on its subject and reaches its own plate.** Plates never sit on the subject, on another text,
  on an arrowhead (register heads with `K.keepClear`) or over a moving part.
- **No hex colours.** Use roles and tokens: `K.col(role, token)`, `K.live(role)`, `K.accent(role)`, `K.page()`. For your
  own drawings of invisible things, call `K.mark(kind, colour, opacity, onColour)` so QA can check 3:1 contrast, and pick
  colours with `K.markOn(role, onColour, ratio)`.

## Roles and palettes

A role names what a thing is; the palette decides its colour. Each palette in `palettes.json` maps every role to a
colour ramp (`explainer palettes --list` prints the mapping):

| Palette | `structure` | `ground` | `water` | `air` | `power` | `signal` | Lit parts, live phenomena, rims |
|---|---|---|---|---|---|---|---|
| `colour-light` | blue | teal | blue | blue | amber | violet | each role's own ramp |
| `colour-dark` | blue | teal | blue | blue | amber | violet | each role's own ramp |
| `mono-light` | mono | mono | mono | mono | mono | mono | mono |
| `mono-dark` | mono | mono | mono | mono | mono | mono | mono |
| `blue-light` | mono | mono | mono | mono | mono | mono | blue |
| `blue-dark` | mono | mono | mono | mono | mono | mono | blue |
| `violet-light` | mono | mono | mono | mono | mono | mono | violet |
| `violet-dark` | mono | mono | mono | mono | mono | mono | violet |

- **In the colour palettes, `structure`, `water` and `air` share the blue ramp**, so water, air and the machine can
  look alike. Tell them apart by form: water gets a waterline along its surface and hatching on its section (see
  `hatchSlab` in `examples/smog-lid/world.ts` for a hatched layer), moving air gets streams of dots, and each gets its
  own tone token (`face`, `mid`, `shade`).
- **In the mono palettes every role is grey.** In the blue-led and violet-led palettes the bodies are grey and the one
  accent ramp takes the lit parts, the live phenomena (`K.live`), caption and plate rims (`K.accent`), `hot` and `go`.
  Every distinction must survive in form: dashed or solid, size, rings, hatching.
- Check with `explainer qa --static <slug> --palette all` and with stills in `mono-dark`.

## The loop

1. `explainer timeline <slug>`: are both cuts inside their windows (long 4:40-5:20, short 2:00-2:50)? A line starting
   `!` says the kit added reading room, or that a cut is outside its window and what to do: `add a beat or chapter`
   when it is too short, `drop a beat or tighten captions` when it is too long.
2. `explainer stills <slug> --cut long --palette colour-light --beats` and the same for `--cut short --palette mono-dark`:
   open the PNGs (in `out/stills/<slug>/`). Is the subject clear? Is every label on the right thing? Does the mono
   palette keep every distinction? While you place labels and captions, add `--grid`: the stills get a 100 px grid
   labelled with pixel coordinates every 200 px, the safe area as a rectangle and, in 9:16, the platform UI zones
   (top 12 %, bottom 22 %, right 12 %) shaded, so you can read positions off the picture. Each run deletes the older
   stills of the same cut and palette in that folder; `--keep` keeps them.
3. `explainer qa --static <slug>`: fix every failure (`docs/troubleshooting.md`). It checks sampled frames of both cuts
   in `colour-light` (and the X trim when the short has `xDrop` beats), plus a `paperwork` line (sources, the trend for
   a series topic, post copy, kit-only imports, placeholders left in).
4. `explainer qa --static <slug> --palette all`: the same QA in each of the eight palettes, one summary line per
   palette. This is where mono and dark problems show. A comma list runs only those palettes
   (`--palette mono-dark,colour-dark`), and `--cut long`, `--cut short` or `--cut x` (the X trim) checks one cut.
5. Before `make`: `explainer qa --static <slug> --every-frame --palette <a>,<b>`, with the two palettes you will give
   `make`. It runs the frame checks on every frame at the render frame rate, without screenshots or encoding, and
   reports an approximate frozen-stretches check (the picture unchanged for 6 s or more). It catches problems that last
   a fraction of a second, which the sampled QA can miss. Without `--palette` it checks `colour-light` only, while
   `make` checks each cut in its own palette, so a contrast problem in those palettes would first show in `make`. To
   check one cut at a time: `--cut long --palette <a>`, then `--cut short --palette <b>`. It takes about 15-40 seconds a
   cut; `make` runs it too, before rendering, and stops on a failure unless `--force`.
6. Repeat until green and the stills read well. Then `explainer make`.

For a moving moment, render several stills close together:
`explainer stills <slug> --cut short --palette colour-dark --every 0.5 --from 1:12 --to 1:20`.

## Patterns that worked

From 28 published topics. `examples/` holds eight topics: six of them from that series (`booster-landing`,
`cold-atoms`, `flyby-boost`, `monarch-compass`, `octopus-squeeze`, `smog-lid`) and two written as examples
(`wind-turbine`, `satellite-comms`).

- **Flight paths** (a probe past a planet, a booster flying home): a smooth curve through a few points, a pose per beat
  that walks a parameter along it, an arrow for velocity starting ahead of the leading end, and the dashed path drawn
  only a short way ahead so it never runs beside the body.
- **Two frames of reference** (seen from Earth, seen from the Sun): a frame tag (`SEEN FROM EARTH`) per beat, the same
  geometry with a shift added, and the grid as the reference that slides or stays.
- **Layers of air or water** (an inversion, a current): translucent bands with a temperature or speed line on a pole.
- **Comparisons** (the same burn far out and at the closest point): two bars with opaque outlines, labelled by leader,
  with a tag naming the quantity.
- **Gauges** (fuel, speed): start near two-thirds, drain across the beat, and tie the subject's motion to them.
