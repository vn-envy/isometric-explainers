# Contributing

Thanks for helping. Issues and pull requests are welcome: new kit primitives, fixes to QA checks, better docs, new
example topics, support for more platforms.

## Set up

```
npm install
node bin/explainer.mjs doctor
```

## Before you open a pull request

```
npx tsc -p . --noEmit                       # the kit and every example type-check
node bin/explainer.mjs selftest --quick     # type-check, paperwork and static QA of every example and every
                                            # unpublished topic in topics/, about 1.5-2.5 minutes
node tools/apidoc.mjs                       # if you changed the kit's exports or doc comments: rewrites docs/api.md
```

`node bin/explainer.mjs selftest` (without `--quick`) also checks the layout in all eight palettes. When you change
rendering, sound or encoding, also make one example end to end: `node bin/explainer.mjs make wind-turbine`.

## Guidelines

- **The QA is the contract.** A change to the kit must keep every example green (`explainer qa --static <slug>` for
  each folder in `examples/`). If a check is wrong, fix the check and say why in the pull request; never loosen a
  threshold just to pass.
- **Deterministic output.** Frames depend only on the topic, the palette, the aspect and the time. No `Date.now()`,
  no `Math.random()` without a fixed seed, no network access while rendering.
- **No hex colours in topics.** Topics use roles and tokens so every palette works.
- **New example topics** follow `SKILL.md` in full: three sources, a script with a source per claim, both cuts QA
  green. Keep them free of brands, real people and disputed claims.
- **Keep docs in step.** If you change a command or a rule, update `SKILL.md`, the relevant page in `docs/`, and
  `AGENTS.md` if it is affected. A doc comment in `kit/src` becomes a line of `docs/api.md` (its first sentence): check
  it against the code, then run `node tools/apidoc.mjs`.

By contributing you agree that your contribution is licensed under the MIT licence of this repository.
