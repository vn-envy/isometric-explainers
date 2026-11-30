# Isometric Explainers

[![MIT licence](https://img.shields.io/badge/licence-MIT-3c76b9)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-%3E%3D20-2b8588)](package.json)
[![Agent Skill](https://img.shields.io/badge/agent%20skill-SKILL.md-7861b9)](SKILL.md)

**An agent skill that turns a topic into two finished explainer videos.** Give your coding agent a mechanism (how a
heat pump moves heat, how a booster lands upright) or ask it for something trending. It researches the topic, writes a
sourced script, builds one animated isometric world in TypeScript, and renders a 16:9 long cut and a 9:16 short. Every
frame goes through automated QA before anything is handed over.

![28 explainers made with this skill for a daily series, in eight palettes](docs/media/gallery.jpg)

*28 explainers an agent made with this kit for a daily series, 16 October to 15 November 2026.*

## What you get from one topic

![The same moment in the long cut (16:9, colour light) and the short cut (9:16, blue dark)](docs/media/two-cuts.jpg)

- **A long cut**, 16:9, 4:40-5:20, with chapters and a recap, for YouTube.
- **A short cut**, 9:16, 2:00-2:50, for Shorts, Reels, TikTok and LinkedIn, plus an automatic trim for X's 2:20 limit
  when needed.
- **The same world in both aspects**, framed twice and drawn in any of eight palettes (colour, mono, blue-led and
  violet-led, each light and dark).
- **Sourced captions.** Every caption and number cites a source; each topic rests on at least three, listed in `script.md`.
- **Strict QA on every frame**: pacing, safe areas, overlaps, leaders, WCAG contrast, text size, loudness (-14 LUFS)
  and file format. The tools refuse to deliver a run that fails.
- **Synthesized sound** (cues and a soft music bed, no samples), **contact sheets**, **YouTube chapters** and
  **post copy** for each channel.
- **Deterministic frames**: the same topic, palette and Chromium version always give the same pixels.

## Install

### 1. Requirements

- **Node.js 20** or newer
- **ffmpeg** with libx264 (macOS `brew install ffmpeg`, Debian/Ubuntu `sudo apt-get install ffmpeg`, Windows
  `winget install ffmpeg`)
- **Chromium or Google Chrome**. If you have neither, `npx playwright install chromium` installs one.

### 2. Put the skill where your agent looks for skills

The skill is this whole folder: a `SKILL.md` with everything it needs beside it. Clone it into your agent's skills
folder:

| Agent | Command |
|---|---|
| Claude Code | `git clone https://github.com/vn-envy/isometric-explainers ~/.claude/skills/isometric-explainers` |
| OpenAI Codex, Cursor, Gemini CLI | `git clone https://github.com/vn-envy/isometric-explainers ~/.agents/skills/isometric-explainers` |
| Any other agent | Clone it anywhere, open the folder in your agent and ask it to read `AGENTS.md` |

Prefer one project only? Clone it into the project's `.claude/skills/` (Claude Code) or `.agents/skills/` (Codex,
Cursor, Gemini CLI) instead. Cursor also reads `~/.claude/skills/`; Gemini CLI also reads `~/.gemini/skills/` (run
`/skills reload` after installing). Using more than one agent? Clone once into `~/.agents/skills/` and link it for
Claude Code: `ln -s ~/.agents/skills/isometric-explainers ~/.claude/skills/isometric-explainers` (on Windows, clone a
second copy instead).

### 3. Install the packages and check your machine

```sh
cd ~/.claude/skills/isometric-explainers     # or wherever you cloned it
npm install
npx explainer doctor
```

`doctor` checks Node, the packages, the browser, ffmpeg and the fonts, and renders a test frame. If anything is
missing it prints the fix. When it ends with `All good`, your agent can use the skill.

## Use it

Ask your agent, in plain words:

> Make an explainer video about how a heat pump moves heat.

> Find something trending this week and make today's explainer about the mechanism behind it.

The agent follows `SKILL.md`: it picks the mechanism, finds sources, writes the script, builds the world, checks
stills in both aspects, renders, runs QA, and hands you the two MP4s with post copy. Expect 1.5 to 2.5 hours of agent
time per topic, of which 10 to 20 minutes is rendering.

You can also drive it yourself:

| Command | What it does |
|---|---|
| `explainer doctor` | Checks Node, packages, browser, ffmpeg and fonts, and renders a test still |
| `explainer new <slug> "How a heat pump moves *heat*"` | Scaffolds `topics/<slug>/` with a world that already renders, and prints the next commands |
| `explainer timeline <slug>` | Lengths, chapters and beat timings, all computed from the words |
| `explainer stills <slug> --cut long --palette colour-light --beats` | PNG stills of every beat, in `out/stills/<slug>/` |
| `explainer stills <slug> --cut short --palette mono-dark --beats --grid` | The same with a pixel grid, the safe area and the 9:16 platform UI zones drawn on, for placing labels |
| `explainer preview <slug>` | Builds the topic into one page, `out/.build/<slug>/explainer.html`; open it in a browser to watch it play (`?cut=short&palette=mono-dark&t=12`) |
| `explainer qa --static <slug>` | Pacing, layout and paperwork QA of both cuts on sampled frames, in seconds |
| `explainer qa --static <slug> --palette all` | The same in all eight palettes, one summary line per palette. A comma list runs just the palettes listed (`--palette mono-dark,colour-dark`); `--cut long`, `short` or `x` (the X trim) checks one cut |
| `explainer qa --static <slug> --every-frame --palette <a>,<b>` | The frame checks on every frame at the render frame rate, without screenshots or encoding, in the two palettes you will give `make` (without `--palette`: `colour-light` only). Catches problems that last a fraction of a second (about 15-40 seconds a cut; `make` runs it too, each cut in its palette) |
| `explainer palettes --list` | The eight palettes, with the colour ramp each role takes |
| `explainer make <slug> --palette-16x9 <a> --palette-9x16 <b>` | Renders, mixes, encodes and runs the full QA |
| `explainer sheet out/<date>-<slug> --cut long` | Remakes the contact sheet of a made cut |
| `explainer deliver out/<date>-<slug>` | Copies a QA-green run's files out |
| `explainer sync` | Series mode: brings in the ledger and topics of earlier days from every git branch |
| `explainer selftest --quick` | Type-checks the kit, then checks the paperwork and runs the static QA of every example and every unpublished topic in `topics/` (about 1.5-2.5 minutes) |

`explainer` is `node bin/explainer.mjs` (or `npx explainer` inside the folder).

## How it works

```
topic.json + script.md        the trend, sources, post copy; the script with a source for every claim
        |
world.ts, long.ts, short.ts   one isometric world in TypeScript; each cut picks its beats
        |
esbuild -> Chromium           every frame rendered as SVG at a fixed time, in both aspects
        |
synthesized sound -> ffmpeg   cues and a music bed at -14 LUFS; H.264 High, AAC 48 kHz
        |
QA                            pacing, layout, contrast, safe areas, loudness, files, copy
        |
deliver                       two MP4s, contact sheets, chapters, post copy
```

Timing comes from the words. Each beat holds for as long as its caption takes to read, the camera stops before any
text appears, and labels come in one at a time. The kit enforces this grammar and the QA checks it, so an agent cannot
ship a video that reads too fast.

Learn more in [`docs/building-a-world.md`](docs/building-a-world.md) (the kit and the explainer grammar),
[`docs/api.md`](docs/api.md) (every kit function), [`docs/research-and-script.md`](docs/research-and-script.md),
[`docs/qa.md`](docs/qa.md), [`docs/troubleshooting.md`](docs/troubleshooting.md) and
[`docs/publishing.md`](docs/publishing.md).

## Examples

Eight complete topics in `examples/`, each with its world, both cuts, sources and script:

| Example | The mechanism |
|---|---|
| `wind-turbine` | How a wind turbine makes electricity |
| `satellite-comms` | How satellites send and receive signals from Earth |
| `booster-landing` | How a falling rocket lands upright |
| `flyby-boost` | How a flyby flings a spacecraft |
| `smog-lid` | How a warm layer of air traps smog |
| `monarch-compass` | How a monarch butterfly finds Mexico |
| `octopus-squeeze` | How an octopus squeezes through a tiny hole |
| `cold-atoms` | How lasers chill atoms to near absolute zero |

Render one end to end: `explainer make wind-turbine`.

## Make it yours

- **Brand**: `brand.json` sets the end card's name and tagline, the title eyebrow, the post sign-off and the mark (an
  SVG for light and for dark). The default is neutral.
- **Workspace**: set `EXPLAINER_HOME=/path/to/workspace` to keep topics, runs and your `brand.json` outside the skill
  folder.
- **Series**: for a daily series, a ledger keeps topics from repeating and rotates palettes (`docs/series-mode.md`).
- **Content defaults**: the skill avoids tragedies, politics, medical and financial advice, real people and brands. These
  defaults are written in `SKILL.md`; change them deliberately if your use differs.
- **Narration** (experimental): narrated cuts in Hindi, with Bengali and Telugu prepared, through a third-party voice
  API with a human reviewer's approval. See `docs/narration.md`.

## Platforms

Developed and tested on Linux. The tools also find Chrome and ffmpeg in their usual places on macOS and Windows, but
those platforms have had less testing; `explainer doctor` tells you whether your machine is ready. Frames are
deterministic for a given Chromium version and OS; another version may differ by a few pixels of anti-aliasing.

## Contributing

Contributions are welcome: new kit primitives, fixes to QA checks, better docs, new example topics, support for more
platforms. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). You may use, change and redistribute the skill, and the videos you make with it are yours.

The bundled fonts (Inter, IBM Plex Mono, Instrument Serif, Noto Sans) are under the SIL Open Font License 1.1, with
each licence beside its font in `fonts/`. [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) lists every third-party
component and its licence.
