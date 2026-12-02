# CLAUDE.md

This repo is an engine for games played on embedding surfaces, with two test
fixture projects that import [core](https://github.com/bardic-inspiration/core)
through the engine: **Throughline** (`hand` base) and **The Library District**
(`crawler` base). Read [`README.md`](README.md) and [`docs/`](docs/README.md)
first: they describe every part of the engine and how projects configure them.

## Layout

- `engine/` — the generic engine. No game-specific code belongs here.
  - `corpus.mjs`, `embed.mjs`, `surface.mjs` — the pipeline that builds a surface.
  - `host.mjs` — the surface as a `core` map.
  - `game.mjs` — compiles rulesets and behaviors with `core` and plays matches
    (`start` for `hand`, `openMatch` for any ruleset). Must stay free of Node
    imports: it runs in the browser.
  - `rulesets/<base>/` — base rulesets in `core`'s format (`hand`, `crawler`).
  - `interface/<template>.html|.js` — browser interface templates (`hand`, `crawler`).
  - `build.mjs`, `sim.mjs`, `analyze.mjs`, `cli.mjs`, `project.mjs`, `random.mjs` —
    bundling, batch simulation, log/surface analysis, CLI, and project loader.
  - `vendor.mjs` & `vendor/` — bundles pinned `rpg-core` on `npm install`
    (`vendor/` is not committed).
- `projects/` — test fixture projects configuring the engine and importing `core`:
  - `projects/throughline/` — `hand` card game: `project.mjs`, `ruleset.yaml`,
    `scenario.yaml`, and built `surface.json` and `index.html` (both committed).
  - `projects/library-district/` — `crawler` first-person dungeon crawler:
    `project.mjs`, `ruleset.yaml`, `scenario.yaml`, `corpus/` (9 public-domain
    texts), `scenarios/` (5 batch scenarios), `behaviors/` (3 `UtilitySeat`
    behavior sets), `playtest/` (diagnostic scenarios, ablation behaviors,
    8-dimension rubric, baseline findings, and `run.mjs`), and built
    `surface.json` and `index.html` (both committed).
- `docs/` — reference documentation for the engine, base rulesets/interfaces,
  and simulation/analysis tools.
- `test/` — `npm test`.
  - `test/engine/` — engine unit and pipeline tests using a generated toy project
    and the `hashing` embedder.
  - `test/throughline/` — Throughline fixture tests against its committed surface
    and built page.
  - `test/library-district/` — Library District fixture tests covering the
    surface, `sdc-crawler` ruleset, batch scenarios/behaviors, hidden
    information, replay determinism, playtest rubric, and compressed page.

Rules are data in [core](https://github.com/bardic-inspiration/core)'s format.
When a rule cannot be written in it, say so rather than adding game logic to a
ruleset's host or interface. Core's format is in
`node_modules/rpg-core/docs/format.md`.

## After a change

- Engine rulesets or interface templates: rebuild every affected project's page
  and run `npm test`:
  - `npm run build -- projects/throughline --page`
  - `npm run build -- projects/library-district --page`
  - `npm test` (checks committed pages match the projects and verifies replay
    and invariants).
- Throughline's tables: also `npm run sim -- projects/throughline`. Careful
  play (`best`) should win in about eleven moves; `random` should not win.
- Library District's ruleset, scenarios, or behaviors: also run
  `npm run sim -- projects/library-district --seeds 20` or the full playtest
  harness `node projects/library-district/playtest/run.mjs --seeds 30`.
- Corpus or embeddings config: a full `npm run build -- projects/<name>`.

## Asking questions

- When you need to ask the user a question, ask **one question at a time**,
  through regular chat, with a few suggested options they can pick from or
  riff on.
- **Never** use the app's multiple-choice/question-picker widgets — always
  ask in plain chat text instead.

## CI watch protocol

- **Never watch.** Do not call `subscribe_pr_activity` on any PR you open.
  Open the PR and end the turn.
