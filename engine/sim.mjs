// Plays a project many times to test balance, variety, and determinism:
//   - Throughline's `hand` strategies (`strategies`, `playOut`, `simulate`)
//   - Generic `core` batch simulation (`playVerified`, `simulateBatch`, `noisySeat`)
import { core } from "./game.mjs";
import { hashText, mulberry32 } from "./random.mjs";

export const strategies = {
  // Always plays the passage worth most: the floor on move count.
  best: (view) => view.worth.indexOf(Math.max(...view.worth)),
  // Plays at random.
  random: (view, rand) => Math.floor(rand() * view.hand.length),
  // Reads imperfectly: the true worth plus noise.
  reader: (view, rand) => {
    const guess = view.worth.map((w) => w + (rand() - 0.5) * 18);
    return guess.indexOf(Math.max(...guess));
  },
  // Ignores the words and stays with the source it last played.
  sameSource: (view, rand, surface) => {
    const last = view.trail.at(-1);
    const source = last === undefined ? -1 : surface.passages[last].s;
    const same = view.hand.flatMap((p, i) => (surface.passages[p].s === source ? [i] : []));
    return same.length ? same[Math.floor(rand() * same.length)] : Math.floor(rand() * view.hand.length);
  },
};

/** One game: the number of moves, and whether it reached an end the scenario declares. */
export function playOut(game, seed, strategy, { cap = 40 } = {}) {
  const session = game.start(seed);
  const rand = mulberry32(hashText(String(seed)) + 9000);
  let view = session.view();
  while (!view.ended && view.trail.length < cap) {
    session.play(strategy(view, rand, game.surface));
    view = session.view();
  }
  return { moves: view.trail.length, won: Boolean(view.ended) && view.ended.result === "win", session };
}

/** Plays `games` games per strategy and returns a row of figures for each. */
export function simulate(game, { games = 60, cap = 40, only = Object.keys(strategies) } = {}) {
  return only.map((name) => {
    const moves = [];
    let wins = 0;
    for (let g = 0; g < games; g++) {
      const result = playOut(game, 1000 + g, strategies[name], { cap });
      if (result.won) wins++;
      moves.push(result.won ? result.moves : Infinity);
    }
    moves.sort((a, b) => a - b);
    const at = (p) => moves[Math.min(games - 1, Math.floor(games * p))];
    const show = (m) => (Number.isFinite(m) ? m : `>${cap}`);
    return { strategy: name, wins: `${wins}/${games}`, p10: show(at(0.1)), median: show(at(0.5)), p90: show(at(0.9)) };
  });
}

// ── Generic `core` batch simulator ───────────────────────────────────────────

const mean = (values) => (values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length);
const round1 = (value) => Math.round(value * 10) / 10;
const outcomeLabel = (record) =>
  ["result", "winner"].flatMap((k) => (k in record.outcome ? [String(record.outcome[k])] : [])).join(": ") || "unknown";

/** Nearest-rank percentile `p` in [0, 1] for a numeric array. */
export function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

/** Distribution summary for a numeric sample. */
export function describeDistribution(values) {
  if (values.length === 0) return { count: 0, mean: 0, min: 0, p10: 0, p50: 0, p90: 0, max: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))];
  return {
    count: sorted.length,
    mean: round1(mean(sorted)),
    min: sorted[0],
    p10: at(0.1),
    p50: at(0.5),
    p90: at(0.9),
    max: sorted[sorted.length - 1],
  };
}

/** Deterministic noisy wrapper around any core Seat, drawing solely from `request.pick()`. */
export function noisySeat(seat, { noise = 0.15, name } = {}) {
  const threshold = Math.round(Math.max(0, Math.min(1, noise)) * 1000);
  return {
    name: name ?? `${seat.name ?? "seat"}~${Math.round(noise * 100)}`,
    choose(request) {
      if (request.options.length > 1 && threshold > 0 && request.pick(1000) < threshold) {
        return request.pick(request.options.length);
      }
      return seat.choose(request);
    },
  };
}

/**
 * Deterministic score-perturbation driver around a compiled `core` behavior.
 *
 * Adds zero-mean triangular noise of amplitude `±spread` (drawn solely via
 * `request.pick()`) to `request.scores(behavior)`. When `intents` is given and
 * `scope === "within-intent"` (the default), non-listed intents are chosen
 * cleanly while choices *within* a listed intent (e.g., picking which card to
 * play/speak) reflect imperfect judgment proportional to score proximity.
 */
