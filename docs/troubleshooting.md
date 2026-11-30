# Troubleshooting: QA failures and their usual fixes

Most fixes below came from real failures while making 28 daily explainers; the rest from agents' first topics. Run
`explainer qa --static <slug>` after each change (seconds), and `explainer stills` to look (`--grid` draws pixel
coordinates, the safe area and the 9:16 UI zones on the stills). Before `make`, run `explainer qa --static <slug>
--palette all`, then `explainer qa --static <slug> --every-frame --palette <a>,<b>` with the two palettes you will give
`make`. A line in `qa.txt` names the check, the time and the item.

## Setup

| Symptom | Fix |
|---|---|
| `No Chromium or Chrome found` | `npx playwright install chromium`, or install Google Chrome, or set `CHROME=/path/to/chrome`. `explainer doctor` shows what it found. |
| `No ffmpeg found` / no libx264 | Install ffmpeg (macOS `brew install ffmpeg`, Debian/Ubuntu `sudo apt-get install ffmpeg`, Windows `winget install ffmpeg`) or set `FFMPEG`. |
| `package ... is not installed` | `npm install` in the skill folder. |
| A render dies with a Chromium crash | Lower parallelism: `--workers 2`. Close other heavy apps. |
| Disk fills up | Delete old runs in `out/` (each long cut is 50-130 MB plus stills). |

## Pacing and length

| Check | What it means | Usual fix |
|---|---|---|
| `duration` (window `long 4:40-5:20`, `short 2:00-2:50`) | The words set the length. | Too short: add a beat or a recap line, or longer captions. The long cut needs about 10-12 story beats plus chapters and a recap, the short about 8-10 beats. Too long: drop a beat or tighten words. Never speed up. Under the floor the kit pads each captioned beat by up to 2 s and says so (`added ... s of reading room`); past that, `duration` fails. |
| `long-slower` | The long cut must read at least 1.15x slower than the short (seconds of reading hold per caption character, recap left out). | Give the long cut its full captions and the short cut tighter `short:` captions. When `timeline` shows both cuts padded (`added ... s of reading room` on each), the padding counts as reading hold: tightening the short only adds padding, so each of its characters is held longer and the ratio gets worse (`booster-landing` with each short caption three words shorter: x1.19 becomes x0.98). Add a beat to the short (less padding there; one more beat: x1.24) or cut words from the long (more padding there; two words a caption: x1.32) instead. |
| `frozen-stretches` (nothing moves for 6 s) | A static scene under a long caption, or a title card over a still scene. | Animate something (a slow drift, a plume, a moving part, a pulse), or give the pose a gentle change across the beat. `qa --static <slug> --every-frame` reports an approximate version of this check before you render. |
| `camera-settled` | Text appears while the camera is moving. | Captions and labels already wait for `b.settleEnd`; a failure usually means a pose jumps or the camera follows a moving thing. Anchor captions on still points; do not move the camera inside a beat. |

## Layout

