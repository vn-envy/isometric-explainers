# QA: the gates every video passes

Nothing ships unless `explainer make` ends with `QA GREEN` and `READY`. Then a person or a second agent looks.

## 1 · Automated QA

QA runs in three steps. The first two need no render, so run them while you build. `explainer make` runs all three,
and stops before rendering if one of the first two fails (`--force` renders anyway).

```
explainer qa --static <slug>                     # 1 static QA: sampled frames, seconds
explainer qa --static <slug> --every-frame       # 2 adds every frame at 30 fps: about 10-45 s a long cut
explainer make <slug> ...                        # 3 renders, then the full QA on the frames and the MP4s
```

Each prints one line per check, `ok` or `FAIL`, and the time and the id of what failed (`FAIL mark-contrast: 5 frames:
2:53.0 current:power 2.87:1 ...`). Look at a failing moment with `explainer stills <slug> --cut long --palette
colour-light --times 2:53`. `docs/troubleshooting.md` maps each failure to its usual fix.

**Static QA** (`explainer qa --static <slug>`). By default: colour-light, the long and the short cut, and the X
trim when the short cut has `xDrop` beats. It checks:

- **Paperwork** (two lines, `tools/rules.mjs`). `paperwork`: at least 3 sources, each with its publisher and title
  and a real URL; a series topic's trend; the post copy (title, hook, lines, hashtags; no URL, web address or handle);
  imports from the kit only. `paperwork-placeholders`: no source title or URL that says placeholder, and no source on
  example.com, .org or .net, localhost or an IP address; no placeholder in the post copy or in on-screen text (TODO,
  TBD, TBC, FIXME or PLACEHOLDER alone or before a colon, a bracket or a dash; PLACEHOLDER, TODO or FIXME in capitals
  anywhere; lorem ipsum); none of the scaffold's captions, its `THE PART` label, its `16 m` size label or its `1 → 2`
  hand-off in `world.ts`; none of the scaffold's placeholders in `script.md` (the why-now line, `...` cells, the
  `[S1] ...` line, the short cut's "The beats it keeps ..." line); every caption cell in `script.md` holds the caption
  itself (not empty, not "...", not only a pointer such as "see above", "same as the long cut" or "(see world.ts)").
- **Pace**, on the timeline: each cut inside its length window; chapters (YouTube: first at 0:00, at least 3, each at
  least 10 s); every caption held long enough after it has finished typing; each beat's reading load; labels one at a
  time and at least 0.6 s apart; the camera at rest whenever text appears; big moves slow; the long cut at least 1.15x
  slower than the short; no URL, web address or handle on screen; every glyph in the fonts.
- **Layout and legibility**, on about 120-260 frames a cut, sampled around every text, camera move and hold: safe areas;
  no overlapping texts; captions off moving parts; no leader through another text; every leader reaching its own text
  and at least 30 px long; no labelled part or caption anchor in the 9:16 platform UI zones; no text over a force
  arrow's head; no label arriving during a beat's action; text contrast (WCAG AA 4.5:1); phenomenon contrast (3:1) for
  every marked drawing; text size.

**Every frame** (`--every-frame`). The same layout and legibility checks on EVERY frame at 30 fps, the frame rate
of the render, straight from the page: no screenshots, no encoding. A problem that lasts a fraction of a second (a
leader that sweeps across a label, a mark that dips under 3:1 for a few frames) shows here, before the render. It also
measures, as the full QA does, how long each text stays up, the gap between appearances and the camera when each
appears. And it runs `frozen-stretches-approx`: a stretch of 6 s or more where the drawn frame repeats exactly, outside
the final hold and the end card. It is an approximation: it sees only an exact repeat (the progress line aside), not a
picture that changes too little to see, so a stretch it passes can still fail the exact check after `make`. Each
report's first line gives the frame count and the time it took.

**Full QA after `explainer make`** (`out/<date>-<slug>/qa.txt`; rerun with `explainer qa out/<date>-<slug>`): the
static QA again, the frame checks on every rendered frame, then what only the encoded files can show:

- **Files:** dimensions and format (H.264 High, yuv420p, 30 fps, AAC 48 kHz), faststart, length.
- **Picture:** no black or empty frames; `frozen-stretches`, the exact check: ffmpeg's freezedetect finds nothing
  frozen for 6 s or more outside the final hold and the end card.
- **Sound:** loudness -14 LUFS and true peak under -1 dBTP; a music bed with no drone below 120 Hz and some movement.
- **Narrated cuts:** each caption appears with its voice, the clips are whole, the subtitles match, the narration is
  approved.

`make` also checks the `post.md` it writes (no URL, web address or handle) and says NOT READY if it fails. The same
rule already runs on `topic.json`'s post block in the `paperwork` line, before rendering.

Options of `explainer qa --static <slug>`:

- `--cut long|short|x`: one cut only.
- `--palette <name>`, `--palette a,b`, `--palette all`: run it in that palette, in each palette of a list, or in all
  eight (`palettes.json`). With more than one, each report prints only its first line and what failed, and the run
  ends with one summary line per palette, for example `mono-dark      1 FAILED: long contrast (long, short; 31 s)`.
- `--every-frame`: the every-frame checks above, for each cut and palette asked for.

In series mode, a topic already published is held to the QA version it shipped with: a check added since prints as
`HELD`, not `FAIL` (`--current` holds it to today's rules). QA v3 added `paperwork-placeholders` and
`frozen-stretches-approx`. A new render (`make`) always meets the current version.

## 2 · Look

Open both contact sheets (`<slug>-youtube-16x9-sheet.jpg`, `<slug>-vertical-9x16-sheet.jpg`) and at least six
full-size frames per aspect (`out/<date>-<slug>/<cut>/stills/`). Is the subject clear? Is the caption beside it, not on
it? Is every label legible on a phone (9:16) and a TV (16:9)? Does the mono or dark palette keep every distinction?

Check pacing across one chapter of each cut with close stills:
`explainer stills <slug> --cut long --palette <a> --every 2 --from 1:59 --to 2:52`.

## 3 · Adversarial review (recommended)

Two independent reviewers that did not build the video catch what QA cannot: a caption that overstates its source, a
label on the wrong part, a drawing that shows the wrong thing. With an agent, run them in parallel (subagents) with
prompts like these, then fix every blocking item and re-make.

**Fact-check prompt**

> You are an adversarial fact-checker for an animated explainer. Read `topics/<slug>/world.ts` (every `text:` and
> `short:` is an on-screen caption; item `text:` strings are labels), `script.md` and `topic.json`. Fetch every cited
> source. Check every caption, label, number, rounding, quote and post line against the source text. A claim is
> blocking if it is wrong, overstated, unsupported by the cited sources, or misleading to a lay viewer; a quote that
> loses its meaning when cut is blocking. For each blocking item give an exact replacement of about the same length.
> Also flag anything that names a company, product or person. Finish within 10 minutes.

**Frame-review prompt**

> You are an adversarial frame reviewer for an animated explainer about <mechanism>. Video: `<path>.mp4` (and its
> contact sheet). Beat start/caption/end times: <from `explainer timeline <slug>`>. How it should read: <one line per
> beat: what is drawn and what each label points at>. Extract frames (ffmpeg) every 2 s, and every 0.5 s around the key
> moments, and look at them yourself. Report blocking problems with a timestamp and a concrete fix: anything clipped,
> overlapping, unreadable or misleading; a drawing that shows the wrong thing; a label on the wrong part; low contrast
> that hides the key idea; nothing moving for more than about 6 s. List nits separately. End with READY or NOT READY.

Rerun the frame review on the new render after fixing, and confirm each earlier blocker is gone.
