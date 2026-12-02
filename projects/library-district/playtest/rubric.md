# Gameplay Evaluation Rubric — The Library District

This rubric defines **8 quantitative and qualitative dimensions** for critically evaluating *The Library District* (`sdc-crawler`) across deterministic `core` playtest sets. Each dimension is scored `0–100` by [`rubric.mjs`](rubric.mjs) directly from `summary.json` produced by [`run.mjs`](run.mjs), with explicit **Green (`≥ 75`)**, **Yellow (`50–74`)**, and **Red (`< 50`)** bands.

The goal is **falsifiable game-design iteration**: every ruleset, threshold, layout, or economy change is re-run on the exact same seeds and drivers and compared dimension-by-dimension against this rubric.

---

## Player Models Used by the Rubric

To separate *mechanical exploitability* from *human semantic feel*, every playtest set spans four classes of deterministic `core` drivers (all strictly bound by `visible:` hidden-information enforcement):

| Tier | Drivers | Purpose |
|---|---|---|
| **Semantic Oracles** (ceiling) | `scholar`, `wayfarer`, `iconoclast` | Exact-distance `UtilitySeat` archetypes representing ideal semantic reading across 3 distinct playstyles. |
| **Human-Proxy Readers** | `reader-sharp` (`±90`), `reader-mid` (`±210`), `reader-fuzzy` (`±420`) | Deterministic [`perturbedSeat`](../../../engine/sim.mjs) wrappers adding zero-mean triangular score noise *only* within `speak` card selection — modeling human prose judgment without broken movement. |
| **Ablation / Exploit Probes** | `shrine_rusher`, `walker_only`, `blind_fighter` | Stress-test whether Wayshrines trivially bypass the dungeon, whether skipping every core system still wins, and how lethal stance-blind combat actually is. |
| **Floor Baseline** | `random` (`core.RandomSeat`) | Blind play over legal gated options; establishes the luck floor. |

---

## The 8 Evaluation Dimensions

### 1. Skill Separation & Semantic Mastery (`skill-separation`)
*Does understanding prose meaning actually determine success?*
- **Primary Metrics**:
  - Flagship `expedition` win rates and `p50` decisions across `random` → `reader-fuzzy` → `reader-mid` → `reader-sharp` → `scholar`.
  - Combat stance separation in `guardian-gauntlet-tight` (`scholar` vs `reader-mid` vs `blind_fighter`).
- **Targets**:
  - **Green**: `random` wins `≤ 15%` of `expedition` runs; `scholar` wins `≥ 85%`; monotonic win/efficiency gradient across human-proxy noise tiers; combat stance separation `≥ 75 pts`.
  - **Yellow**: `random` wins `16–30%` or gradient collapses on exploration despite holding in arenas.
  - **Red**: `random` wins `> 30%` of flagship expeditions (winning by wandering undermines semantic mastery).

### 2. Survival Tension & Lucidity Economy (`lucidity-tension`)
*Does Lucidity create real stakes, near-death drama, and meaningful healing decisions?*
- **Primary Metrics**:
  - `minLucidity` (`p50` and `p10`) extracted via linear `core.apply` log folding (not just terminal Lucidity, which masks healing).
  - True Lucidity death rate (`result == "lost"`, excluding `maxDecisions` timeouts) for `random`, `reader-mid`, `blind_fighter`, and `expedition-tight`.
  - Total Lucidity lost vs. total Lucidity healed per run.
- **Targets**:
  - **Green**: Winning `reader-mid` runs dip to `35–65%` of `lucidityMax` (`8–16 / 24` on `expedition`), and careless/random play suffers `≥ 25%` true Lucidity deaths.
  - **Yellow**: Occasional dips (`17–19 / 24`) or low lethality (`10–24%` true deaths).
  - **Red**: Median `minLucidity ≥ 20 / 24` (effectively untouched health bar) and `< 10%` true deaths for `random`.

### 3. Anti-Bypass & Strategic Trade-offs (`strategic-tradeoffs`)
*Are different playstyles viable with real trade-offs, or does one trivial shortcut dominate?*
- **Primary Metrics**:
  - `shrine_rusher` win rate, `p50` decisions, `roomsVisited`, and `guardians` on `expedition`.
  - `walker_only` win rate and `p50` decisions when completely ignoring Wayshrines, Guardians, Braziers, and Mirrors.
  - `core.fork` counterfactual deltas at the 2-clue mark (`scholar` vs `shrine_rusher` vs `walker_only` vs `iconoclast` from the exact same game state).
- **Targets**:
  - **Green**: Neither `shrine_rusher` nor `walker_only` trivially sweeps `expedition` (`≥ 85%` win in `≤ 35` decisions or skipping the core loop); clear speed/safety/resource trade-offs across `scholar`, `wayfarer`, and `iconoclast`.
  - **Yellow**: One shortcut is strong (`60–84%`) or slightly faster without dominating.
  - **Red**: Both a fast Wayshrine rush (`≥ 85%`, `p50 ≤ 35`) and/or a zero-mechanic walk (`≥ 85%`) bypass the dungeon cleanly.

### 4. Mechanic Engagement on Flagship Expedition (`mechanic-engagement`)
*Are all 7 major systems genuinely exercised in normal runs, or only in bespoke test arenas?*
- **Primary Metrics**:
  - Average per-expedition usage across `scholar`, `wayfarer`, and `iconoclast` of all 7 core systems: **Wayshrines**, **Guardians**, **Puzzles** (Scales/Lecterns/Gargoyles), **Braziers**, **Mirrors**, **Escher Shifts**, and **Paradox Surges**, plus `roomsVisited` and `discoveryMode` breakdown (`wayshrine_warp` vs `walk_3clues` vs `walk_unsealed`).