export function perturbedSeat(behavior, { spread = 120, intents = null, scope = "within-intent", name } = {}) {
  const intentSet = intents ? new Set(Array.isArray(intents) ? intents : [intents]) : null;
  const pickMax = (indices, scores, request) => {
    let best = -Infinity;
    const ties = [];
    for (const i of indices) {
      const s = scores[i];
      if (s > best) {
        best = s;
        ties.length = 0;
        ties.push(i);
      } else if (s === best) {
        ties.push(i);
      }
    }
    return ties.length === 1 ? ties[0] : ties[request.pick(ties.length)];
  };
  const noiseSample = (request) => ((request.pick(1001) + request.pick(1001)) / 1000 - 1) * spread;

  return {
    name: name ?? `${behavior.name ?? "behavior"}@${spread}`,
    choose(request) {
      const n = request.options.length;
      if (n <= 1) return 0;
      const base = request.scores(behavior);
      const allIndices = Array.from({ length: n }, (_, i) => i);
      if (spread <= 0) return pickMax(allIndices, base, request);

      if (intentSet && scope === "within-intent") {
        const bestBase = pickMax(allIndices, base, request);
        const topIntent = request.options[bestBase].intent;
        if (!intentSet.has(topIntent)) return bestBase;
        const candidates = allIndices.filter((i) => request.options[i].intent === topIntent);
        if (candidates.length <= 1) return bestBase;
        const noisy = base.slice();
        for (const i of candidates) noisy[i] = base[i] + noiseSample(request);
        return pickMax(candidates, noisy, request);
      }

      const noisy = base.map((s, i) =>
        !intentSet || intentSet.has(request.options[i].intent) ? s + noiseSample(request) : s,
      );
      return pickMax(allIndices, noisy, request);
    },
  };
}

/**
 * Transparent observer wrapper around any `Seat`. Evaluates `referenceBehavior`
 * on every decision without touching `request.pick()` or altering the choice,
 * calling `onDecision(info)` with score margin and oracle-agreement metrics.
 */
export function instrumentSeat(seat, referenceBehavior, onDecision) {
  return {
    name: seat.name ?? "custom",
    choose(request) {
      const scores = referenceBehavior ? request.scores(referenceBehavior) : null;
      const chosenIndex = seat.choose(request);
      if (onDecision) {
        const chosenOpt = request.options[chosenIndex];
        let topScore = 0;
        let secondScore = 0;
        let chosenScore = 0;
        let sameIntentTop = -Infinity;
        let sameIntentSecond = -Infinity;
        let sameIntentCount = 0;
        let agreedWithOracle = null;
        if (scores && scores.length > 0) {
          let best = -Infinity;
          let second = -Infinity;
          for (let i = 0; i < scores.length; i++) {
            const s = scores[i];
            if (s >= best) {
              second = best;
              best = s;
            } else if (s > second) {
              second = s;
            }
            if (request.options[i].intent === chosenOpt.intent) {
              sameIntentCount++;
              if (s >= sameIntentTop) {
                sameIntentSecond = sameIntentTop;
                sameIntentTop = s;
              } else if (s > sameIntentSecond) {
                sameIntentSecond = s;
              }
            }
          }
          topScore = best;
          secondScore = Number.isFinite(second) ? second : best;
          chosenScore = scores[chosenIndex];
          agreedWithOracle = chosenScore >= best - 1e-9;
        }
        onDecision({
          seat: request.seat,
          optionCount: request.options.length,
          chosenIndex,
          chosenIntent: chosenOpt.intent,
          chosenParams: chosenOpt.params,
          topScore,
          secondScore,
          margin: topScore - secondScore,
          chosenScore,
          regret: topScore - chosenScore,
          sameIntentCount,
          sameIntentMargin: sameIntentCount > 1 ? sameIntentTop - sameIntentSecond : null,
          sameIntentRegret: sameIntentCount > 1 ? sameIntentTop - chosenScore : null,
          agreedWithOracle,
        });
      }
      return chosenIndex;
    },
  };
}

/**
 * Plays one match through `core.playMatch`, enforcing zero `match.violations()`
 * and exact `fold(log) == match.state` replay agreement.
 */
export function playVerified(registry, scenario, behaviors, seed, bind = {}) {
  const seats = core.bindSeats(scenario, behaviors, bind);
  const started = performance.now();
  const { record, log, match } = core.playMatch(registry, scenario, seed, seats);
  const ms = performance.now() - started;
  const violations = match.violations();
  if (violations.length > 0) {
    throw new Error(
      `match ${scenario.doc.scenario.id} seed ${seed} failed invariants: ${violations.map((v) => `${v.entity}: ${v.message}`).join("; ")}`,
    );
  }
  if (JSON.stringify(core.fold(log)) !== JSON.stringify(match.state)) {
    throw new Error(`match ${scenario.doc.scenario.id} seed ${seed}: folding the log did not give the final state`);
  }
  return { record, log, match, ms };
}

function bindingFor(scenario, driver) {
  const bind = {};
  for (const [seatId, spec] of Object.entries(scenario.doc.seats)) {
    if (spec.referee) continue;
    bind[seatId] = driver === "random" ? new core.RandomSeat() : driver;
  }
  return bind;
}

/**
 * Runs a `(scenario × behavior × seed)` matrix through `core.playMatch` and
 * returns formatted summary `rows`, raw `records` (for `matches.jsonl`), and
 * structured per-group telemetry in `groups`.
 */
