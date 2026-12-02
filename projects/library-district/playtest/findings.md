# Baseline Playtest Findings (v0) — The Library District

- **Dataset**: **1,800 verified `core` matches** across 8 scenarios × 6–10 drivers (30 seeds each) + **60 `core.fork` counterfactual probes** (20 seeds × 3 branches) + **405-passage MiniLM surface calibration**.
- **Integrity**: **0 `RuleError`s**, **0 invariant violations (`match.violations()`)**, **100% `core.fold(log) == match.state`** replay determinism across all 1,860 runs.
- **Reproduce**: `node projects/library-district/playtest/run.mjs --seeds 30`
- **Rubric Definition**: [`rubric.md`](rubric.md) / [`rubric.mjs`](rubric.mjs)

---

## 1. Executive Rubric Scorecard — `62 / 100 (YELLOW)`

| Dimension | Score | Band | Key Signal |
|---|---:|---|---|
| **1. Skill Separation & Semantic Mastery** | **45** | **RED** | `random` wins **60.0%** of flagship `expedition` (and **40.0%** of `expedition-tight`), masking strong arena separation (`guardian-gauntlet-tight`: `scholar` 100% vs `blind_fighter` 23.3%). |
| **2. Survival Tension & Lucidity Economy** | **5** | **RED** | Median `minLucidity` on `expedition` is **24 / 24** for `scholar`, `wayfarer`, `reader-sharp`, `reader-mid`, `reader-fuzzy`, `shrine_rusher`, and `walker_only`; `random` suffers **0% true Lucidity deaths** (`0/30`). |
| **3. Anti-Bypass & Strategic Trade-offs** | **11** | **RED** | `shrine_rusher` wins **100%** in `p50 = 25` decisions (0 guardians, 0 puzzles, 0 forges, 0 mirrors); `walker_only` wins **100%** in `p50 = 46` decisions speaking only **1.5 words** on average. |
| **4. Mechanic Engagement on Flagship Expedition** | **66** | **YELLOW** | Runs finish in `4.1–5.0` rooms (`p50 = 27–31` decisions), leaving Mirrors (`0.2/run`), Paradoxes (`0.4/run`), Braziers (`0.4/run`), and Guardians (`0.5/run`) barely touched in normal runs. |
| **5. Pacing & Action-to-Meaning Ratio** | **77** | **GREEN** | `speak` is **29.9%** of `scholar` decisions (`63.0%` spatial `step`/`turn` overhead; **78.2%** in `escher-labyrinth`), but median runs last only **29 decisions (7 spoken words)**. |
| **6. Decision Tension & Card Progression** | **100** | **GREEN** | **42.2%** of `scholar` `speak` turns are close calls (`p50` top-2 margin `57`); Tier II/III cards account for **68.6%** of spoken words (`44.4%` Tier II, `24.2%` Tier III). |
| **7. Semantic Surface & Threshold Calibration** | **96** | **GREEN** | Remarkably balanced across all 9 books (`highSim` 7-card hand hit `53.9%`, cross-book spread only `9.2 pts`; `0` dead-end passages). Slight loosening on `midSim` (`91.9%`) and `antiSim` (`82.7%`). |
| **8. Seed Fairness, Tail Variance & Escher Integrity** | **95** | **GREEN** | **0%** skilled timeouts on `expedition`, **2.8%** backtrack steps, `100%` `escher-labyrinth` solve rate (`p90/p50 = 2.4×`). |

**Headline Takeaway**: The underlying semantic substrate (72-dim MiniLM surface, 4-stance Guardian combat, puzzle scoring, card tiers, and `core` determinism) is **structurally strong** (Dimensions 6–8 score **95–100**). However, the **macro dungeon loop** has three severe structural leaks (Dimensions 1–3 score **5–45**) that let both exploit bots and blind random play finish flagship expeditions without engaging combat, Lucidity risk, or half the city’s fixtures.

---

## 2. Full Playtest Results

### 2.1 Flagship `expedition` (30 seeds, Lucidity 24, `shiftThreshold: 7`, `maxDecisions: 400`)

