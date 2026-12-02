# Library District — Recorded Benchmarks & Test Results

This document records the complete benchmark history, full **v2** 30-seed test-run results, pacing deltas, `core.fork` counterfactuals, MiniLM semantic surface calibration, and unit-test verification gate for **The Library District** (`projects/library-district`, ruleset `sdc-crawler`).

Machine-readable snapshot: [`benchmarks.json`](benchmarks.json).

---

## 1. Recorded Run Ledger

All runs enforce `core`'s `visible:` hidden-information masking, execute full `match.violations()` invariant checks, and verify 100% deterministic replay parity (`core.fold(log) == match.state`).

| Run ID | Scope | Matches | Counterfactuals | Wall Time | Integrity (`viol / err / drift`) | Overall Score | Notes |
|---|---|---:|---:|---:|---|---:|---|
| **v0** | 30 seeds × 60 groups | 1,800 | 60 (20 seeds × 3) | ~7.5 min | `0 / 0 / 0` | **62 (YELLOW)** | Baseline merged in PR #213 (`ade7c0b`). |
| **v1** | 30 seeds × 60 groups | 1,800 | 60 (20 seeds × 3) | 483.4 s | `0 / 0 / 0` | **89 (GREEN)** | First P1–P5 pass; Dim 2 Lucidity still YELLOW (`58`, `reader-mid minLuc p50 = 22/24`). |
| **v1.1** | 30 seeds × 60 groups | 1,800 | 60 (20 seeds × 3) | 421.9 s | `0 / 0 / 0` | **95 (GREEN)** | Shift Vertigo `-2`, Guardian's Toll `-2`, `novelBonus ±24`; all 8 dimensions GREEN. |
| **v2-check** | 10 seeds × 60 groups | 600 | 20 (quick check) | 155.4 s | `0 / 0 / 0` | **98 (GREEN)** | Fast P6 check (2-Tile Acoustic Reach, Foyer Entry `(3,4)`, 2-Trial Mastery). |
| **v2** | 30 seeds × 60 groups | 1,800 | 60 (20 seeds × 3) | 444.9 s | `0 / 0 / 0` | **97 (GREEN)** | Full 30-seed verification of P1–P6; all 8 dimensions `90–100`. |

**Verification Gate (`npm run build -- projects/library-district --page && npm test`)**:
- Build: succeeds cleanly, regenerating self-contained [`projects/library-district/index.html`](../../projects/library-district/index.html).
- Test suite (`node --test "test/**/*.test.mjs"`): **43 / 43 passing, 0 failing, 0 skipped** (~44 s).

---

## 2. Eight-Dimension Rubric Progression (`v0 → v1 → v1.1 → v2`, 30 Seeds)

| Dimension | v0 | v1 | v1.1 | v2 | `v0 → v2` | v2 Verdict |
|---|---:|---:|---:|---:|---:|---|
| **1. Skill Separation & Semantic Mastery** | 45 (RED) | 98 | 100 | **100 (GREEN)** | **+55** | `random` wins `0%` across all 8 scenarios vs `scholar` `100%` on `expedition`. |
| **2. Survival Tension & Lucidity Economy** | 5 (RED) | 58 | 100 | **100 (GREEN)** | **+95** | `reader-mid` dips to `minLuc p50 = 18/24` (`p10 = 12`); `random` suffers `100%` true Lucidity deaths. |
| **3. Anti-Bypass & Strategic Trade-offs** | 11 (RED) | 100 | 100 | **100 (GREEN)** | **+89** | `walker_only` `0%`, `shrine_rusher` `16.7%`, `blind_fighter` `20.0%`; clear archetype trade-offs. |
| **4. Mechanic Engagement on Flagship Expedition** | 66 (YELLOW) | 91 | 92 | **95 (GREEN)** | **+29** | `7/7` core systems active naturally (`shrines 2.5, guardians 1.5, puzzles 2.9, forges 1.7, mirrors 0.5, shifts 4.4, paradoxes 0.6`, `6.0` rooms across archetypes). |
| **5. Pacing & Action-to-Meaning Ratio** | 77 (GREEN) | 75 | 80 | **97 (GREEN)** | **+20** | `scholar` `speak = 36.4%`, `navTax = 60.2%`, `p50 = 42` decisions (`15` spoken words vs `7` in v0, `9` in v1.1). |
| **6. Decision Tension & Card Progression** | 100 (GREEN) | 100 | 100 | **100 (GREEN)** | **0** | `45.5%` of `scholar` `speak` turns are close calls (`p50` top-2 margin `46`); Tier II/III cards are `80.9%` of spoken words (`31.7%` Tier III). |
| **7. Semantic Surface & Threshold Calibration** | 96 (GREEN) | 97 | 97 | **97 (GREEN)** | **+1** | 7-card `p50` hit rates: `highSim 53.9%`, `midSim 85.3%`, `antiSim 72.8%`, `paradoxSim 45.2%`; `0` dead-end passages; `9.2 pt` book spread. |
| **8. Seed Fairness, Tail Variance & Escher Integrity** | 95 (GREEN) | 92 | 87 | **90 (GREEN)** | **-5** | `0` violations, `0` replay drift, `0%` skilled timeouts, `p90/p50 = 1.8×`, `escher-labyrinth` `scholar 70%` (`reader-mid 86.7%`, `random 0%`). |
| **Overall Score** | **62 (YELLOW)** | **89 (GREEN)** | **95 (GREEN)** | **97 (GREEN)** | **+35** | **All 8 dimensions in `90–100` (GREEN).** |

