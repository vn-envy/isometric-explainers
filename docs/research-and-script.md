# Research and script

## Choosing a topic

A good topic is a **mechanism**: a machine or a process with parts that act on each other, that fits in one isometric
world and can open up (a cutaway, a section, a magnifier bubble, a dive) and run. Science, engineering, infrastructure,
everyday systems, space and nature all work: how a heat pump moves heat, how a canal lock lifts a ship, how a booster
lands upright, how a warm layer of air traps smog, how a monarch butterfly navigates.

**From a trend.** Search the last 7 days: news (science, technology, space, weather, infrastructure), YouTube trending,
Reddit (r/all top this week, r/science, r/space, r/explainlikeimfive), X and TikTok trends, Google Trends. Note what is
discussed, where and when. The coverage you cite must be dated within the 7 days before you publish; a story that
started earlier counts only if it is still being covered. Then turn the story into the mechanism behind it. Record the
trend in `topic.json`. The block is required only for a day of a series (`"kind": "daily"`): the paperwork check then
wants `what` (a sentence), at least one `where` and `seen`. For any other topic it is optional.

```json
"trend": {
  "what": "One or two sentences: the story, and the generic mechanism the video explains instead of the story itself.",
  "where": ["news: Publisher, headline (9 Nov 2026)", "news: Publisher, headline (10 Nov 2026)"],
  "seen": "9-10 November 2026, searched 15 November 2026"
}
```

**Safe defaults.** Skip topics about tragedies or disasters with victims, crime, politics or elections, war or weapons,
health or medical advice, finance or crypto, real people as subjects, brands or products shown or named, anything
defamatory, and facts that are disputed or still unfolding. A story touching these can still lead to a neutral
mechanism: a storm in the news becomes how hurricanes form, with no damage shown and no place singled out; a rocket
flight becomes how a booster lands, with no company or vehicle named. These are defaults that keep a channel safe;
change them deliberately if your use differs.

**Never repeat.** In series mode, `explainer ledger seen "<topic words>"` lists published days and examples that share
a word with yours. If one explains the same mechanism, pick another topic.

## Sources

At least **three** primary or authoritative sources for the mechanism: agencies (NASA, ESA, NOAA, USGS, NIST, national
weather services), university course notes, peer-reviewed papers, standards, manufacturers' technical documentation
(cited, never shown as a brand). Wikipedia is a good pointer, never the only source for a number. Read each source and
keep exact quotes for every step and every number. Each source goes in `topic.json`:

```json
"sources": [
  { "title": "NASA Glenn Research Center, Beginner's Guide to Aeronautics: Four Forces on a Rocket", "url": "https://..." }
]
```

Titles name the publisher and the work, never a web address (write "Space dot com" for a publisher whose name is a
domain).

## The script (`script.md`)

Start with a **why-now** paragraph (the trend, with its sources, and what the video explains instead of the story).
Then the long cut as a table, chapter by chapter, beat by beat:

```markdown
| Chapter | Beat | Caption | On screen | Sources |
|---|---|---|---|---|
| 1 · Coming home | `hook` | A giant rocket tried this week to bring both its stages home. How does a falling rocket land upright? | A generic booster descends on its plume onto a pad: A BOOSTER | [S2] (lifted off on 13 Nov); [S1] (the booster should return to the launch tower) |
| 3 · Falling | `falls` | Engines off, it falls tail first. Lower down the air is thicker, so at the same speed it meets more drag. | The drag arrow grows; the weight arrow points down: DRAG, WEIGHT | [S4] (flies rearwards in the approach phase); [S7] (drag equals Cd times the density ...) |
```

- **Captions:** at most 22 plain words a curious 14-year-old would follow. One idea each. The hook goes first on every
  channel and is the most-shared line, so it is held to the strictest standard: no claim the sources qualify, no implied
  outcome you cannot cite.
- **Numbers:** round honestly ("about 30 km/s"); show the arithmetic of any derived number in a "Numbers" section.
- **Also write:** what the video corrects (common misconceptions), what it simplifies on purpose (not to scale, a flat
  path, a generic machine), what it leaves out on purpose, and the sources with their quotes.
- **The short cut** is a selection: the hook and the most important beats, 8-10 in all, each with an optional tighter
  `short:` caption. No new claims in the short.
- **No placeholders left.** `explainer new` writes a `script.md` with placeholders (the `Why now: (what is trending`
  line, `...` table cells, the `**[S1]** ...` source line). The paperwork line of `explainer qa --static <slug>` fails
  until you replace them, for every topic. A topic with no trend may delete the why-now line instead.

Budget the words: the long cut needs about **10-12 story beats** in 4-6 chapters, a chapter card of about 5 seconds
between chapters, and a recap of 3-4 lines to reach 4:40 (a beat of 15-25 words with two or three labels takes about
15-20 seconds, more with a reveal or a hand-off). A short of 2:00-2:50 needs about **8-10 beats**. Fewer fail the
`duration` check: under its floor the kit pads each beat by at most 2 s. If a cut runs long, drop a beat or tighten
its words: the kit never speeds a cut up. A topic whose length the person you work for has decided differently
records it in `topic.json` `windows`, with who decided, when and why (`docs/building-a-world.md`).

## Fact-checking before you render

Have a second agent (or a person) check every caption, label, number, quote and post line against the cited sources
before the final render: it costs minutes and catches overstated hooks, quotes that lost their antecedent, and numbers
rounded inconsistently. A prompt that works is in `docs/qa.md`.
