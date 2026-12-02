# Simulation and Playtest Analysis

The engine includes two layers of deterministic playtesting built on `core`:
batch simulation ([`engine/sim.mjs`](../engine/sim.mjs)) and ruleset-agnostic
log, fork, and surface analysis ([`engine/analyze.mjs`](../engine/analyze.mjs)).

## Running `npm run sim`

[`engine/cli.mjs`](../engine/cli.mjs) exposes `npm run sim -- <project>` with
two automatic modes:

1. **Hand strategy mode** — used when a project has no `behaviors/` and only
   its default scenario (such as Throughline) and no batch flags are passed.
   Runs `simulate(game, { games })` across four built-in strategies (`best`,
   `random`, `reader`, `sameSource`) and prints win counts and `p10`/`median`/`p90`
   move counts:

   ```bash
   npm run sim -- projects/throughline
   npm run sim -- projects/throughline --games 100
   ```

2. **Verified `core` batch mode** — used automatically when a project defines
   `behaviors/` or multiple `scenarios/`, or when any batch flag is passed:

   ```bash
   npm run sim -- projects/library-district --seeds 20
   npm run sim -- projects/library-district --scenario expedition,guardian-gauntlet --behavior scholar,iconoclast --seeds 30
   npm run sim -- projects/library-district --behavior scholar --noise 0.2 --logs --record
   ```

| Flag | Default | Meaning |
|---|---|---|
| `--seeds N` | `40` | Number of sequential seeds per `(scenario × behavior)` cell. |
| `--seed-start N` | `1` | First seed integer. |
| `--scenario a,b` | all loaded scenarios | Comma-separated scenario ids to run. |
| `--behavior a,b` | all loaded behaviors + `random` | Comma-separated behavior names (or `random`). |
| `--noise <0..1>` | `0` | Wraps each non-random behavior in `noisySeat` with uniform random-choice rate `noise`. |
| `--logs` | off | Writes raw per-match event logs to `.cache/logs/<project>.<scenario>.<behavior>.<seed>.jsonl`. |
| `--record` | off | Writes `core` `MatchRecord` summaries to `<project>/matches.jsonl`. |

## Verified Execution & Driver Wrappers ([`engine/sim.mjs`](../engine/sim.mjs))

- **`playVerified(registry, scenario, behaviors, seed, bind)`** — runs one
  match via `core.playMatch`, then asserts zero `match.violations()` and exact
  `core.fold(log) == match.state` replay agreement.
- **`simulateBatch(game, options)`** — executes a `(scenario × behavior × seed)`
  matrix using `playVerified`, returning formatted table `rows`, raw `records`,
  and structured per-group telemetry (`groups`).
- **`noisySeat(seat, { noise, name })`** — deterministic wrapper drawing from
  `request.pick()` that substitutes a random legal option with probability
  `noise`.
- **`perturbedSeat(behavior, { spread, intents, scope, name })`** — adds
  zero-mean triangular noise (`±spread`, drawn solely from `request.pick()`) to
  `request.scores(behavior)`. With `scope: "within-intent"` (default) and
  `intents: ["speak"]`, movement stays clean while card choice models imperfect
  human semantic reading.
- **`instrumentSeat(seat, referenceBehavior, onDecision)`** — transparent
  observer that evaluates `referenceBehavior` on every decision without touching
  `request.pick()`, recording option counts, top-1 vs. top-2 score margin,
  regret, and oracle agreement.

## Ruleset-Agnostic Analysis ([`engine/analyze.mjs`](../engine/analyze.mjs))

- **`traceLog(log, callbacks)`** — folds a `core` event log in one linear pass,
  invoking `onBeforeDecision`, `onAfterDecision`, `onSignal`, and `onEnd` with
  reconstructed states so callers can extract mid-match curves (such as minimum
  health/Lucidity, backtracking, or action breakdowns).
- **`forkCounterfactual(registry, scenario, behaviors, log, seq, altBind)`** —
  forks a recorded match at decision entry `seq` via `core.fork`, finishes it
  under `altBind`, verifies invariants and `core.fold(log) == state`, and
  returns `{ forkSeq, record, log, match }`.
- **`summarizeDecisionTension(decisions, { focusIntent, closeMargin })`** —
  aggregates `instrumentSeat` traces into oracle agreement %, close-call %,
  and margin/regret distributions.
- **`analyzeSurface(surface, { thresholds, handSize, handSamples, seed })`** —
  computes the full `n × n` pairwise similarity matrix matching `host.mjs`,
  exact hypergeometric probabilities that a random hand of `handSize` contains
  at least one passage clearing each threshold, hardest/easiest outlier
  passages, per-source within/cross similarity, and dual-anchor bridge samples.

## The Library District Fixture & Playtest Harness

[`projects/library-district/`](../projects/library-district) exercises the full
simulation and analysis stack:

- **Batch scenarios** ([`scenarios/`](../projects/library-district/scenarios)):
  - `expedition` — standard 12-room procedural run.
  - `expedition-volatile` — faster Escher shifts (`4`) and tighter Lucidity (`14`).
  - `guardian-gauntlet` — 4-room arena with all four Guardian stances plus Mirrors and Braziers.
  - `puzzle-vault` — Twin Scales, Missing Verse Dual-Lectern, and Whispering Gargoyle arena.
  - `wayshrine-triangulation` — 12-room city starting beside Room 0's Wayshrine with 2 clues.
- **Core behaviors** ([`behaviors/`](../projects/library-district/behaviors)):
  - `scholar` — balanced clues, puzzles, stance-matched combat, Brazier healing/forging, and Wayshrine triangulation.
  - `wayfarer` — evasive navigator prioritizing shelves, puzzles, Wayshrines, and Escher Shifts.
  - `iconoclast` — aggressive seeker confronting Guardians, using Mirror inversions, Paradox Surges, and stack-shaking.
- **Playtest suite** ([`playtest/`](../projects/library-district/playtest)):
  - Diagnostic scenarios (`escher-labyrinth`, `expedition-tight`, `guardian-gauntlet-tight`) and ablation behaviors (`blind-fighter`, `shrine-rusher`, `walker-only`).
  - [`rubric.md`](../projects/library-district/playtest/rubric.md) and [`rubric.mjs`](../projects/library-district/playtest/rubric.mjs) — eight-dimension gameplay evaluation rubric scored `0–100`.
  - [`findings.md`](../projects/library-district/playtest/findings.md) — recorded baseline findings and prioritized refinement roadmap.
  - [`run.mjs`](../projects/library-district/playtest/run.mjs) — runs the full dataset, counterfactual forks, surface calibration, spotlight transcripts, and rubric scorecard:

    ```bash
    node projects/library-district/playtest/run.mjs --seeds 30
    ```

    Outputs are written to `.cache/playtest/library-district/` (`summary.json`,
    `matches.jsonl`, `transcripts.md`, and `logs/*.jsonl`).