| Driver | Win% | Loss% | Lim% | Decisions `p10/p50/p90` | Rooms | Words | Clues | Guards | Puzzles | Shrines | Forges | Mirrors | Shifts | Paradox | `minLuc` `p10/p50` | `Lost/Heal` | Discovery Mode (`warp / 3clue / unseal`) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `scholar` | 100 | 0 | 0 | `13 / 29 / 71` | 4.1 | 10.7 | 4.9 | 0.6 | 1.0 | 2.5 | 1.3 | 0.3 | 1.7 | 0.2 | `20 / 24` | `0.8 / 0.6` | `27 / 3 / 0` |
| `wayfarer` | 100 | 0 | 0 | `11 / 31 / 61` | 5.0 | 11.0 | 5.7 | 0.0 | 1.7 | 3.4 | 0.0 | 0.0 | 3.2 | 0.3 | `24 / 24` | `0.0 / 0.0` | `29 / 1 / 0` |
| `iconoclast` | 100 | 0 | 0 | `18 / 27 / 65` | 4.4 | 8.2 | 4.2 | 0.8 | 1.6 | 1.8 | 0.0 | 0.3 | 4.9 | 0.6 | `18 / 20` | `4.5 / 2.7` | `25 / 4 / 1` |
| `reader-sharp` | 100 | 0 | 0 | `20 / 37 / 88` | 5.1 | 14.4 | 6.4 | 0.9 | 1.6 | 3.7 | 1.5 | 0.8 | 2.6 | 0.5 | `18 / 24` | `1.4 / 0.9` | `23 / 7 / 0` |
| `reader-mid` | 100 | 0 | 0 | `21 / 40 / 87` | 5.4 | 15.5 | 6.3 | 0.8 | 1.8 | 4.5 | 1.7 | 0.9 | 2.7 | 0.6 | `20 / 24` | `0.9 / 0.7` | `24 / 6 / 0` |
| `reader-fuzzy` | 100 | 0 | 0 | `19 / 42 / 96` | 5.5 | 15.6 | 6.5 | 0.6 | 1.8 | 4.4 | 1.8 | 0.7 | 2.8 | 0.6 | `20 / 24` | `1.1 / 0.9` | `24 / 6 / 0` |
| `shrine_rusher` | 100 | 0 | 0 | `14 / 25 / 85` | 5.6 | 3.8 | 2.8 | 0.0 | 0.0 | 2.6 | 0.0 | 0.0 | 4.1 | 0.0 | `24 / 24` | `0.0 / 0.0` | `18 / 11 / 1` |
| `walker_only` | 100 | 0 | 0 | `20 / 46 / 118` | 7.9 | 1.5 | 4.2 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 7.7 | 0.0 | `24 / 24` | `0.0 / 0.0` | `0 / 29 / 1` |
| `blind_fighter` | 86.7 | 13.3 | 0 | `30 / 79 / 122` | 6.4 | 19.9 | 7.3 | 2.8 | 3.8 | 0.0 | 0.0 | 0.0 | 8.4 | 1.0 | `0 / 14` | `15.4 / 8.5` | `0 / 25 / 1` |
| `random` | **60.0** | **0.0** | 40.0 | `70 / 335 / 400` | 5.1 | 119.6 | 4.4 | 0.5 | 0.6 | 1.7 | 3.0 | 1.4 | 27.1 | 2.3 | `16 / 21` | `4.6 / 4.4` | `9 / 8 / 1` |

### 2.2 Human-Proxy Calibration (`instrumentSeat` vs `scholar` oracle on `speak` turns)

Our deterministic [`perturbedSeat`](../../../engine/sim.mjs) wrappers produce a clean, calibrated human-reading gradient:

| Driver | Noise `spread` | `expedition` Oracle Agreement% | `guardian-gauntlet-tight` Agreement% | `puzzle-vault` Agreement% | `expedition` Mean Regret |
|---|---:|---:|---:|---:|---:|
| `scholar` | 0 | 100.0% | 100.0% | 100.0% | 0.0 |
| `reader-sharp` | ±90 | 75.9% | 72.8% | 76.9% | 7.5 |
| `reader-mid` | ±210 | 61.7% | 63.1% | 67.0% | 20.9 |
| `reader-fuzzy` | ±420 | 46.9% | 53.7% | 53.4% | 52.5 |
| `blind_fighter` | blind | 17.1% | 8.4% | — | 211.3 |

*Notable*: Dropping semantic reading accuracy from `100%` (`scholar`) all the way down to `46.9%` (`reader-fuzzy`) only increases median expedition length from `29` → `42` decisions and never causes a single loss (`100%` win, `minLucidity p50 = 24/24`). Even in `expedition-tight` (Lucidity 14, cap 200), `reader-fuzzy` still wins **100%** with `minLucidity p50 = 14/14`.

### 2.3 Stress & Focused Scenarios Summary (30 seeds each)

| Scenario | `scholar` | `wayfarer` | `iconoclast` | `reader-mid` | `reader-fuzzy` | `shrine_rusher` | `walker_only` | `blind_fighter` | `random` |
|---|---|---|---|---|---|---|---|---|---|
| `expedition-volatile` (Luc 14, shift 4) | 100% (26) | 100% (27) | 100% (26) | 100% (40) | — | 100% (24) | 100% (60) | — | 46.7% (3.3% loss) |
| `expedition-tight` (Luc 14, shift 5, cap 200) | 100% (26) | 100% (29) | 100% (25) | 100% (43) | 100% (43) | 100% (24) | 96.7% (69) | 56.7% (43.3% loss) | 40.0% (3.3% loss) |
| `wayshrine-triangulation` | 100% (22) | 100% (19) | 100% (22) | 100% (21) | — | 96.7% (14) | — | — | 26.7% (0% loss) |
| `escher-labyrinth` (layouts 2/4/6/7, shift 3) | 100% (40) | 93.3% (34) | 100% (31) | 100% (48) | — | — | **100% (27)** | — | 23.3% (0% loss) |
| `guardian-gauntlet` (Luc 24 + Braziers) | 100% (59) | — | 100% (40) | 100% (57) | 100% (53) | — | — | 66.7% (33.3% loss) | 0% (100% lim) |
| `guardian-gauntlet-tight` (Luc 14, no Braziers) | 100% (43) | — | 100% (40) | 100% (45) | 100% (45) | — | — | **23.3% (76.7% loss)** | 0% (100% lim) |
| `puzzle-vault` | 100% (25) | 100% (21) | 100% (23) | 100% (25) | 100% (26) | — | — | — | 0% (100% lim) |

*(Numbers in parentheses are `p50` decisions unless labeled otherwise.)*

### 2.4 `core.fork` Counterfactual Probes (20 `expedition` seeds forked at 2 Clues)

Forking `scholar`'s exact mid-match state the moment Clue #2 is acquired confirms that **every downstream strategy wins 100%**, with the only difference being speed and room count:

| Branch from 2-Clue Fork | Win% | Mean Decisions | Mean Rooms Visited |
|---|---:|---:|---:|
| `scholar` (baseline) | 100% | 35.5 | 4.1 |
| `iconoclast` | 100% | 39.5 | 4.3 |
| `shrine_rusher` | 100% | 45.3 | 5.5 |
| `walker_only` (0 Wayshrines, 0 combat) | 100% | 69.9 | 8.8 |

---

## 3. Critical Design Findings & Root Causes

