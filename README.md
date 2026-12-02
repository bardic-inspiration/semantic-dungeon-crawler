# semantic-dungeon-crawler

An engine for games played on **embedding surfaces**: bodies of text cut into
passages and laid out by meaning, which a player navigates by choosing words.
The engine provides the corpus and embeddings pipeline, a spatial host that
presents a surface to [core](https://github.com/bardic-inspiration/core) as a
map, base rulesets and browser interface templates, a single-file bundler, and
batch simulation and playtest analysis tools. Game rules themselves are pure
data played by `core`.

The repo includes two test fixture projects under [`projects/`](projects) that
configure the engine and import `core` through it: **Throughline** and
**The Library District**.

## Included projects

| Project | Base ruleset | Interface | Corpus & surface | Playable page |
|---|---|---|---|---|
| [**Throughline**](projects/throughline) | `hand` (`sdc-hand`) | `hand` | 9 classic fantasy, adventure, and horror novels from Project Gutenberg; 2,881 passages (`minilm`, 384-dim) | [`projects/throughline/index.html`](projects/throughline/index.html) |
| [**The Library District**](projects/library-district) | `crawler` (`sdc-crawler`) | `crawler` | 9 public-domain occult, folkloric, poetic, and metaphysical books; 405 passages with extracted tokens (`minilm`, 72-dim PCA) | [`projects/library-district/index.html`](projects/library-district/index.html) |

Each built `index.html` is a single self-contained file: open it directly in a
browser with no server and no install.

### Throughline

You are dealt five fragments from nine classic fantasy, adventure, and horror
novels. Your first card sets a thread; after that, play the card that best
continues the meaning of your last few. Cards that fit raise harmony, cards
that break the thread lower it, and a run of good cards multiplies the gain.
Reach 100 in as few moves as you can.

### The Library District

A 1990s first-person semantic dungeon crawler set in a shifting
Piranesi/Escher stone city of 12 rooms built from nine occult, folkloric,
poetic, and metaphysical books. You carry a replenishing seven-card hand of
word passages across three tiers (`Cantrip`, `Found`, `Illuminated`) and speak
words at Word-Guardians, semantic puzzles (Twin Scales, Missing Verse Lecterns,
Whispering Gargoyles), Wayshrines, Blue-Flame Braziers, Mirrors, Bookshelves,
and the streets themselves while gathering clues to locate **The Index** before
your Lucidity runs out.

The Library District also serves as the repo's multi-scenario, multi-behavior
`core` fixture, with five batch scenarios in
[`projects/library-district/scenarios/`](projects/library-district/scenarios),
three `UtilitySeat` behavior sets in
[`projects/library-district/behaviors/`](projects/library-district/behaviors),
and an eight-dimension playtest harness in
[`projects/library-district/playtest/`](projects/library-district/playtest).

## How it fits together

```
 a project's config                      the engine                       core
 ──────────────────                      ──────────                       ────
 corpus.sources   ─▶ corpus.mjs  ─▶ passages ─┐
 embeddings       ─▶ embed.mjs   ─▶ vectors  ─┴▶ surface.json
                                                    │
                                              host.mjs: the surface
                                              as a core map  ◀──── asks about space
 ruleset.yaml (extension)       ─┐                                 compiles the rules,
 engine/rulesets/<base>         ─┴──────────────────────────────▶  runs matches &
 scenario.yaml / scenarios/*.yaml ──────────────────────────────▶  scores behaviors
 behaviors/*.yaml               ────────────────────────────────▶
                                                    │
         ┌──────────────────────────────────────────┴──────────┐
         ▼                                                     ▼
 interface config ─▶ engine/interface/<template>     sim.mjs / analyze.mjs
                          │                                    │
                          ▼                                    ▼
                     index.html                      batch telemetry, logs,
                 (self-contained page)               forks & surface stats
```

| Part | Where | What it is |
|---|---|---|
| Corpus | [`engine/corpus.mjs`](engine/corpus.mjs) | Reads sources (Project Gutenberg ids or local files), cuts them into passages, and optionally extracts sigil tokens and applies `boost`/`avoid` filters. |
| Embeddings | [`engine/embed.mjs`](engine/embed.mjs) | Turns passages into vectors: `minilm` (real meaning, with optional PCA `dim` reduction) and `hashing` (no model, deterministic, for tests). |
| Surface | [`engine/surface.mjs`](engine/surface.mjs) | Quantized vectors, passages, source metadata, and a 2D PCA layout for drawing. Plain JSON. |
| Host | [`engine/host.mjs`](engine/host.mjs) | Answers `core`'s spatial queries from semantic distance on the surface. |
| Runtime | [`engine/game.mjs`](engine/game.mjs) | Compiles a ruleset and behaviors with `core` and plays matches on a surface (`start` for `hand` games, `openMatch` for any ruleset). Runs in Node and the browser. |
| Project loader | [`engine/project.mjs`](engine/project.mjs) | Loads a project's config, ruleset extension, scenarios, behaviors, and surface. |
| Bundler | [`engine/build.mjs`](engine/build.mjs) | Validates documents with `core` in Node and emits a self-contained `index.html` (with optional `deflate-raw` compression). |
| Simulator | [`engine/sim.mjs`](engine/sim.mjs) | Runs `hand` strategies (`simulate`) and generic verified `core` batch matrices (`simulateBatch`, `playVerified`, `noisySeat`, `perturbedSeat`, `instrumentSeat`). |
| Analysis | [`engine/analyze.mjs`](engine/analyze.mjs) | Ruleset-agnostic log tracing (`traceLog`), `core.fork` counterfactuals (`forkCounterfactual`), decision tension summaries, and embedding surface calibration (`analyzeSurface`). |
| Base rulesets | [`engine/rulesets/`](engine/rulesets) | Rules templates in `core`'s format: [`hand`](engine/rulesets/hand/ruleset.yaml) (`sdc-hand`) and [`crawler`](engine/rulesets/crawler/ruleset.yaml) (`sdc-crawler`). |
| Interface templates | [`engine/interface/`](engine/interface) | Browser pages for each base ruleset: [`hand`](engine/interface/hand.js) and [`crawler`](engine/interface/crawler.js). |
| Projects | [`projects/`](projects) | One directory per game: its configuration, ruleset extension, scenarios, behaviors, and built artifacts. |

The engine contains no game-specific code. Everything that makes Throughline or
The Library District itself lives under `projects/<name>/`.

## The surface as a core map

Core declares what is spatially possible and asks its host for the geometry.
This engine's host ([`engine/host.mjs`](engine/host.mjs)) answers from meaning.
Each passage is one cell, `cell(i, 0)`, on a map as wide as the surface and one
cell high:

| Core asks | The surface answers |
|---|---|
| `distance(a, b)` | How unalike two passages are: `0` for the same passage, `1000` for orthogonal, `2000` for opposite. `1000 - distance` is signed similarity. |
| `cellsWithin(c, r)` | Every open passage within that distance of `c`. |
| `neighbors(c)` | The nearest open passages to `c`: as many as the ruleset's `adjacency`. |
| `inBounds(c)` | The passage exists and the ruleset's `blocksMove` does not hold for it. |
| `cellAt(c)` | The passage's layer values, such as which source book it came from. |
| `lineOfSight(a, b)` | Always true. |

A ruleset reads an embedding surface using the spatial functions `core` already
provides, while `core` itself stays unchanged. The host preserves `core`'s
contract: pure, total, and lists in row order.

## Base rulesets and interface templates

- **`hand` (`sdc-hand`)** — [`engine/rulesets/hand/ruleset.yaml`](engine/rulesets/hand/ruleset.yaml)
  and [`engine/interface/hand.js`](engine/interface/hand.js). A hand-of-passages
  template where each play is scored against the recent trail of played words,
  moving a meter toward a goal while dealt passages become blocked. Used by
  Throughline.
- **`crawler` (`sdc-crawler`)** — [`engine/rulesets/crawler/ruleset.yaml`](engine/rulesets/crawler/ruleset.yaml)
  and [`engine/interface/crawler.js`](engine/interface/crawler.js). A
  first-person dungeon crawler template on a 12-room shifting stone city with a
  seven-card tiered hand, Echo Chains, Paradox Surges, Escher Shifts, hidden
  information (`visible:`), and ten interactive semantic fixture types. Used by
  The Library District.

Full tables, intents, fixtures, and template config keys are documented in
[`docs/rulesets.md`](docs/rulesets.md).

## Make a game

A project is a directory under `projects/`:

```
projects/<name>/
  project.mjs     corpus, embeddings, rules, and interface config
  ruleset.yaml    a core extension of an engine base ruleset
  scenario.yaml   default core scenario: seats, end conditions, limits
  corpus/         optional local source texts (for `{ file: ... }` sources)
  scenarios/      optional additional core scenarios for batch simulation
  behaviors/      optional core UtilitySeat behavior sets
  playtest/       optional project-specific playtest harness and rubric
  surface.json    built
  index.html      built
```

Copy [`projects/throughline/`](projects/throughline) for a `hand` game or
[`projects/library-district/`](projects/library-district) for a `crawler` game
with scenarios and behaviors. See [`docs/engine.md`](docs/engine.md) for all
configuration options.

## Simulation and playtest analysis

Run `npm run sim` against any project. Projects without behavior sets or extra
scenarios (such as Throughline) run the `hand` strategy simulator; projects with
`behaviors/` or multiple `scenarios/` (such as The Library District) run the
generic verified `core` batch simulator:

```bash
# Strategy simulation for a hand game
npm run sim -- projects/throughline

# Core batch simulation across scenarios × behaviors × seeds
npm run sim -- projects/library-district --seeds 20
npm run sim -- projects/library-district --scenario expedition,guardian-gauntlet --behavior scholar,iconoclast --seeds 30
npm run sim -- projects/library-district --behavior scholar --noise 0.2 --logs --record
```

Every batch match is played through `core.playMatch` and checked for zero
`match.violations()` and exact `core.fold(log) == match.state` replay
determinism.

For deeper evaluation — mid-match log trajectories, `core.fork` counterfactual
probes, human-proxy score perturbation (`perturbedSeat`), decision-margin
instrumentation (`instrumentSeat`), and embedding surface calibration
(`analyzeSurface`) — see [`docs/simulation.md`](docs/simulation.md) and The
Library District's playtest runner:

```bash
node projects/library-district/playtest/run.mjs --seeds 30
```

## Development

Requires Node 22 or later.

```bash
npm install
```

`npm install` runs `engine/vendor.mjs`, bundling the pinned `rpg-core` package
into `engine/vendor/`.

Build a project (downloads Project Gutenberg books if used, and the MiniLM
embedding model once, about 90 MB):

```bash
npm run build -- projects/throughline
npm run build -- projects/library-district
```

Rebuild only `index.html`, reusing the committed `surface.json`, after changing
rules or an interface template:

```bash
npm run build -- projects/throughline --page
npm run build -- projects/library-district --page
```

Run the test suite:

```bash
npm test
```

The tests require no network or embedding model: `test/engine/` runs on a small
generated corpus with the `hashing` embedder, while `test/throughline/` and
`test/library-district/` run against their committed surfaces, rulesets,
scenarios, behaviors, and built pages.

### Core

Core (`rpg-core`) is installed from git, pinned to a commit in
[`package.json`](package.json). Move the pin deliberately and run `npm test`
afterward. Because `core` validates documents with a schema checker that uses
`new Function` / `eval` (which strict browser hosts forbid), `engine/build.mjs`
checks every document with full `core` in Node and bundles
`engine/vendor/core.browser.mjs` (without the schema checker) into the shipped
HTML page.

## Documentation

- [`docs/`](docs/README.md) — reference docs for the
  [engine pipeline](docs/engine.md),
  [base rulesets and interface templates](docs/rulesets.md), and
  [simulation and playtest analysis](docs/simulation.md).
- [`CLAUDE.md`](CLAUDE.md) — repository layout and contributor/agent workflow.
- [`projects/library-district/playtest/rubric.md`](projects/library-district/playtest/rubric.md)
  and [`findings.md`](projects/library-district/playtest/findings.md) —
  eight-dimension gameplay evaluation rubric and baseline findings for The
  Library District.

## History

This repo began as a larger engine for semantic-space games (with its own rule
DSL, REST server, and clients). That was replaced by the Throughline prototype
and then rebuilt as this smaller engine around `core`, now exercised by both
Throughline and The Library District. The earlier code remains in git history.

## License

MIT — see [`LICENSE`](LICENSE). The texts in Throughline and The Library
District are from [Project Gutenberg](https://www.gutenberg.org/) and in the US
public domain.
