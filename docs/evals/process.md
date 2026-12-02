# Playtest Evaluation & Design-Iteration Process

This guide documents how we test, score, diagnose, and iteratively refine semantic dungeon-crawler games using `rpg-core` batch simulation.

---

## 1. Core Principles

1. **Deterministic & Verifiable**: Every simulated match runs through [`playVerified`](../../engine/sim.mjs) with `core`'s `visible:` hidden-information enforcement active, checks `match.violations()` at every step, and verifies `core.fold(log) == match.state`.
2. **Engine Generic, Game Data-Driven**: Simulation helpers (`engine/sim.mjs`, `engine/analyze.mjs`, `engine/cli.mjs`) contain zero game-specific logic. Project-specific scenarios, ablation bots, telemetry extractors, and rubric scorers live inside `projects/<game>/playtest/`.
3. **Falsifiable Design Iteration**: Change one design concern at a time, re-run on the exact same seeds and driver matrix, and compare all 8 rubric dimensions side-by-side against the committed baseline in [`benchmarks.json`](benchmarks.json).
4. **Separate Mechanical Exploitability from Semantic Feel**: A single bot cannot distinguish "the game is too easy" from "the oracle knows exact cosine distances." Always run four tiers of drivers together.

---

## 2. Four-Tier Driver Matrix

| Tier | How It Works | What It Measures |
|---|---|---|
| **1. Semantic Oracles** | `core.UtilitySeat` behaviors (`scholar`, `wayfarer`, `iconoclast`) with exact visible-surface distances. | Strategy ceiling, archetype differentiation, and whether every major subsystem pays off under skilled play. |
| **2. Human-Proxy Readers** | [`perturbedSeat`](../../engine/sim.mjs) wrapping `scholar` with zero-mean triangular score noise (`±90`, `±210`, `±420`) **only within `speak` card selection** (never corrupting movement or targeting). | Realistic human prose judgment: monotonic win/efficiency degradation as reading accuracy drops (`~76% → 62% → 47%` oracle agreement), plus survival tension under imperfect card choices. |
| **3. Ablation / Exploit Probes** | Deliberately narrow `core` YAML behaviors (`shrine_rusher`, `walker_only`, `blind_fighter`). | Structural leaks: can you rush Wayshrines with zero combat, walk straight to victory speaking ~1 word, or mash attacks ignoring Guardian stances? |
| **4. Floor Baseline** | `core.RandomSeat` over legal gated options. | Luck floor: confirms wandering and blind card mashing lose reliably instead of stumbling into wins. |

---

## 3. Iteration Loop (Step-by-Step)

### Step A — Establish or Load Baseline
- Use [`benchmarks.json`](benchmarks.json) (or run a fresh baseline into `.cache/playtest/<tag>`).
- Inspect the 8 rubric scores and pinpoint the lowest-scoring **Red (`< 50`)** or **Yellow (`50–74`)** dimension.