- **Targets**:
  - **Green**: `≥ 6 / 7` systems register meaningful natural usage during `expedition`, with `≥ 5` rooms visited on average.
  - **Yellow**: `4–5 / 7` systems active; several subsystems rarely seen outside micro-scenarios.
  - **Red**: `< 4 / 7` systems active, or runs end in `≤ 3` rooms before the city opens up.

### 5. Pacing & Action-to-Meaning Ratio (`pacing-agency`)
*Are players spending their time making semantic choices (`speak`), or paying a spatial navigation tax (`step`/`turn`)?*
- **Primary Metrics**:
  - Intent share (`speak%` vs `step% + turn%` navigation tax) on `expedition` and `escher-labyrinth`.
  - Run length (`p50` decisions and `p50` words spoken).
- **Targets**:
  - **Green**: `speak ≥ 30%` of decisions (`navTax ≤ 65%`), with flagship expeditions lasting `45–120` decisions (`15–40` spoken words).
  - **Yellow**: `speak` in `20–29%` or runs slightly too short (`< 45` decisions / `< 12` words) or too long (`> 120`).
  - **Red**: `navTax > 75%` ("walking/turning simulator") or `< 10` words spoken across a full run.

### 6. Decision Tension & Card Progression (`decision-tension`)
*Do `speak` turns present interesting, non-trivial card choices, and do Tier II/III card upgrades matter?*
- **Primary Metrics**:
  - Top-1 minus top-2 utility score margin (`sameIntentMargin`) and `closeCallPct` (fraction of `speak` turns within 40 utility points) via [`instrumentSeat`](../../../engine/sim.mjs).
  - Spoken card tier breakdown (`word.spoken` signals: Tier I Cantrip vs Tier II Found vs Tier III Illuminated).
  - Calibrated oracle-agreement % for `reader-sharp`, `reader-mid`, `reader-fuzzy`.
- **Targets**:
  - **Green**: `25–70%` of `speak` turns are close calls; Tier II/III cards account for `≥ 30%` of spoken words (meaning rewards and forging meaningfully shape later turns).
  - **Yellow**: `15–24%` close calls or Tier II/III usage in `15–29%`.
  - **Red**: Trivially obvious single-card hands (`< 15%` close calls) or Tier I Cantrips dominate (`> 85%`) because runs end before upgraded cards pay off.

### 7. Semantic Surface & Threshold Calibration (`surface-calibration`)
*Are `highSim (165)`, `midSim (55)`, `antiSim (-105)`, and `paradoxSim (-170)` fair and well-calibrated across all 9 books and 405 passages?*
- **Primary Metrics** (via [`analyzeSurface`](../../../engine/analyze.mjs)):
  - Exact hypergeometric probability that a random 7-card hand contains `≥ 1` card clearing each threshold (`p10 / p50 / p90` across all 405 passages).
  - Count of passages with `< 50%` hand hit rate or `0` valid matches on the entire surface.
  - Cross-book spread (max minus min book hand-hit rate) across the 9 source books.
- **Targets**:
  - **Green**: 7-card `p50` hand hit rates for `highSim` and `antiSim` sit in `40–82%` (frequent enough to reward reading, scarce enough to make Forging/Mirrors/Echo Chains valuable); `0` zero-hit passages; cross-book spread `≤ 25 pts`.
  - **Yellow**: Moderate skew (`26–45 pts` book spread) or one threshold overly common (`> 85%`) / overly rare (`< 35%`).
  - **Red**: Dead-end passages with `0` valid hits, or massive cross-book bias (`> 45 pts`) making some wings structurally unfair.

### 8. Seed Fairness, Tail Variance & Escher Integrity (`fairness-integrity`)
*Are runs free of soft-locks, invariant bugs, and extreme RNG slogs?*
- **Primary Metrics**:
  - `match.violations()` count and `core.fold(log) == match.state` replay agreement (hard gate: must be `0` failures).
  - Skilled timeout rate (`limit%`) and tail ratio (`p90 / p50` decisions) on `expedition`.
  - Backtrack step ratio and `escher-labyrinth` win rate vs `random`.
- **Targets**:
  - **Green**: `0` violations/replay drift; `< 5%` skilled timeouts; `p90 / p50 ≤ 2.2`; `escher-labyrinth` reliably solvable by `scholar` (`≥ 85%`) with low random luck (`≤ 20%`).
  - **Yellow**: `p90 / p50` in `2.3–3.2` or occasional navigation oscillation.
  - **Red**: Any invariant violation, `≥ 10%` skilled timeouts, or `escher-labyrinth` soft-locks / high oscillation.

---

## How to Re-Run & Compare Iterations

```bash
# Generate baseline playtest dataset, transcripts, and rubric scorecard
node projects/library-district/playtest/run.mjs --seeds 40

# Outputs written to .cache/playtest/library-district/:
#   summary.json     — full metrics, distributions, surface stats, counterfactuals, rubric scores
#   matches.jsonl    — every MatchRecord with deterministic logHash
#   transcripts.md   — annotated human-readable spotlight transcripts
#   logs/*.jsonl     — raw replayable core event logs for spotlight runs
```
