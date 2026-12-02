# Gameplay Evaluations & Benchmarks

This directory records the deterministic gameplay benchmarks, rubric scorecards, test-run results, and design-iteration methodology for projects built on the Semantic Dungeon Crawler engine (`rpg-core`).

## Contents

| File | Purpose |
|---|---|
| [`library-district-benchmarks.md`](library-district-benchmarks.md) | Full recorded benchmark progression (**v0 → v1 → v1.1 → v2**), 30-seed (1,800-match) scenario matrix, pacing & action-to-meaning metrics, `core.fork` counterfactuals, MiniLM surface calibration, and unit-test verification results. |
| [`process.md`](process.md) | Notes on the playtest & game-design iteration loop: player-model design, fast vs. full validation cadence, debugging pitfalls, and how to extend the harness for new rulesets or mechanics. |
| [`benchmarks.json`](benchmarks.json) | Machine-readable snapshot of the verified 30-seed runs (`v0`, `v1`, `v1.1`, `v2`) used for automated before/after regression comparisons. |

## Related Harness & Skill Files

- **Playtest Harness & Rubric**:
  - [`projects/library-district/playtest/run.mjs`](../../projects/library-district/playtest/run.mjs) — runs the 8-scenario × multi-driver verified batch suite, surface calibration, `core.fork` counterfactuals, and spotlight transcript extraction.
  - [`projects/library-district/playtest/rubric.mjs`](../../projects/library-district/playtest/rubric.mjs) & [`rubric.md`](../../projects/library-district/playtest/rubric.md) — 8-dimension Gameplay Evaluation Rubric (`0–100`, Green `≥ 75`, Yellow `50–74`, Red `< 50`).
  - [`projects/library-district/playtest/findings.md`](../../projects/library-district/playtest/findings.md) — narrative design findings and spotlight transcripts.
- **Generic Engine Analysis Modules** (ruleset-agnostic):
  - [`engine/sim.mjs`](../../engine/sim.mjs) — `playVerified`, `simulateBatch`, `noisySeat`, `perturbedSeat`, `instrumentSeat`, `describeDistribution`.
  - [`engine/analyze.mjs`](../../engine/analyze.mjs) — `traceLog`, `forkCounterfactual`, `summarizeDecisionTension`, `analyzeSurface`.
- **Reusable Agent Skill**:
  - [`.claude/skills/playtest-eval/SKILL.md`](../../.claude/skills/playtest-eval/SKILL.md) — end-to-end procedure and comparison script ([`compare-evals.mjs`](../../.claude/skills/playtest-eval/scripts/compare-evals.mjs)) for running, scoring, and diffing playtest evaluations.

## At a Glance — Library District Benchmark Progression (30 Seeds, 1,800 Matches Each)

| Version | Overall | 1. Skill | 2. Lucidity | 3. Anti-Bypass | 4. Engagement | 5. Pacing | 6. Tension | 7. Surface | 8. Fairness | Key Milestone |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **v0** (PR #213) | **62** (YELLOW) | 45 | 5 | 11 | 66 | 77 | 100 | 96 | 95 | Initial baseline; exposed wraparound Index, Room-0 Wayshrine bypass, and zero Lucidity stakes. |
| **v1** | **89** (GREEN) | 98 | 58 | 100 | 91 | 75 | 100 | 97 | 92 | P1–P5 first pass (layered topology, Index gating, Bonfire Braziers, tightened `midSim`/`antiSim`); `-1` shift drain still too gentle (`minLuc p50 = 22/24`). |
| **v1.1** | **95** (GREEN) | 100 | 100 | 100 | 92 | 80 | 100 | 97 | 87 | Shift Vertigo `-2`, Guardian's Toll `-2`, `novelBonus ±24`; all 8 dimensions enter GREEN (`80–100`). |
| **v2** (current) | **97** (GREEN) | **100** | **100** | **100** | **95** | **97** | **100** | **97** | **90** | P6 pacing pass: 2-Tile Acoustic Reach, Foyer Entry `(3,4)`, 2-Trial Mastery; `speak` `25.2% → 36.4%`, `navTax` `68.5% → 60.2%`, all 8 dims `90–100`. |

## Quick Commands

```bash
# Fast iteration check (10 seeds = 600 verified matches, ~2.5 min)
node projects/library-district/playtest/run.mjs --seeds 10 --out .cache/playtest/check

# Full benchmark verification (30 seeds = 1,800 verified matches + 60 forks, ~7.5 min)
node projects/library-district/playtest/run.mjs --seeds 30 --out .cache/playtest/candidate

# Compare a candidate run against the latest committed benchmark (v2)
node .claude/skills/playtest-eval/scripts/compare-evals.mjs docs/evals/benchmarks.json .cache/playtest/candidate/summary.json

# Rebuild single-file page and run full test gate (43/43 tests)
npm run build -- projects/library-district --page && npm test
```
