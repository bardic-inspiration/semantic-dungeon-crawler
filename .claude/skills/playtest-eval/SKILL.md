---
name: playtest-eval
description: Run deterministic rpg-core batch playtests, score games against the 8-dimension Gameplay Evaluation Rubric, compare candidate runs against committed benchmarks, inspect spotlight transcripts, and record new evaluation milestones in docs/evals/. Use when testing gameplay balance, tuning rulesets/behaviors/tables, validating pacing or action-to-meaning ratio, or scoring a game build.
---

# Playtest Eval — Testing & Scoring Semantic Dungeon Crawler Games

Use this skill to run repeatable, hidden-information-enforced `rpg-core` playtest suites, compute the **8-dimension Gameplay Evaluation Rubric (`0–100`)**, diff candidate builds against committed baselines in `docs/evals/benchmarks.json`, diagnose root causes from event-log transcripts, and verify the build + test gate.

## When to use this skill

- Evaluating or scoring *The Library District* (`projects/library-district`) or another project (`projects/throughline`, etc.) after ruleset, table, behavior, layout, or UI changes.
- Running quick targeted batch simulations (`npm run sim`) or full 8-scenario playtest suites (`projects/library-district/playtest/run.mjs`).
- Investigating why a rubric dimension is Red (`< 50`), Yellow (`50–74`), or regressing (e.g., Lucidity tension, anti-bypass exploits, pacing/action-to-meaning ratio, or Escher Labyrinth variance).
- Recording a verified 30-seed benchmark milestone into `docs/evals/`.

## Prerequisites & Hard Invariants

1. **Dependencies**: If `node_modules` or `engine/vendor/` is missing, install with `npm ci --allow-git=all` (npm v12+ blocks git deps without `--allow-git=all`; keep optional dependencies enabled for `esbuild`).
2. **Engine purity**: Never put game-specific logic in `engine/sim.mjs`, `engine/analyze.mjs`, `engine/cli.mjs`, or `engine/game.mjs`. Keep `engine/game.mjs` free of Node imports.
3. **Never weaken tests or ablation bots**: Do not nerf `shrine_rusher`, `walker_only`, or `blind_fighter` to inflate Dimension 3; fix the game rules so exploits genuinely fail.
4. **Zero-tolerance integrity gate**: Every verified run must have `0` `RuleError`s, `0` `match.violations()`, and `0` `core.fold(log) != match.state` replay drifts.

---

## Workflow

### 1. Choose the Right Eval Tier

| Tier | Command | Runtime | Use When |
|---|---|---:|---|
| **Quick CLI probe** | `npm run sim -- projects/library-district --scenario expedition --behavior scholar,random --seeds 10` | ~5 s | Sanity-checking one scenario or one noisy proxy (`--noise 0.25`) while editing rules. |
| **Throughline sanity check** | `npm run sim -- projects/throughline` | ~2 s | After editing Throughline tables (`best` ~11 moves, `random` loses). |
| **Build + Unit test gate** | `npm run build -- projects/library-district --page && npm test` | ~45 s | Required after every ruleset, behavior, or interface edit (must pass all tests, currently 43/43). |
| **Fast 10-seed rubric check** | `node projects/library-district/playtest/run.mjs --seeds 10 --out .cache/playtest/check` | ~2.5 min | Checking all 8 dimensions (600 verified matches) during iterative design tuning. |
| **Full 30-seed benchmark** | `node projects/library-district/playtest/run.mjs --seeds 30 --out .cache/playtest/<tag>` | ~7.5 min | Locking in a design milestone, opening a PR, or updating `docs/evals/` (1,800 matches + 60 `core.fork` counterfactuals + 405-passage surface calibration). |

*Output artifacts* written to `--out`:
- `summary.json` — full group stats, distributions (`p10/p50/p90`), trajectory metrics, decision tension, surface calibration, `core.fork` counterfactuals, and 8-dimension rubric scorecard.
- `matches.jsonl` — one `MatchRecord` per match with deterministic `logHash`.
- `transcripts.md` — human-readable annotated spotlight transcripts.
- `logs/*.jsonl` — replayable raw `core` event logs for spotlight seeds.

### 2. Compare Against Baseline Benchmarks

Run the bundled comparison script (`scripts/compare-evals.mjs`) to diff a candidate run against the latest committed benchmark in `docs/evals/benchmarks.json` (or against any earlier `summary.json`):

```bash
# Compare against latest committed benchmark (v2)
node .claude/skills/playtest-eval/scripts/compare-evals.mjs \
  docs/evals/benchmarks.json \
  .cache/playtest/check/summary.json

# Compare against a specific recorded version (v0, v1, v1.1, v2)
node .claude/skills/playtest-eval/scripts/compare-evals.mjs \
  docs/evals/benchmarks.json \
  .cache/playtest/check/summary.json \
  --version v1.1

# Gate mode: exit non-zero if any dimension < 75 (GREEN) or integrity fails
node .claude/skills/playtest-eval/scripts/compare-evals.mjs \
  docs/evals/benchmarks.json \
  .cache/playtest/candidate/summary.json \
  --fail-on-regression
```

