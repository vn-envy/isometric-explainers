# Third-party notices

Everything in this repository is under the MIT licence in `LICENSE`, except the fonts listed below.

## Original work, MIT

- **`vendor/isogen.js`**, the isometric generator the kit is built on (the projection, the shape constructors and the
  SVG emitter), is original work by this project's authors and ships under the MIT licence with the rest of the
  package. It is loaded unmodified before each bundle.
- **The kit, the tools, the docs and the example topics** (`kit/`, `tools/`, `bin/`, `docs/`, `examples/`) are original
  work under the MIT licence. The example topics cite their factual sources in `topic.json` and `script.md`; the
  captions and drawings are original.
- **The default brand mark** (`brand/mark-light.svg`, `brand/mark-dark.svg`) is a plain isometric cube, MIT.

## Fonts, SIL Open Font License 1.1

The fonts in `fonts/` are subsets of these families, each under the SIL Open Font License 1.1. The full licence text
for each is next to it in `fonts/OFL-*.txt`. Rendered videos may use them freely; the font files themselves keep the
OFL when you redistribute them.

| Font | Copyright | Licence text |
|---|---|---|
| Inter | Copyright 2016 The Inter Project Authors | `fonts/OFL-Inter.txt` |
| IBM Plex Mono | Copyright 2017 IBM Corp. | `fonts/OFL-IBMPlexMono.txt` |
| Instrument Serif | Copyright 2022 The Instrument Serif Project Authors | `fonts/OFL-InstrumentSerif.txt` |
| Noto Sans Devanagari | Copyright 2022 The Noto Project Authors | `fonts/OFL-NotoSansDevanagari.txt` |
| Noto Sans Bengali | Copyright 2025 The Noto Project Authors | `fonts/OFL-NotoSansBengali.txt` |
| Noto Sans Telugu | Copyright 2022 The Noto Project Authors | `fonts/OFL-NotoSansTelugu.txt` |

## Installed separately, not distributed here

- **npm packages** installed by `npm install`: esbuild (MIT), playwright-core (Apache-2.0), harfbuzzjs (MIT), wawoff2
  (MIT), typescript (Apache-2.0).
- **Chromium or Google Chrome** renders the frames, and **ffmpeg** with libx264 encodes the video. You install them
  yourself (`explainer doctor` says how); the tools run them as separate programs. Their licences govern those
  programs, not this package or the videos you make.