export function simulateBatch(game, { seeds = 40, seedStart = 1, scenarios, behaviors, onMatch } = {}) {
  const allScenarioIds = Object.keys(game.scenarios ?? { [game.scenario.doc.scenario.id]: game.scenario });
  const scenarioMap = game.scenarios ?? { [game.scenario.doc.scenario.id]: game.scenario };
  const scenarioIds = scenarios
    ? (Array.isArray(scenarios) ? scenarios : [scenarios])
    : allScenarioIds;
  for (const id of scenarioIds) {
    if (!scenarioMap[id]) throw new Error(`unknown scenario "${id}" (available: ${allScenarioIds.join(", ")})`);
  }

  const defaultBehaviors = [...(game.behaviors?.byName?.keys() ?? []), "random"];
  const behaviorList = behaviors
    ? (Array.isArray(behaviors) ? behaviors : [behaviors])
    : defaultBehaviors;

  const seedList = Array.isArray(seeds) ? seeds : Array.from({ length: seeds }, (_, i) => seedStart + i);
  const records = [];
  const groups = [];
  const metricKeys = [];
  const metricKeySet = new Set();

  for (const scenarioId of scenarioIds) {
    const scenario = scenarioMap[scenarioId];
    for (const driver of behaviorList) {
      const behaviorName = typeof driver === "string" ? driver : (driver.name ?? "custom");
      const bind = bindingFor(scenario, driver);
      const played = [];
      const finalGames = [];
      let totalMs = 0;

      for (const seed of seedList) {
        const res = playVerified(game.registry, scenario, game.behaviors, seed, bind);
        played.push(res.record);
        finalGames.push(res.match.state.game);
        totalMs += res.ms;
        for (const [key, value] of Object.entries(res.record.outcome)) {
          if (key === "result" || key === "winner" || typeof value !== "number") continue;
          if (!metricKeySet.has(key)) {
            metricKeySet.add(key);
            metricKeys.push(key);
          }
        }
        if (onMatch) onMatch({ scenarioId, behaviorName, seed, ...res });
      }
      records.push(...played);

      const outcomes = {};
      const intents = {};
      let totalIntents = 0;
      for (const record of played) {
        const key = outcomeLabel(record);
        outcomes[key] = (outcomes[key] ?? 0) + 1;
        for (const seat of Object.values(record.seats)) {
          for (const [intent, count] of Object.entries(seat.intents)) {
            intents[intent] = (intents[intent] ?? 0) + count;
            totalIntents += count;
          }
        }
      }

      const metrics = {};
      const metricStats = {};
      for (const key of metricKeys) {
        const vals = played.map((r) => r.outcome[key]).filter((v) => typeof v === "number");
        if (vals.length > 0) {
          metrics[key] = round1(mean(vals));
          metricStats[key] = describeDistribution(vals);
        }
      }

      const decisionVals = played.map((r) => r.decisions);
      groups.push({
        scenario: scenarioId,
        behavior: behaviorName,
        matches: played.length,
        records: played,
        finalGames,
        outcomes,
        meanDecisions: Math.round(mean(decisionVals)),
        decisionsStats: describeDistribution(decisionVals),
        meanOptions: round1(mean(played.map((r) => r.options.mean))),
        maxOptions: Math.max(0, ...played.map((r) => r.options.max)),
        forcedRate: round1(
          (played.reduce((s, r) => s + r.forced, 0) / Math.max(1, played.reduce((s, r) => s + r.decisions, 0))) * 100,
        ),
        intents,
        totalIntents,
        metrics,
        metricStats,
        msPerMatch: round1(totalMs / Math.max(1, played.length)),
      });
    }
  }

  // Recompute group metrics once all metricKeys are discovered across the batch.
  const rows = groups.map((g) => {
    const intentSummary = Object.entries(g.intents)
      .sort(([, a], [, b]) => b - a)
      .map(([name, count]) => `${name} ${Math.round((count / Math.max(1, g.totalIntents)) * 100)}%`)
      .join(", ");
    const outcomeSummary = Object.entries(g.outcomes)
      .sort(([, a], [, b]) => b - a)
      .map(([k, n]) => `${k} ${n}`)
      .join(", ");
    const row = {
      scenario: g.scenario,
      behavior: g.behavior,
      outcomes: outcomeSummary,
      decisions: `${g.decisionsStats.p50} (p90:${g.decisionsStats.p90})`,
      options: `${g.meanOptions}/${g.maxOptions}`,
      intents: intentSummary,
    };
    for (const key of metricKeys) {
      const vals = g.records.map((r) => r.outcome[key]).filter((v) => typeof v === "number");
      row[key] = vals.length > 0 ? round1(mean(vals)) : "-";
    }
    row["ms/match"] = g.msPerMatch;
    return row;
  });

  return { rows, records, groups };
}