### Finding 1 (Critical): The Wraparound Lattice Places "Deep" Rooms 9 & 11 Right Next to Spawn Room 0
- **Evidence**: `random` wins **60%** of `expedition` runs (`p10 = 70` decisions), `iconoclast` wins seed 1 in **14 decisions** without ever leaving Room 0 until stepping West into The Index (`R9`), and `walker_only` wins seed 13 in **20 decisions**!
- **Root Cause** ([`engine/rulesets/crawler/ruleset.yaml`](../../../engine/rulesets/crawler/ruleset.yaml#L387-L404)):
  - `setupWorld` selects `indexRoom` from `r.idx >= 6` (intending a deep room).
  - Immediately afterward, it connects the 12 rooms with modular wraparound:
    - `r.sExit: "(i + n - 1) % n"` → Room 0’s South Arch connects **directly to Room 11** (1 step behind spawn `(3,5)`!).
    - `r.wExit: "(i + n - 3) % n"` → Room 0’s West Arch connects **directly to Room 9**!
  - Whenever Room 9 or Room 11 is selected as The Index (~1/3 of all seeds), "the deepest chamber of the city" is literally adjacent to the starting alley.

### Finding 2 (Critical): The Room-0 Instant-Win Wayshrine Pipeline
- **Evidence**:
  - `scholar` enters The Index via `wayshrine_warp` in **27 / 30 (90%)** of runs (`wayfarer` **29 / 30**, `iconoclast` **25 / 30**), with `p10 = 11–13` decisions and `p50 = 27–31` decisions.
  - `shrine_rusher` wins **100%** in `p50 = 25` decisions with **0 guardians, 0 puzzles, 0 braziers, 0 mirrors, 24/24 Lucidity**.
- **Root Cause** (three compounding rules in [`engine/rulesets/crawler/ruleset.yaml`](../../../engine/rulesets/crawler/ruleset.yaml)):
  1. **Room 0 hands out 2 free clues + a Wayshrine immediately** ([L406-L424](../../../engine/rulesets/crawler/ruleset.yaml#L406-L424), [L969-L984](../../../engine/rulesets/crawler/ruleset.yaml#L969-L984)): Room 0 has a free `examine` Bookshelf clue, a Street that grants a free ambient clue on first `highSim` attunement, AND a Wayshrine at `(2,4)`.
  2. **Wayshrine Index-unlock threshold is too low** ([L622](../../../engine/rulesets/crawler/ruleset.yaml#L622)): `canUnlockIndex` triggers on only `cluesFound.size() >= 2` **or** `card.tier >= 2 && idxSim >= 165`.
  3. **Bookshelf stack-shaking prints an Index Key in Room 0** ([L917-L930](../../../engine/rulesets/crawler/ruleset.yaml#L917-L930)): Speaking an opposite card to Room 0's Bookshelf spawns a **Tier-3 card from `pickNear(game.indexThesis, 0, 18)`**, which immediately satisfies `card.tier >= 2 && idxSim >= 165` on Room 0's Wayshrine — bypassing even the 2-clue check!
  4. **Zero climax upon arrival** ([L309-L316](../../../engine/rulesets/crawler/ruleset.yaml#L309-L316), [L1225-L1232](../../../engine/rulesets/crawler/ruleset.yaml#L1225-L1232)): `enterRoom` sets `game.indexFound: true` on entry, making `conclude` immediately legal without ever speaking to `index_gate` (`index:commune`) or passing a final semantic synthesis trial.

### Finding 3 (Critical): Near-Zero Survival Tension & Broken Lucidity Economy (`5/100 RED`)
- **Evidence**:
  - Median `minLucidity` on `expedition` is **24/24** for 7 of 10 drivers (including `reader-fuzzy`!). Even on `expedition-tight` (`lucidityMax: 14`), `scholar`, `wayfarer`, `reader-sharp`, `reader-mid`, `reader-fuzzy`, `shrine_rusher`, and `walker_only` all have median `minLucidity = 14/14`.
  - `scholar` loses an average of only **0.8 Lucidity** over a whole expedition. `random` dies **0/30 times** on `expedition` and only **1/30 times** on `expedition-volatile` and `expedition-tight`.
  - Meanwhile, **combat *does* have teeth when forced**: in `guardian-gauntlet-tight` (no Braziers, Lucidity 14), `blind_fighter` dies **76.7%** of the time while `scholar` and `reader-mid` win **100%** (dipping to median `minLucidity = 10/14`).
- **Root Cause**:
  - **Only Guardians can kill you**: `bookshelf:shake_stacks` floors at `max(1, game.lucidity - 2)` ([L925](../../../engine/rulesets/crawler/ruleset.yaml#L925)), failed `scales` / `lectern` / `street:whisper` / `street:fracture` / Escher Shifts / room crossings cost **0 Lucidity**, and Guardians standing at `(3,2)` can simply be walked around on a 7×7 grid!
  - Simultaneously, **7 different actions heal Lucidity** (`brazier` +2/+3, `scales` +3, `lectern` +4, `gargoyle` laugh +2, `street:attune` +2, `guardian` clear +1/+3, `paradox` +2). Without ambient attrition or failed-speak costs, healing Braziers are rarely needed (`0.4/run`).

### Finding 4 (Major): Core Systems Are Bypassable (`walker_only` Sweeps Everything)
- **Evidence**:
  - `walker_only` (0 Wayshrines, 0 Guardians, 0 Puzzles, 0 Braziers, 0 Mirrors, 0 Paradoxes, avg **1.5 spoken words/run**) wins **100%** of `expedition`, **100%** of `expedition-volatile`, **96.7%** of `expedition-tight`, and **100%** of `escher-labyrinth` (beating `scholar` 27 vs 40 decisions!).
  - Across `scholar`, `wayfarer`, and `iconoclast` on flagship `expedition`, Mirrors average **0.2/run**, Paradoxes **0.4/run**, Braziers **0.4/run**, and Guardians **0.5/run**.
- **Root Cause**:
  - Free clues are too abundant (`examine` on bookshelves + first-time `street:attune`), and `step.gate` automatically unlocks the sealed Index arch at `cluesFound.size() >= 3` ([L1028](../../../engine/rulesets/crawler/ruleset.yaml#L1028)) without requiring Guardian defeat, puzzle mastery, or semantic speech at the gate.
  - Because runs end in ~4.5 rooms, players rarely accumulate enough tension or combat encounters for Mirrors (for crafting antithesis blades), Braziers (for healing/forging), or Echo Chain → Paradox Surges to pay off.

### Finding 5 (Moderate): Spatial Overhead in Shifting Rooms (`escher-labyrinth` = 78.2% Nav Tax)
- **Evidence**:
  - On `expedition`, `step` (39.8%) + `turn` (23.2%) = **63.0%** of `scholar`'s decisions (`speak` = 29.9%, `p50` = only **7 words spoken**).
  - In `escher-labyrinth` (layouts 2, 4, 6, 7), navigation overhead rises to **78.2%**, and `walker_only` beats `scholar` because stopping to interact with fixtures costs extra turns/steps without accelerating the win.
  - `wayfarer` also hits **6.7% timeouts** in `escher-labyrinth` (`p90 = 107` decisions) when shifting stone slabs temporarily redirect local utility pathing.

### Finding 6 (Positive — Protect This!): Semantic Surface Calibration & Combat Core Are Excellent
- **Surface Balance (`96/100 GREEN`)**: Across all `405 × 404 / 2 = 81,810` passage pairs on the 72-dim MiniLM surface (`p10 = -158`, `p50 = -15`, `p90 = +169`):

| Source Book | Wing | Within Mean | Cross Mean | `highSim` (≥165) 7-Card Hand% | `midSim` (≥55) 7-Card Hand% | `antiSim` (≤-105) 7-Card Hand% | `paradoxSim` (≤-170) 7-Card Hand% |
|---|---|---:|---:|---:|---:|---:|---:|
| *The Kybalion* | Arcana | +86.5 | -14.7 | 51.2% | 91.1% | 81.9% | 42.3% |
| *House on the Borderland* | Arcana | +135.9 | -18.4 | 60.4% | 91.9% | 85.8% | 51.1% |
| *The King in Yellow* | Arcana | +37.1 | -7.1 | 54.0% | 91.0% | 82.3% | 45.0% |
| *Curious Myths* | Folklore | +20.0 | -5.5 | 51.8% | 91.9% | 81.9% | 44.7% |
| *Celtic Fairy Tales* | Folklore | +74.1 | -11.8 | 54.1% | 91.6% | 82.6% | 45.5% |
| *Blake* | Poetry | +29.2 | -5.7 | 52.2% | 92.2% | 81.1% | 42.6% |
| *Coleridge* | Poetry | +35.6 | -6.2 | 54.8% | 91.7% | 82.8% | 44.3% |
| *Hydriotaphia* | Metaphysics | +47.6 | -8.7 | 53.3% | 91.8% | 82.4% | 45.6% |
| *Flatland* | Metaphysics | +29.6 | -7.1 | 53.5% | 91.6% | 82.2% | 45.2% |
| **Global (`p10 / p50 / p90`)** | **All 405** | — | — | **`43.1 / 53.9 / 64.4%`** | **`89.4 / 91.9 / 93.7%`** | **`76.5 / 82.7 / 88.1%`** | **`33.9 / 45.2 / 55.7%`** |

- **Zero dead-end passages** across every threshold. Only minor tuning opportunity: `midSim >= 55` (`91.9%` hand hit) and `antiSim <= -105` (`82.7%` hand hit) are slightly generous for a 7-card hand; nudging `midSim` → `85` and `antiSim` → `-130` would make Mirrors (inverting a card into an antithesis blade) and Braziers (midpoint forging) noticeably more valuable.
- **Hardest outlier passages** (lowest `highSim` 7-card hit rate):
  - `23.4%` — *Hydriotaphia*: `"leprosy awakes not sometimes before forty, the gout and stone often later"`
  - `35.1%` — *The King in Yellow*: `"to the bridge which few may pass came young and old"`
  - `36.3%` — *Blake*: `"the bird a nest, the spider a web, man friendship"`

---

## 4. Spotlight Transcripts (Evidence from `.cache/playtest/library-district/transcripts.md`)

### A. Room-0 Wayshrine Instant-Win (`scholar`, Seed 4, **13 decisions**, 2 rooms visited, `24/24` Lucidity)
```text
 1. speak(slot 6) [dragon] -> street:attune (+21%, CLUE #1!)
 2. step(0) -> R0(3,4)
 3. turn(R) -> R0(3,4)
 4. speak(slot 5) [eternal] -> brazier:forge_illum (+18%, chain 1)
 5. step(2) -> R0(3,3)
 6. turn(L) -> R0(3,3)
 7. examine @ R0(3,3) -> CLUE #2: [upward]
 8. speak(slot 5) [eternal] -> bookshelf:pull_found (+23%, chain 2)
 9. step(2) -> R0(2,3)
10. turn(R) @ R0(2,3)
11. turn(R) @ R0(2,3)
12. speak(slot 1) [bridge] -> index:found (+21%, chain 3) *** FOUND THE INDEX ***
13. conclude -> win (Luc 24/24)
```

### B. Wraparound Adjacency + Bookshelf-Shake Exploit (`iconoclast`, Seed 1, **14 decisions**, `24/24` Lucidity)
```text
 1. step(0) -> R0(3,4)
 2. step(0) -> R0(3,3)
 3. speak(slot 0) [heed] -> bookshelf:shake_stacks (-12%, Luc 22/24, spawns Tier-3 Index card!) [SHIFT!]
 4. step(2) -> R0(2,3)
 5. step(2) -> R0(1,3)
 6. turn(L) @ R0(1,3)             # Facing West Arch -> leads directly to Room 9 (The Index!)
 ...
11. speak(slot 0) [iron] -> index:unsealed (+23%, Luc 22/24)
12. speak(slot 5) [exceedeth] -> street:fracture (-23%, Luc 24/24) [SHIFT!]
13. step(0) -> R9(5,3) -> entered R9 *** FOUND THE INDEX ***
14. conclude -> win (Luc 24/24)
```

### C. How `random` Stumbles Into Victory (`random`, Seed 15, **70 decisions**, `24/24` Lucidity)
- Spams `street:whisper` / `street:attune` / `street:fracture` around Room 0 for 50 turns without taking a single point of damage.
- On Turn 51, steps South through Room 0's South Arch directly into **Room 11 (The Index)**, wanders for 18 turns, and randomly hits `conclude` on Turn 70 with **24/24 Lucidity**.

---

## 5. Prioritized Design Refinement Roadmap

Test each change **one hypothesis at a time** against `node projects/library-district/playtest/run.mjs --seeds 30` and compare the 8-dimension rubric diff:

| Priority | Proposed Design Refinement | Target Rubric Dimensions | Expected Impact |
|---|---|---|---|
| **P1** | **Fix the City Topology (No Wraparound to Index from Room 0)**: Make `setupWorld` connect a layered depth graph (Ring 0 → Outer Ring 1–4 → Mid Ring 5–8 → Deep Ring 9–11) so `indexRoom` is always graph distance `≥ 3` from Room 0, and remove the Room-0 Wayshrine (or make Wayshrines require visiting a room's district first / limit Room-0 to Threshold fixtures). | #1 Skill Separation, #3 Anti-Bypass, #4 Engagement | Eliminates 13–20 decision Room-0 wins and slashes `random` win rate from 60% toward `<15%`. |
| **P2** | **Add Real Lucidity Attrition & Risk-Reward**: Introduce mild Lucidity pressure so ignoring the dungeon isn't free — e.g., Escher Shifts drain `-1` Lucidity (or discordant/unaligned puzzle/street speaks cost `-1` Lucidity, and entering a room with an undefeated Guardian costs `-2` Lucidity when slipping past). Rebalance healing so Braziers (`+3/+4`) become genuinely strategic lifelines. | #2 Survival Tension (5→75+), #1 Skill Separation, #4 Engagement | Brings winning `reader-mid` `minLucidity` into the tense `8–16 / 24` band and turns careless/random play into real Lucidity losses rather than timeouts. |
| **P3** | **Require a Real Index Climax (`index_gate` Trial) & Gate Wayshrine Unlock**: Require `cluesFound.size() >= 3` (not 2, and remove the Tier-2 single-card bypass) to warp directly into The Index; remove the free `street:attune` ambient clue (keep attunement as healing/chain fuel); and require speaking a resonant thesis word to `index_gate` (not merely stepping into the room) before `conclude` unlocks. | #3 Anti-Bypass (11→80+), #4 Engagement, #5 Pacing | Kills `shrine_rusher` and `walker_only` trivial sweeps; turns finding The Index into a genuine semantic climax using clues + forged Tier-3 cards. |
| **P4** | **Make Guardians Meaningful Room Chokepoints or Key-Holders**: Either require clearing at least 1 Guardian (or solving a Seal Puzzle / Guardian drop) to earn an Index Seal, or have active Guardians guard the North/inner archway so `walker_only` faces a real trade-off (fight, detour through shifting side arches, or burn a Wayshrine warp). | #3 Anti-Bypass, #4 Mechanic Engagement | Elevates Guardian combat, Mirrors, and Paradox Surges from optional side-shows to core expedition decisions. |
| **P5** | **Tighten `midSim` (`55 → 85`) and `antiSim` (`-105 → -130`)**: With 7-card hand hit rates currently at `91.9%` (`midSim`) and `82.7%` (`antiSim`), nudging them to ~75% and ~65% increases hand-management tension and makes Mirrors (inversion) and Braziers (midpoint forging) genuinely impactful. | #6 Decision Tension, #7 Surface Calibration, #4 Engagement | Increases Mirror & Brazier usage while keeping all 9 books fair (`0` zero-hit passages). |
| **P6** | **Reduce Spatial Navigation Tax**: Explore allowing `step` in cardinal/auto-face or interacting with adjacent features without extra `turn` clicks (or tighter 5×5 chambers for non-rotunda rooms) so semantic `speak` decisions climb from `~30%` toward `40–50%` of turns. | #5 Pacing & Agency | Cuts dead `turn` turns (currently `23%` of `expedition` and even higher in `escher-labyrinth`) without reducing strategic depth. |

---

## 6. v1.1 Refinement Results — All 8 Dimensions in GREEN (`62 → 95 / 100`)

Implementing **P1–P5** on branch `feat/library-district-refinements` and re-running the exact same **30-seed, 1,800-match** playtest matrix (`node projects/library-district/playtest/run.mjs --seeds 30 --out .cache/playtest/library-district-v1.1`) moved every single rubric dimension into the **GREEN** band (`80–100`) with **0 invariant violations**, **0 `RuleError`s**, and **100% `core.fold(log) == match.state`**.

### Changes Applied (`sdc-crawler` + `library-district` + `crawler.js`)
1. **Layered City Topology** (`setupWorld`, `triggerShift`): Index selected from Deep Ring (`idx >= 8`), non-wraparound exits from Room 0 (`n:1, e:2, w:3, s:-1`) placing The Index 4–5 rooms deep, and bounded lateral Escher drift (`±3` depth band).
2. **Real Lucidity Pressure & Risk-Reward**:
   - **Escher Shift Vertigo**: `-2` Lucidity on every `triggerShift` (offset by Paradox Surge `+2` and Gargoyle `laugh_shift` `+2`).
   - **Guardian's Toll**: `-2` Lucidity when crossing an arch out of a room with an undefeated Word-Guardian.
   - **Failed Semantic Trials**: `-1` Lucidity on `scales:tilted`, `lectern:unaligned`, unaligned `street:whisper`, and discordant/inversion Wayshrine leaps; `bookshelf:shake_stacks` now drops to `max(0, ...)` instead of flooring at 1.
   - **Bonfire Braziers**: First lighting of each Brazier (`feat.state == 0`) heals `+3/+2` Lucidity and resets `shiftTension = 0`; repeat uses still forge cards without infinite healing.
   - **First-Attunement Cap**: `street:attune` grants `+1` Lucidity on first attunement and eases `shiftTension`, no longer granting free Index Clues.
3. **Index Gating & Anti-Bypass**:
   - Wayshrine Index-warp and sealed-arch entry require **3 Clues + 1 Guardian or Puzzle cleared** (removing the 2-clue and single-card Tier-2 Room-0 bypasses); `bookshelf:shake_stacks` draws near the shelf's anchor rather than `indexThesis`.
4. **Threshold Calibration**: Tightened `midSim` (`55 → 80`, 7-card hit `91.9% → 85.3%`) and `antiSim` (`-105 → -125`, 7-card hit `82.7% → 72.8%`).
5. **Pathing & UI Narration**: Balanced `novelBonus` (`±24`) in `scholar`/`wayfarer`/`iconoclast` to eliminate perimeter wandering while cleanly detouring pillars, and synced [`engine/interface/crawler.js`](../../../engine/interface/crawler.js) copy + rebuilt `projects/library-district/index.html`.

### Before vs. After Rubric Scorecard (30 Seeds, 1,800 Verified Matches)

| Dimension | v0 Baseline | v1.1 Refined | Delta |
|---|---:|---:|---:|
| **1. Skill Separation & Semantic Mastery** | 45 (RED) | **100 (GREEN)** | **+55** |
| **2. Survival Tension & Lucidity Economy** | 5 (RED) | **100 (GREEN)** | **+95** |
| **3. Anti-Bypass & Strategic Trade-offs** | 11 (RED) | **100 (GREEN)** | **+89** |
| **4. Mechanic Engagement on Flagship Expedition** | 66 (YELLOW) | **92 (GREEN)** | **+26** |
| **5. Pacing & Action-to-Meaning Ratio** | 77 (GREEN) | **80 (GREEN)** | **+3** |
| **6. Decision Tension & Card Progression** | 100 (GREEN) | **100 (GREEN)** | **0** |
| **7. Semantic Surface & Threshold Calibration** | 96 (GREEN) | **97 (GREEN)** | **+1** |
| **8. Seed Fairness, Tail Variance & Escher Integrity** | 95 (GREEN) | **87 (GREEN)** | **-8** |
| **Overall Score** | **62 (YELLOW)** | **95 (GREEN)** | **+33** |

### Flagship `expedition` Comparison (30 Seeds)

| Driver | v0 Win% (`p50` dec, `minLuc`) | v1.1 Win% (`p50` dec, `minLuc`) | v1.1 Lost/Healed | v1.1 Systems Used (`guards / puz / shr / frg / mir / prx`) |
|---|---|---|---|---|
| `scholar` | 100% (`29`, `24/24`) | **100%** (`41`, `18/24`, `p10=14`) | `8.0 / 4.4` | `1.4 / 0.8 / 2.6 / 1.3 / 0.3 / 0.6` |
| `wayfarer` | 100% (`31`, `24/24`) | **100%** (`71`, `15/24`, `p10=9`) | `16.7 / 11.3` | `0.0 / 2.7 / 1.9 / 1.9 / 0.0 / 0.3` |
| `iconoclast` | 100% (`27`, `20/24`) | **96.7%** (`54`, `16/24`, `p10=3`) | `16.4 / 8.9` | `1.6 / 2.1 / 2.8 / 1.4 / 0.9 / 1.1` |
| `reader-sharp` | 100% (`37`, `24/24`) | **96.7%** (`52`, `18/24`, `p10=11`) | `11.4 / 6.4` | `1.7 / 1.5 / 3.1 / 1.5 / 0.6 / 0.4` |
| `reader-mid` | 100% (`40`, `24/24`) | **100%** (`55`, `17/24`, `p10=11`) | `11.2 / 6.8` | `1.5 / 1.7 / 3.6 / 1.6 / 0.5 / 0.3` |
| `reader-fuzzy` | 100% (`42`, `24/24`) | **90.0%** (`66`, `15/24`, `p10=0`) | `17.1 / 9.3` | `1.8 / 2.2 / 4.2 / 2.0 / 0.8 / 0.4` |
| `shrine_rusher` | 100% (`25`, `24/24`) | **16.7%** (`73`, `0/24`, **83.3% loss**) | `22.6 / 0.4` | `0.0 / 0.0 / 4.0 / 0.0 / 0.0 / 0.0` |
| `walker_only` | 100% (`46`, `24/24`) | **0.0%** (`70`, `0/24`, **100% loss**) | `26.7 / 2.7` | `0.0 / 0.0 / 0.0 / 0.0 / 0.0 / 0.0` |
| `blind_fighter` | 86.7% (`79`, `14/24`) | **16.7%** (`82`, `0/24`, **83.3% loss**) | `31.2 / 8.2` | `2.5 / 3.9 / 0.0 / 0.0 / 0.0 / 0.5` |
| `random` | 60.0% (`335`, `21/24`) | **0.0%** (`48`, `0/24`, **100% loss**) | `25.8 / 1.8` | `0.0 / 0.0 / 0.7 / 2.0 / 0.3 / 0.3` |

### Counterfactual Verification (`core.fork` at 2 Clues, 20 Seeds)
- From the exact same 2-clue mid-match state: `scholar` (**100%**, `50.3` dec) and `iconoclast` (**100%**, `54.0` dec) finish reliably, whereas abandoning the loop into `shrine_rusher` (**20% win**, `79.2` dec) or `walker_only` (**5% win**, `76.8` dec) fails sharply.

### Remaining Design Notes from v1.1
- **Hard modes bite**: `expedition-volatile` (`Lucidity 14, shift 4`) produces a real skill spread (`scholar 83.3%`, `reader-mid 70%`, `iconoclast 60%`, `wayfarer 30%`, `random 0%`), and `guardian-gauntlet-tight` shows a clean human-reading ladder (`scholar 100%` → `reader-sharp 100%` → `reader-mid 96.7%` → `reader-fuzzy 80%` → `blind_fighter 0%` → `random 0%`).
- **P6 Pacing Opportunity**: Although v1.1 put all 8 dimensions into GREEN (`95/100`), `scholar`'s `speak` share on `expedition` dipped from `29.9% → 25.2%` (`navTax 68.5%`, median only `9` spoken words), and `escher-labyrinth` `navTax` remained high (`73.1%`, `scholar 63.3%` win).

---

## 7. v2 (P6) Pacing & Action-to-Meaning Results — `62 → 95 → 97 / 100 (GREEN)`

To raise the **action-to-meaning ratio** without weakening survival tension or anti-bypass rules, v2 adds three spatial ergonomics & mastery refinements on top of v1.1 (`node projects/library-district/playtest/run.mjs --seeds 30 --out .cache/playtest/library-district-v2`, **1,800 verified matches + 60 `core.fork` counterfactuals**, **0 invariant violations**, **0 `RuleError`s**, **100% `core.fold(log) == match.state`**):

### P6 Changes Applied (`sdc-crawler` + `crawler.js` + `behaviors`)
1. **2-Tile Acoustic Reach** (`speak`, `examine`, [`featureAhead`](../../../engine/interface/crawler.js#L359-L375)): Speaking or examining checks tile 1 ahead and — if tile 1 is passable open floor with no active fixture — reaches tile 2 ahead along clear line of sight (skipping spent relics and defeated guardians). Players can address center fixtures and side bays from the courtyard foyer without taking dead approach steps.
2. **Foyer Entry `(3,4)`** (`step`): Crossing a North Arch places the explorer at `(3,4)` instead of `(3,5)`, immediately putting the center fixture `(3,2)` within 2-tile Acoustic Reach and the flanking bays `(2,4)` / `(4,4)` directly left and right.
3. **2-Trial Index Mastery** (`useWayshrine`, `step.gate`, [`isGateSealed`](../../../engine/interface/crawler.js#L376-L378)): Wayshrine Index-warp and sealed-arch entry require **3 Clues + 2 mastered trials** (`guardiansCleared + puzzlesSolved >= 2`; scenarios with `startingClues >= 2` keep the 1-trial bar for `wayshrine-triangulation`). This prevents 2-Tile Reach from collapsing run length while doubling combat and puzzle engagement.
4. **Direct Bookshelf Speak & HUD Sync**: `scholar`, `wayfarer`, and `iconoclast` speak directly to Bookshelves (eliminating duplicate `examine` + `speak` turns) and target unlit Braziers (`f.state == 0`); [`engine/interface/crawler.js`](../../../engine/interface/crawler.js) syncs 2-tile targeting, `(Lit)` Brazier labels, and `3 Clues · 2 Trials` gate seal indicators.

### Full Progression Scorecard: v0 → v1.1 → v2 (30 Seeds, 1,800 Matches Each)

| Dimension | v0 Baseline | v1.1 (P1–P5) | v2 (P1–P6) | Total Delta |
|---|---:|---:|---:|---:|
| **1. Skill Separation & Semantic Mastery** | 45 (RED) | 100 (GREEN) | **100 (GREEN)** | **+55** |
| **2. Survival Tension & Lucidity Economy** | 5 (RED) | 100 (GREEN) | **100 (GREEN)** | **+95** |
| **3. Anti-Bypass & Strategic Trade-offs** | 11 (RED) | 100 (GREEN) | **100 (GREEN)** | **+89** |
| **4. Mechanic Engagement on Flagship Expedition** | 66 (YELLOW) | 92 (GREEN) | **95 (GREEN)** | **+29** |
| **5. Pacing & Action-to-Meaning Ratio** | 77 (GREEN) | 80 (GREEN) | **97 (GREEN)** | **+20** |
| **6. Decision Tension & Card Progression** | 100 (GREEN) | 100 (GREEN) | **100 (GREEN)** | **0** |
| **7. Semantic Surface & Threshold Calibration** | 96 (GREEN) | 97 (GREEN) | **97 (GREEN)** | **+1** |
| **8. Seed Fairness, Tail Variance & Escher Integrity** | 95 (GREEN) | 87 (GREEN) | **90 (GREEN)** | **-5** |
| **Overall Score** | **62 (YELLOW)** | **95 (GREEN)** | **97 (GREEN)** | **+35** |

### Pacing & Action-to-Meaning Impact (`scholar`, v1.1 → v2, 30 Seeds)

| Scenario | Win% (`v1.1 → v2`) | `p50` Decisions (`v1.1 → v2`) | `speak%` (`v1.1 → v2`) | `navTax%` (`step+turn`, `v1.1 → v2`) |
|---|---|---|---|---|
| `expedition` | 100% → **100%** | `41 → 42` (`words p50: 9 → 15`) | `25.2% → 36.4%` (**+11.2**) | `68.5% → 60.2%` (**-8.3**) |
| `expedition-volatile` | 83.3% → **90.0%** | `49 → 40` | `24.9% → 37.2%` (**+12.3**) | `70.1% → 59.4%` (**-10.7**) |
| `expedition-tight` | 96.7% → **93.3%** | `51 → 44` | `24.8% → 34.7%` (**+9.9**) | `70.3% → 61.9%` (**-8.4**) |
| `wayshrine-triangulation` | 100% → **100%** | `36 → 19` | `31.8% → 40.9%` (**+9.1**) | `62.4% → 55.2%` (**-7.2**) |
| `escher-labyrinth` | 63.3% → **70.0%** | `39 → 37` | `23.1% → 27.1%` (**+4.0**) | `73.1% → 68.6%` (**-4.5**, down from `78.2%` in v0) |
| `guardian-gauntlet` | 100% → **100%** | `56 → 41` (**-27%**) | `27.7% → 36.7%` (**+9.0**) | `72.3% → 63.3%` (**-9.0**) |
| `guardian-gauntlet-tight` | 100% → **100%** | `43 → 33` (**-23%**) | `31.6% → 39.6%` (**+8.0**) | `68.4% → 60.4%` (**-8.0**) |
| `puzzle-vault` | 100% → **100%** | `25 → 19` (**-24%**) | `34.9% → 35.8%` | `65.1% → 64.2%` |

### Flagship `expedition` Summary in v2 (30 Seeds)

| Driver | Win% (Loss%) | Decisions `p10/p50/p90` | `minLuc` `p10/p50` | `speak%` / `navTax%` | Words `p50` (mean) | Rooms | `Lost/Heal` | Systems (`g / p / shr / frg / mir / prx`) |
|---|---|---|---|---|---|---:|---:|---|
| `scholar` | **100%** (0%) | `27 / 42 / 74` | `14 / 20` | `36.4% / 60.2%` | `15` (17.7) | 5.7 | `9.3 / 6.6` | `2.6 / 2.0 / 2.8 / 1.7 / 0.9 / 0.5` |
| `wayfarer` | **96.7%** (3.3%) | `42 / 57 / 108` | `7 / 16` | `20.0% / 77.6%` | `12` (13.5) | 6.7 | `15.4 / 10.5` | `0.0 / 3.6 / 2.1 / 2.1 / 0.0 / 0.2` |
| `iconoclast` | **100%** (0%) | `30 / 45 / 82` | `10 / 20` | `27.6% / 68.4%` | `12` (14.3) | 5.6 | `13.0 / 8.2` | `1.9 / 3.1 / 2.7 / 1.2 / 0.7 / 1.0` |
| `reader-sharp` | **100%** (0%) | `30 / 47 / 111` | `12 / 20` | `35.0% / 62.0%` | `18` (20.6) | 6.4 | `10.8 / 7.6` | `3.2 / 2.1 / 3.6 / 1.7 / 1.1 / 0.5` |
| `reader-mid` | **100%** (0%) | `31 / 47 / 85` | `12 / 18` | `37.8% / 59.1%` | `16` (20.3) | 6.0 | `11.6 / 7.2` | `2.9 / 1.9 / 3.0 / 1.6 / 1.2 / 0.6` |
| `reader-fuzzy` | **100%** (0%) | `30 / 52 / 98` | `8 / 17` | `36.4% / 60.6%` | `19` (22.2) | 6.2 | `14.0 / 8.6` | `2.9 / 2.0 / 4.0 / 1.8 / 1.2 / 0.3` |
| `shrine_rusher` | **16.7%** (83.3%) | `47 / 71 / 86` | `0 / 0` | `9.5% / 85.2%` | `6` (6.7) | 8.0 | `22.6 / 0.3` | `0.1 / 0.0 / 4.0 / 0.0 / 0.0 / 0.0` |
| `walker_only` | **0.0%** (100%) | `56 / 66 / 76` | `0 / 0` | `5.0% / 88.8%` | `3` (3.2) | 8.7 | `26.5 / 2.5` | `0.0 / 0.0 / 0.0 / 0.0 / 0.0 / 0.0` |
| `blind_fighter` | **20.0%** (80.0%) | `27 / 75 / 94` | `0 / 0` | `31.0% / 64.1%` | `22` (21.9) | 5.8 | `30.2 / 7.9` | `2.5 / 3.8 / 0.0 / 0.0 / 0.0 / 0.5` |
| `random` | **0.0%** (100%) | `36 / 51 / 61` | `0 / 0` | `55.3% / 36.4%` | `27` (27.9) | 2.0 | `25.9 / 1.9` | `0.2 / 0.2 / 0.7 / 2.1 / 0.0 / 0.3` |

- **Decision Tension & Card Progression (`100/100`)**: On `scholar` `speak` turns, **45.5%** are close calls (`p50` top-2 margin `46`), and Tier II/III cards account for **80.9%** of spoken words (**31.7%** Tier III).
- **`core.fork` Counterfactuals (20 Seeds at 2 Clues)**: From the exact same mid-run state, `scholar` (**100%**, `54.1` dec) and `iconoclast` (**100%**, `53.5` dec) close out reliably, whereas pivoting to `shrine_rusher` (**10%**, `76.3` dec) or `walker_only` (**15%**, `70.2` dec) collapses into Lucidity death.