### Step B — Diagnose Root Causes from Transcripts & Counterfactuals
- Never tune blind from win-rate averages alone. Read the spotlight transcripts in `.cache/playtest/<run>/transcripts.md` to see *why* a run won or died turn-by-turn.
- Use `core.fork` counterfactual probes ([`forkCounterfactual`](../../engine/analyze.mjs)) to test whether mid-match state choices genuinely matter (e.g., forking at Clue #2 and testing whether pivoting into `shrine_rusher` or `walker_only` still wins).
- Check `analyzeSurface` to distinguish **surface/threshold calibration issues** (dead-end passages, cross-book skew) from **macro loop/economy issues**.

### Step C — Implement One Focused Hypothesis
- Edit rules in `engine/rulesets/<base>/ruleset.yaml` and/or project tables in `projects/<game>/ruleset.yaml`.
- Update archetype behaviors (`projects/<game>/behaviors/*.yaml`) **only** when a new mechanic or affordance changes valid interaction geometry (e.g., 2-Tile Acoustic Reach, unlit Brazier targeting). Never tune ablation bots to make them artificially weaker—let the rules themselves defeat exploits.
- Keep the browser interface (`engine/interface/<template>.js`) strictly synced with every player-visible rule change (targeting reach, gate-seal requirements, chronicle text, fixture state badges).

### Step D — Fast Check → Full Verification
1. **Build & Unit Tests first** (~45 s):
   ```bash
   npm run build -- projects/library-district --page && npm test
   ```
2. **Fast 10-seed check** (600 matches, ~2.5 min) to confirm direction before paying full 30-seed cost:
   ```bash
   node projects/library-district/playtest/run.mjs --seeds 10 --out .cache/playtest/check
   node .claude/skills/playtest-eval/scripts/compare-evals.mjs docs/evals/benchmarks.json .cache/playtest/check/summary.json
   ```
3. **Full 30-seed benchmark** (1,800 matches + 60 `core.fork` counterfactuals, ~7.5 min) before locking in a milestone or opening a PR:
   ```bash
   node projects/library-district/playtest/run.mjs --seeds 30 --out .cache/playtest/vNext
   node .claude/skills/playtest-eval/scripts/compare-evals.mjs docs/evals/benchmarks.json .cache/playtest/vNext/summary.json
   ```

### Step E — Record Benchmarks
- Update [`library-district-benchmarks.md`](library-district-benchmarks.md), [`benchmarks.json`](benchmarks.json), and [`projects/library-district/playtest/findings.md`](../../projects/library-district/playtest/findings.md) with the verified 30-seed numbers so the next session inherits exact baselines.

---

## 4. Methodological Lessons & Pitfalls (Learned During v0 → v2)

1. **Terminal Lucidity hides healing — always measure `minLucidity`**:
   A player who drops to `3/24` Lucidity and heals back to `18/24` looks untouched if you only read end-of-match state. Linearly folding the event log with [`traceLog`](../../engine/analyze.mjs) exposes true survival tension (`minLucidity p10/p50`, total `lucidityLost`, total `lucidityHealed`).
2. **Performance of linear log folding (`applyFast`)**:
   Calling `core.apply` on every event triggers Immer `produce` copies and made a 5-seed smoke run take `93 s`. Adding an internal mutable `applyFast` reducer in `engine/analyze.mjs` (tested against `core.fold(log)` in [`test/engine/analyze.test.mjs`](../../test/engine/analyze.test.mjs)) and skipping `instrumentSeat` on `random` brought a full 1,800-match 30-seed sweep down to `~7 min`.
3. **Sequential `set:` evaluation trap in `core` YAML**:
   Inside a `set:` block, assignments execute sequentially. Checking `curRoom.attuned == 0` *after* incrementing `curRoom.attuned: curRoom.attuned + 1` in the same block silently evaluates `false`. Snapshot conditions in `let:` before `set:` (e.g., `let: { firstAttune: "curRoom.attuned == 0" }`).
4. **Core behavior identifier schema**:
   `core.compileBehaviors` enforces `^[a-z][A-Za-z0-9_]*$` — always use `snake_case` (`shrine_rusher`, `walker_only`, `blind_fighter`), never hyphens.
5. **Watch for secondary regressions in `escher-labyrinth` when tuning pathing**:
   Lowering `novelBonus` to `±10` reduced walking loops on `expedition` but caused `23.3%` pillar-detour timeouts in `escher-labyrinth`. Balancing `novelBonus` to `±24` kept `escher-labyrinth` at `0%` timeouts while preserving low backtrack rates (`3.1%`).
6. **Watch for UI/Rule drift after merges or ergonomics passes**:
   When adding 2-Tile Acoustic Reach and 2-Trial Index Mastery, three separate sites in `engine/interface/crawler.js` needed synchronization: `featureAhead(st)` (targeting), `isGateSealed(g, destRoom)` (3D corridor walls, minimap, and HUD plaque), and `buildChronicleEntry(st)` (narrative feedback). Always grep `engine/interface/` for any state field whose rule changed, then rebuild `index.html`.
7. **Update behavioral unit tests when game lethality changes**:
   In v0, `random` wandered to the 400-decision timeout (`meanDecisions ≈ 335`), so `scholar.meanDecisions < random.meanDecisions` passed trivially. Once Lucidity became lethal, `random` died around decision 50 (`100%` loss). Behavioral tests should assert *win/loss separation* (`scholarWins >= 8`, `randomWins <= 2`, `randomLosses >= 5`), not decision-count ordering against a dying random bot.
8. **Environment install gotcha (npm v12+)**:
   `rpg-core` is a GitHub dependency; if `npm ci` fails with `EALLOWGIT`, run `npm ci --allow-git=all` (and keep optional dependencies enabled so `esbuild`'s native binary installs).
