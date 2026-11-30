# AGENTS.md

This folder is an agent skill that makes animated isometric explainer videos: one topic in, two finished MP4s out
(16:9 long cut with chapters, 9:16 short cut), with sourced captions, automated QA on every frame and post copy.

**If you were asked to make an explainer video, read `SKILL.md` in this folder and follow it step by step.** It is the
complete procedure; the pages in `docs/` hold the details it links to.

Quick reference (run from this folder; `explainer <cmd>` means `node bin/explainer.mjs <cmd>`):

```
npm install && explainer doctor                     # once: checks Node 20+, Chromium, ffmpeg, fonts; renders a test still
explainer new <slug> "How a heat pump moves *heat*" # scaffold topics/<slug>/ (renders as is)
explainer timeline <slug>                           # lengths and beat timings (long: 10-12 story beats; short: 8-10)
explainer stills <slug> --cut long --palette colour-light --beats   # look at every beat (--grid: pixel guides)
explainer qa --static <slug>                        # fast pacing, layout and paperwork QA
explainer qa --static <slug> --palette all          # the same in all eight palettes
explainer qa --static <slug> --every-frame --palette colour-light,mono-dark  # every frame, in make's palettes (about half a minute a cut)
explainer make <slug> --palette-16x9 colour-light --palette-9x16 mono-dark   # render, mix, encode, full QA
explainer deliver out/<date>-<slug>                 # copy the finished files out
```

Rules that matter most:

- Never hand over a video whose `make` did not end with `QA GREEN` and `READY`. Look at the contact sheets and stills
  yourself before handing over.
- Every caption, label and number comes from a cited source in `topic.json` / `script.md`.
- No hex colours in topics (use the palette roles); no URLs, handles, brands or real people on screen.
- Never speed a cut up to fit its length window: drop a beat or tighten words.
- Topics import the kit as `import * as K from 'isometric-explainers/kit'`; `docs/api.md` lists every function.
  Before drawing, read "Coordinates, faces and draw order" in `docs/building-a-world.md`: `poly` and `line` take
  projected points (`pts.map(K.proj)`), and `em()` paints in call order, so draw far to near.

Working on the kit itself (not making a video): see `CONTRIBUTING.md`. Type-check with `npx tsc -p . --noEmit`, run
`explainer selftest --quick`, and regenerate `docs/api.md` with `node tools/apidoc.mjs` after changing exports.