---

## 3. Pacing & Action-to-Meaning Deltas (`v1.1 → v2`, `scholar`, 30 Seeds)

P6 introduced **2-Tile Acoustic Reach** (`speak`/`examine` over clear open floor), **Foyer Entry `(3,4)`** on North Arch crossings, **2-Trial Index Mastery** (`3 Clues + 2 Guardians/Puzzles`), and direct Bookshelf speaking:

| Scenario | Win% (`v1.1 → v2`) | `p50` Decisions (`v1.1 → v2`) | `speak%` (`v1.1 → v2`) | `step%` (`v1.1 → v2`) | `turn%` (`v1.1 → v2`) | `navTax%` (`v1.1 → v2`) |
|---|---|---|---|---|---|---|
| `expedition` | `100% → 100%` | `41 → 42` (`words p50: 9 → 15`) | `25.2% → 36.4%` (**+11.2**) | `49.4% → 39.5%` | `19.0% → 20.7%` | `68.5% → 60.2%` (**-8.3**) |
| `expedition-volatile` | `83.3% → 90.0%` | `49 → 40` (**-18%**) | `24.9% → 37.2%` (**+12.3**) | `51.3% → 37.5%` | `18.8% → 21.9%` | `70.1% → 59.4%` (**-10.7**) |
| `expedition-tight` | `96.7% → 93.3%` | `51 → 44` (**-14%**) | `24.8% → 34.7%` (**+9.9**) | `53.2% → 40.6%` | `17.1% → 21.3%` | `70.3% → 61.9%` (**-8.4**) |
| `wayshrine-triangulation` | `100% → 100%` | `36 → 19` (**-47%**) | `31.8% → 40.9%` (**+9.1**) | `30.7% → 23.4%` | `31.7% → 31.8%` | `62.4% → 55.2%` (**-7.2**) |
| `escher-labyrinth` | `63.3% → 70.0%` | `39 → 37` | `23.1% → 27.1%` (**+4.0**) | `61.6% → 56.2%` | `11.5% → 12.3%` | `73.1% → 68.6%` (**-4.5**) |
| `guardian-gauntlet` | `100% → 100%` | `56 → 41` (**-27%**) | `27.7% → 36.7%` (**+9.0**) | `56.3% → 44.8%` | `16.0% → 18.4%` | `72.3% → 63.3%` (**-9.0**) |
| `guardian-gauntlet-tight` | `100% → 100%` | `43 → 33` (**-23%**) | `31.6% → 39.6%` (**+8.0**) | `56.0% → 44.3%` | `12.5% → 16.1%` | `68.4% → 60.4%` (**-8.0**) |
| `puzzle-vault` | `100% → 100%` | `25 → 19` (**-24%**) | `34.9% → 35.8%` (**+0.9**) | `49.9% → 49.5%` | `15.2% → 14.7%` | `65.1% → 64.2%` (**-0.9**) |

---

## 4. Complete v2 Test-Run Matrix (8 Scenarios × 30 Seeds = 1,800 Verified Matches)

### 4.1 Flagship `expedition` (Lucidity 24, `shiftThreshold: 7`, `maxDecisions: 400`)

