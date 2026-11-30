# Series mode: a daily (or weekly) explainer

The kit grew out of a daily series made by an agent on a schedule: 28 explainers in 31 days, each researched from that
week's news, built, checked and delivered before 9 am. Series mode is the memory that makes a series work.

Mark each day's topic as a series day: `"kind": "daily"` in its `topic.json`. The paperwork check (`tools/rules.mjs`)
then also requires the `trend` block (`what`, `where`, `seen`) and no episode `number` in `world.ts`. Other topics may
leave the trend out. Every topic, series or not, needs a `script.md` with none of the scaffold's placeholders left in.

## The ledger

`ledger.json` records every published day: date, slug, topic, palettes, durations, sources and the QA version.

```
explainer ledger add --run out/<date>-<slug>    # after a QA-green make (refuses anything else)
explainer ledger list                           # the published days
explainer ledger seen "rocket landing"          # has a topic like this been done? (exit 1 if a word matches)
```

## Palette rotation

`explainer palettes <slug>` reads the ledger and prints `--palette-16x9 <a> --palette-9x16 <b>`: the two cuts differ,
no palette appears two days running, and mono appears on at least two days in seven (`palettes.json` `picker`). A topic
whose captions name colours (`topic.json` `palette.needsColour`) gets colour palettes only. One day, one post: if the
ledger already has today, date yours tomorrow (`--date`).

## A schedule

Any agent that can run on a schedule can run the series. Give it this skill and a standing instruction such as:

> Today's explainer. Follow SKILL.md from step 0: research a topic trending in the last 7 days that passes the
> research rules and has not been done (`explainer ledger seen`), write the sources and script, build the world, pick
> the palettes with `explainer palettes`, make both cuts, pass every QA gate, run an adversarial fact-check and frame
> review with two subagents and fix every blocking item, then deliver, record the day in the ledger, commit only
> `topics/<slug>/` and `ledger.json` to a branch of your own, and send the files with a three-line note (the topic, why
> it is trending, anything to know before posting). If it is not green by <deadline>, send an honest status instead.

Budget about 2 hours: 15 min research, 30 min sources and script, 35-45 min world and stills, 15-20 min machine time for
`make`, 10 min QA and fixes, 10 min delivery. Start the run early enough to finish before your deadline. Make sure the
agent's environment can reach the repository on every run (a scheduled run that cannot clone has nothing to build).

## Git: one branch per day, synced back

When each day's run is a fresh clone (a cloud agent), commit only that day's topic and the ledger to a branch of its own
(`explainer/<date>`), and start each run with `explainer sync`: it fetches every branch, merges every branch's
ledger entries (by date and slug) and restores any topic folder missing here, so the series' memory survives fresh
clones. `explainer sync --local-only` works offline (say so in the delivery note: earlier days may be missing).