### 3. Interpret the 8-Dimension Rubric & Diagnose Weaknesses

Bands: **GREEN (`≥ 75`)**, **YELLOW (`50–74`)**, **RED (`< 50`)**. Target is **all 8 dimensions in GREEN (`≥ 75`)**, ideally `≥ 85`.

| Dimension | What It Tests | First Place to Inspect When Low |
|---|---|---|
| **1. Skill Separation** (`skill-separation`) | `scholar` vs human-proxy noise (`±90/±210/±420`) vs `random` win gradient + combat stance separation. | Check `expedition::random` win% and `guardian-gauntlet-tight::blind_fighter`. If `random` wins, inspect topology shortcuts or free-clue leaks. |
| **2. Survival Tension** (`lucidity-tension`) | `reader-mid` median `minLucidity` (target `35–65%` of max, i.e., `8–16 / 24` on `expedition`) + true Lucidity death rate for `random`. | Read `trajectory.minLucidity` and `lucidityLost` vs `lucidityHealed`. Remember terminal Lucidity hides healing! |
| **3. Anti-Bypass** (`strategic-tradeoffs`) | `shrine_rusher`, `walker_only`, `blind_fighter` on `expedition` + 2-clue `core.fork` counterfactuals. | Check `transcripts.md` for fastest wins; verify Index gating (`cluesFound`, trial count) and Room-0 fixture layout. |
| **4. Mechanic Engagement** (`mechanic-engagement`) | Natural per-expedition usage of all 7 systems (Wayshrines, Guardians, Puzzles, Braziers, Mirrors, Shifts, Paradoxes) + `roomsVisited`. | Check `rubric.dimensions[3].metrics.expeditionArchetypeMeans`; verify runs aren't ending in ≤ 4 rooms or skipping subsystems. |
| **5. Pacing & Action-to-Meaning** (`pacing-agency`) | `speak%` (target `≥ 30%`) vs `navTax%` (`step + turn ≤ 65%`), `p50` decisions (`45–120`), and `p50` words spoken (`15–40`). | Check `step%`, `turn%`, `examine%` breakdown on `expedition` and `escher-labyrinth`. Look for dead approach steps or duplicate `examine` + `speak` turns. |
| **6. Decision Tension** (`decision-tension`) | `closeCallPct` on `speak` turns (`25–70%`) and Tier II/III spoken card share (`≥ 30%`). | Check `decisionTension` and `tierSpoken`. If Tier I dominates, cards aren't upgrading early enough or runs end too fast. |
| **7. Surface Calibration** (`surface-calibration`) | 7-card hypergeometric hand hit rates for `highSim`/`midSim`/`antiSim`/`paradoxSim`, zero-hit passages, cross-book spread. | Inspect `projects/library-district/ruleset.yaml` similarity tables and `summary.surface` per-book hit rates. |
| **8. Fairness & Escher Integrity** (`fairness-integrity`) | `0` violations/drift, `< 5%` skilled timeouts, `p90/p50 ≤ 2.2`, `escher-labyrinth` win% & backtrack%. | Check `escher-labyrinth` transcripts for pillar oscillation (`novelBonus` balance) or excessive shift-vertigo lethality. |

### 4. Inspect Transcripts Before Tuning

Never tune from aggregate averages alone. Read `.cache/playtest/<run>/transcripts.md` (or dump a specific seed's log from `.cache/playtest/<run>/logs/`) to see exact turn-by-turn decisions, semantic similarities, Lucidity deltas, and shift timings.

### 5. Sync UI, Rebuild, and Verify Tests

Whenever a rule change affects player-visible mechanics (targeting reach, seal conditions, Lucidity costs, fixture states):
1. Grep `engine/interface/crawler.js` for affected state fields (`featureAhead`, `isGateSealed`, `buildChronicleEntry`, HUD plaques) and sync them.
2. Rebuild and run the full test suite:
   ```bash
   npm run build -- projects/library-district --page && npm test
   ```
3. Confirm `projects/library-district/index.html` builds cleanly and all tests pass (`43/43`).

### 6. Record a Verified Milestone in `docs/evals/`

After a full **30-seed** verified run that you intend to keep:
1. Update `docs/evals/benchmarks.json` by appending the new run entry and advancing `latestVersion`.
2. Update `docs/evals/library-district-benchmarks.md` (run ledger, 8-dimension progression table, pacing deltas, and scenario matrix) and `docs/evals/README.md` (at-a-glance table).
3. Record any new methodology lessons or pitfalls in `docs/evals/process.md`, and update `projects/library-district/playtest/findings.md` if design findings changed.