| Driver | Win% | Loss% | Lim% | Decisions `p10/p50/p90` | `minLuc` `p10/p50` | `speak%` | `navTax%` | Words `p50` (mean) | Rooms | `Lost / Heal` | Systems (`g / p / shr / frg / mir / prx`) |
|---|---:|---:|---:|---|---|---:|---:|---|---:|---:|---|
| `scholar` | **100.0** | 0.0 | 0.0 | `27 / 42 / 74` | `14 / 20` | 36.4% | 60.2% | `15` (17.7) | 5.7 | `9.3 / 6.6` | `2.6 / 2.0 / 2.8 / 1.7 / 0.9 / 0.5` |
| `wayfarer` | **96.7** | 3.3 | 0.0 | `42 / 57 / 108` | `7 / 16` | 20.0% | 77.6% | `12` (13.5) | 6.7 | `15.4 / 10.5` | `0.0 / 3.6 / 2.1 / 2.1 / 0.0 / 0.2` |
| `iconoclast` | **100.0** | 0.0 | 0.0 | `30 / 45 / 82` | `10 / 20` | 27.6% | 68.4% | `12` (14.3) | 5.6 | `13.0 / 8.2` | `1.9 / 3.1 / 2.7 / 1.2 / 0.7 / 1.0` |
| `reader-sharp` | **100.0** | 0.0 | 0.0 | `30 / 47 / 111` | `12 / 20` | 35.0% | 62.0% | `18` (20.6) | 6.4 | `10.8 / 7.6` | `3.2 / 2.1 / 3.6 / 1.7 / 1.1 / 0.5` |
| `reader-mid` | **100.0** | 0.0 | 0.0 | `31 / 47 / 85` | `12 / 18` | 37.8% | 59.1% | `16` (20.3) | 6.0 | `11.6 / 7.2` | `2.9 / 1.9 / 3.0 / 1.6 / 1.2 / 0.6` |
| `reader-fuzzy` | **100.0** | 0.0 | 0.0 | `30 / 52 / 98` | `8 / 17` | 36.4% | 60.6% | `19` (22.2) | 6.2 | `14.0 / 8.6` | `2.9 / 2.0 / 4.0 / 1.8 / 1.2 / 0.3` |
| `shrine_rusher` | **16.7** | 83.3 | 0.0 | `47 / 71 / 86` | `0 / 0` | 9.5% | 85.2% | `6` (6.7) | 8.0 | `22.6 / 0.3` | `0.1 / 0.0 / 4.0 / 0.0 / 0.0 / 0.0` |
| `walker_only` | **0.0** | 100.0 | 0.0 | `56 / 66 / 76` | `0 / 0` | 5.0% | 88.8% | `3` (3.2) | 8.7 | `26.5 / 2.5` | `0.0 / 0.0 / 0.0 / 0.0 / 0.0 / 0.0` |
| `blind_fighter` | **20.0** | 80.0 | 0.0 | `27 / 75 / 94` | `0 / 0` | 31.0% | 64.1% | `22` (21.9) | 5.8 | `30.2 / 7.9` | `2.5 / 3.8 / 0.0 / 0.0 / 0.0 / 0.5` |
| `random` | **0.0** | 100.0 | 0.0 | `36 / 51 / 61` | `0 / 0` | 55.3% | 36.4% | `27` (27.9) | 2.0 | `25.9 / 1.9` | `0.2 / 0.2 / 0.7 / 2.1 / 0.0 / 0.3` |

### 4.2 Stress & Diagnostic Scenarios (v2, 30 Seeds Each)

| Scenario | `scholar` | `wayfarer` | `iconoclast` | `reader-sharp` | `reader-mid` | `reader-fuzzy` | `shrine_rusher` | `walker_only` | `blind_fighter` | `random` |
|---|---|---|---|---|---|---|---|---|---|---|
| `expedition-volatile` (Luc 14, shift 4) | **90.0%** (40, `mL 6`) | 46.7% (41, `mL 0`) | **90.0%** (34, `mL 8`) | — | **80.0%** (38, `mL 6`) | — | 0.0% (33) | 0.0% (24) | — | 0.0% (26) |
| `expedition-tight` (Luc 14, shift 5, cap 200) | **93.3%** (44, `mL 8`) | 76.7% (47, `mL 3`) | **86.7%** (30, `mL 8`) | **90.0%** (38, `mL 8`) | **90.0%** (44, `mL 8`) | **80.0%** (38, `mL 5`) | 6.7% (39) | 0.0% (28) | 0.0% (35) | 0.0% (27) |
| `wayshrine-triangulation` | **100.0%** (19, `mL 23`) | 93.3% (20, `mL 22`) | **100.0%** (19, `mL 20`) | — | **100.0%** (23, `mL 22`) | — | 30.0% (60) | — | — | 0.0% (46) |
| `escher-labyrinth` (layouts 2/4/6/7, shift 3) | **70.0%** (37, `mL 8`) | 66.7% (34, `mL 4`) | 50.0% (40, `mL 0`) | — | **86.7%** (38, `mL 10`) | — | — | 0.0% (37) | — | 0.0% (36) |
| `guardian-gauntlet` (Luc 24 + Braziers) | **100.0%** (41, `mL 22`) | — | **100.0%** (40, `mL 18`) | **100.0%** (42, `mL 22`) | **100.0%** (42, `mL 22`) | **100.0%** (43, `mL 20`) | — | — | 43.3% (23) | 0.0% (50) |
| `guardian-gauntlet-tight` (Luc 14, no Braziers) | **100.0%** (33, `mL 10`) | — | **100.0%** (30, `mL 8`) | **100.0%** (33, `mL 8`) | **96.7%** (33, `mL 8`) | **93.3%** (34, `mL 6`) | — | — | **0.0%** (13) | 0.0% (29) |
| `puzzle-vault` | **100.0%** (19, `mL 22`) | **100.0%** (19, `mL 22`) | **100.0%** (20, `mL 22`) | **100.0%** (23, `mL 22`) | **100.0%** (23, `mL 22`) | **100.0%** (24, `mL 21`) | — | — | — | 0.0% (48) |