| Check | What it means | Usual fix |
|---|---|---|
| `overlap` | Two texts (labels, plates, tags, captions) touch. | Move one plate (`[x, y]` per aspect with `K.A(h, v)`), shorten a label, or stagger the `at` times. |
| `leader-length ... < 30 px: its plate sits on its subject` | The label's plate is on top of what it names. | Move the plate further away, or anchor the leader on another point of the subject. Remember plates are wider than you think (measure a still). |
| `leader ... starts under its own plate` | The anchor point is inside the plate's box. | Same as above; in 9:16 a caption anchor (`capV`) must sit below the caption band, not under it. |
| `leader-crosses-text` | A leader runs through another text. | Move either plate so the straight line clears it, or pick a different anchor on the subject. |
| `caption-on-moving` | The caption box covers a moving thing. | Move the subject away from the caption (camera framing per aspect), or move the caption anchor. |
| `subject-in-ui` (9:16) | A labelled part or caption anchor sits in the phone UI zones (top 12 %, bottom 22 %, right 12 %). | Reframe the 9:16 camera (`sy`, `k`) so the subject sits higher and left of x 900; let secondary things run off an edge. |
| `label-on-mark` / `covers <mark>-head` | A plate covers a marked drawing (an arrowhead, a particle stream). | Move the plate; register arrowheads with `K.keepClear` so the placement can avoid them. |
| `mark-contrast` (3:1) | A drawing is too faint on what it crosses. | Draw it with `K.markOn(role, onColour, 3)` and pass the darkest colour it crosses. |
| `item-during-action` | A label arrives while the beat's action runs. | Declare the action with `K.action`, and let labels come at least 1.2 s before it starts. |
| A layout or contrast check fails only in `make` or with `--every-frame`, while the default `qa --static` passes | Two causes. The palette: the default static QA and `--every-frame` without `--palette` use `colour-light`, while `make` checks each cut in the palette you gave it (a `mark-contrast` failure in `mono-dark` may not show in `colour-light`). Or the timing: the default static QA looks at a few sampled moments per text, and the problem lasts a fraction of a second between them (a plate crossing an arrowhead during a glide, a label sliding through a leader for a few frames). | The report's first line names the cut and the palette; each failure line gives the check, the time and the item. Render stills around that time in that palette (`explainer stills <slug> --cut <cut> --palette <p> --every 0.1 --from <t - 1> --to <t + 1>`), fix it as for the same check above, and check that cut again in that palette: `explainer qa --static <slug> --cut <cut> --palette <p> --every-frame`. Before the next `make`, run `--every-frame --palette <a>,<b>` with both of `make`'s palettes. |

## Drawing

| Symptom | Usual fix |
|---|---|
| A subject snaps or blinks between beats | Make the last pose of a beat equal the first pose of the next (same position, angle, state). The worlds in `examples/` fade only on real discontinuities. |
| A thing appears to fly through another (a path through a planet, a probe through a pad) | Stop the motion before the overlap, or fade the part that would overlap. Check frames at 0.5 s steps around the moment. |
| Labels point at the wrong part (an arrow's tail instead of its head) | Compute the anchor from the same geometry that draws the part (a helper that returns the point), not from a guess. |
| A label pops from one side to the other | Compute its plate position continuously (for example always away from a centre, with a fixed bias), never by switching anchors on a sign. |
| A gauge or meter barely changes | Start it near two-thirds and drain it across the beat; make the subject's motion match the gauge. |
| Something looks wrong only in mono or dark palettes | Distinctions must survive in form (dashed vs solid, size, rings), not only in colour. Run `explainer qa --static <slug> --palette all` and check stills in `mono-dark`. |
| Water looks like air or like the machine (in mono every role is grey; in the colour palettes `structure`, `water` and `air` share the blue ramp) | Water: draw a waterline along its surface and hatch its section (`hatchSlab` in `examples/smog-lid/world.ts` hatches a layer). Give it its own tone token, and show moving air as streams of dots. The role-to-ramp table is in `docs/building-a-world.md`. |
| A face is drawn over a part in front of it, or a shape lands in the wrong place | `em()` paints in call order and nothing sorts: draw the ground first, then parts far to near (smaller `u + v + w` first). `poly` and `line` take projected points (`pts.map(K.proj)`), not world points. See "Coordinates, faces and draw order" in `docs/building-a-world.md`. |

## Facts and copy

| Symptom | Usual fix |
|---|---|
| The hook overstates what happened | The hook is a caption: no claim the sources do not support, and no implied outcome you cannot cite ("tried", not "did"). |
| A quote in `script.md` loses its meaning when cut | Keep the antecedent, or paraphrase and cite. |
| `post` fails on a URL, a domain or a handle | Name sources by publisher (`NASA; ESA; Nature`) in `post.sourcesLine`; write "Space dot com" for publishers whose name is a domain. |
| A number is rounded differently in the caption and the script | Show the arithmetic in `script.md` and use the same rounding everywhere. |