*(Parentheses show `p50` decisions and, where listed, `mL` = median `minLucidity`. Every scenario has `0.0%` timeouts across all drivers.)*

---

## 5. `core.fork` Counterfactual Probes (20 Seeds Forked at Clue #2)

Each seed plays `scholar` until Clue #2 is reached, then clones the exact mid-match `core` state into four diverging policies:

| Downstream Branch | v0 Win% (Mean Dec) | v1.1 Win% (Mean Dec) | v2 Win% (Mean Dec) | v2 Mean Rooms |
|---|---:|---:|---:|---:|
| `scholar` (baseline) | 100% (`35.5`) | 100% (`50.3`) | **100%** (`54.1`) | 6.0 |
| `iconoclast` | 100% (`39.5`) | 100% (`54.0`) | **100%** (`53.5`) | 5.9 |
| `shrine_rusher` | 100% (`45.3`) | 20% (`79.2`) | **10%** (`76.3`) | 8.2 |
| `walker_only` | 100% (`69.9`) | 5% (`76.8`) | **15%** (`70.2`) | 8.3 |

---

## 6. MiniLM Semantic Surface Calibration (405 Passages, 81,810 Pairs)

Global pairwise cosine-scaled similarity distribution: `p10 = -158`, `p50 = -15`, `p90 = +169`.

| Threshold | v0 Value (`7-card p50`) | v2 Value (`7-card p50`) | Zero-Hit Passages | Cross-Book Spread |
|---|---:|---:|---:|---:|
| `highSim` | `≥ 165` (`53.9%`) | `≥ 165` (`53.9%`) | `0` | `9.2 pts` |
| `midSim` | `≥ 55` (`91.9%`) | **`≥ 80` (`85.3%`)** | `0` | — |
| `antiSim` | `≤ -105` (`82.7%`) | **`≤ -125` (`72.8%`)** | `0` | `6.3 pts` |
| `paradoxSim` | `≤ -170` (`45.2%`) | `≤ -170` (`45.2%`) | `0` | — |

---

## 7. Open Polish Opportunities for Future Passes

Even with all 8 dimensions in `90–100 (GREEN)`, the v2 benchmark highlights three minor headroom targets if future design passes want to push further:

1. **`wayfarer` Pacing (`speak 20.0%`, `navTax 77.6%`)**: Because `wayfarer` avoids Guardians completely, it crosses more rooms to satisfy the 2-trial mastery bar via puzzles alone. Giving `wayfarer` a mild stealth/parley synergy or tuning its room-search utility could lift its `speak%` closer to `iconoclast` (`27.6%`) and `scholar` (`36.4%`).
2. **`escher-labyrinth` Survival (`scholar 70%`, `iconoclast 50%`, `reader-mid 86.7%`)**: Dimension 8 deducts points only because `escher-labyrinth` (`shiftThreshold: 3`, `lucidityMax: 18`) puts `-2` Shift Vertigo every 3 tension. Interestingly, `reader-mid` (`86.7%`) outperforms `scholar` (`70%`) because slight speak jitter occasionally triggers extra healing/attunement before crossing arches; tuning `escher-labyrinth`'s starting Lucidity or `scholar`'s shift-awareness could lift Dim 8 toward `95–100`.
3. **Flagship `p50` Decisions (`42` vs `45–120` Rubric Window)**: Dimension 5 is `97/100` (not `100`) only because 2-Tile Acoustic Reach made `scholar` finish in `p50 = 42` decisions while speaking **15 words** (meeting the 15–40 word target).
