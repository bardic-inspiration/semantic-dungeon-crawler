// Ruleset-agnostic playtest analysis utilities built on `core` logs, `core.fork`,
// `core.apply`, and embedding surfaces. Contains no game-specific code.
import { core } from "./game.mjs";
import { describeDistribution, percentile } from "./sim.mjs";
import { mulberry32 } from "./random.mjs";

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

function applyFast(state, event) {
  switch (event.t) {
    case "seed":
      state.rng = event.rng;
      break;
    case "global":
      state.game[event.field] = event.value;
      break;
    case "create":
      state.entities[event.id] = { kind: event.kind, fields: { ...event.fields } };
      state.nextId += 1;
      break;
    case "set": {
      const entity = state.entities[event.id];
      if (!entity) throw new Error(`set on missing entity "${event.id}"`);
      if (event.key === undefined) entity.fields[event.field] = event.value;
      else entity.fields[event.field] = { ...entity.fields[event.field], [event.key]: event.value };
      break;
    }
    case "destroy":
      delete state.entities[event.id];
      for (const rel of Object.keys(state.links)) {
        state.links[rel] = state.links[rel].filter(([from, to]) => from !== event.id && to !== event.id);
      }
      break;
    case "ground": {
      const k = `${event.at.x},${event.at.y}`;
      if (!state.ground[k]) state.ground[k] = {};
      state.ground[k][event.layer] = event.value;
      break;
    }
    case "link":
      (state.links[event.rel] ??= []).push([event.from, event.to]);
      break;
    case "unlink":
      state.links[event.rel] = (state.links[event.rel] ?? []).filter(
        ([from, to]) => from !== event.from || to !== event.to,
      );
      break;
    case "roll":
      state.rng = event.rng;
      break;
    case "end":
      state.ended = event.outcome;
      break;
    case "intent":
      if (event.rng !== undefined) state.streams[event.seat] = event.rng;
      break;
    case "signal":
      break;
  }
}

function shallowCloneState(state) {
  const entities = {};
  for (const [id, ent] of Object.entries(state.entities)) {
    entities[id] = { kind: ent.kind, fields: { ...ent.fields } };
  }
  return {
    ...state,
    game: { ...state.game },
    entities,
  };
}

/**
 * Walks a `core` event log in a single linear pass, invoking callbacks at each
 * decision boundary and after each decision finishes resolving.
 *
 * Callbacks:
 *   onBeforeDecision({ seq, decisionIndex, event, state })
 *   onAfterDecision({ seq, decisionIndex, event, prevState, state, events })
 *   onSignal({ seq, event, state })
 *   onEnd({ seq, event, state })
 */
export function traceLog(log, callbacks = {}) {
  const { onBeforeDecision, onAfterDecision, onSignal, onEnd } = callbacks;
  const state = core.emptyState();
  let decisionIndex = -1;
  let currentDecision = null;
  let prevDecisionState = null;
  let turnEvents = [];

  const flushDecision = () => {
    if (!currentDecision) return;
    if (onAfterDecision) {
      onAfterDecision({
        seq: currentDecision.seq,
        decisionIndex,
        event: currentDecision,
        prevState: prevDecisionState,
        state,
        events: turnEvents,
      });
    }
    currentDecision = null;
    prevDecisionState = null;
    turnEvents = [];
  };

  for (let i = 0; i < log.length; i++) {
    const event = log[i];
    if (event.t === "intent" && event.of !== undefined) {
      flushDecision();
      decisionIndex += 1;
      prevDecisionState = onAfterDecision ? shallowCloneState(state) : null;
      if (onBeforeDecision) {
        onBeforeDecision({ seq: event.seq ?? i, decisionIndex, event, state });
      }
      currentDecision = event;
      applyFast(state, event);
      turnEvents = [event];
      continue;
    }

    applyFast(state, event);
    if (currentDecision) turnEvents.push(event);
    if (event.t === "signal" && onSignal) {
      onSignal({ seq: event.seq ?? i, event, state });
    }
    if (event.t === "end") {
      flushDecision();
      if (onEnd) onEnd({ seq: event.seq ?? i, event, state });
    }
  }
  flushDecision();
  return state;
}

/**
 * Forks a recorded match at decision entry `seq`, runs the remainder under
 * `altBind` (using `core.bindSeats`), verifies invariants and log folding,
 * and returns the counterfactual `{ record, log, match, forkSeq }`.
 */
export function forkCounterfactual(registry, scenario, behaviors, log, seq, altBind = {}) {
  const forked = core.fork(registry, scenario, log, seq);
  const seats = core.bindSeats(scenario, behaviors, altBind);
  const { log: newLog } = forked.run(seats);
  const violations = forked.violations();
  if (violations.length > 0) {
    throw new Error(
      `forked match ${scenario.doc.scenario.id} at seq ${seq} failed invariants: ${violations.map((v) => `${v.entity}: ${v.message}`).join("; ")}`,
    );
  }
  if (JSON.stringify(core.fold(newLog)) !== JSON.stringify(forked.state)) {
    throw new Error(`forked match ${scenario.doc.scenario.id} at seq ${seq}: fold(log) != state`);
  }
  const drivers = Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, seat.name ?? "unknown"]));
  const record = core.summarize(registry, scenario, newLog, drivers);
  return { forkSeq: seq, record, log: newLog, match: forked };
}

/** Summarizes decision-level tension traces collected via `instrumentSeat`. */
export function summarizeDecisionTension(decisions, { focusIntent = null, closeMargin = 40 } = {}) {
  const filtered = focusIntent ? decisions.filter((d) => d.chosenIntent === focusIntent) : decisions;
  const multi = filtered.filter((d) => (focusIntent ? d.sameIntentCount > 1 : d.optionCount > 1));
  const margins = multi
    .map((d) => (focusIntent ? d.sameIntentMargin : d.margin))
    .filter((v) => typeof v === "number" && Number.isFinite(v));
  const regrets = multi
    .map((d) => (focusIntent ? d.sameIntentRegret : d.regret))
    .filter((v) => typeof v === "number" && Number.isFinite(v));
  const oracleChecks = filtered.filter((d) => d.agreedWithOracle !== null);
  const oracleAgreed = oracleChecks.filter((d) => d.agreedWithOracle).length;
  const closeCalls = margins.filter((m) => m <= closeMargin).length;
  return {
    decisions: filtered.length,
    multiOptionDecisions: multi.length,
    oracleAgreementPct: oracleChecks.length > 0 ? round1((oracleAgreed / oracleChecks.length) * 100) : null,
    closeCallPct: margins.length > 0 ? round1((closeCalls / margins.length) * 100) : 0,
    margin: describeDistribution(margins.map((m) => Math.round(m))),
    regret: describeDistribution(regrets.map((r) => Math.round(r))),
  };
}

/**
 * Computes semantic similarity distributions and empirical threshold hit rates
 * across an embedding surface (matching `host.mjs`: `sim = 1000 - distance`).
 *
 * `thresholds` is an array of `{ name, op: ">=" | "<=", value }`.
 */
export function analyzeSurface(surface, { thresholds = [], handSize = 7, handSamples = 400, seed = 42 } = {}) {
  const { n, dim, vectors, norms, passages, sources } = surface;
  const sim = (a, b) => {
    if (a === b) return 1000;
    let dot = 0;
    for (let d = 0, i = a * dim, j = b * dim; d < dim; d++) dot += vectors[i + d] * vectors[j + d];
    const cos = dot / (norms[a] * norms[b]);
    const dist = Math.round((1 - Math.max(-1, Math.min(1, cos))) * 1000);
    return 1000 - dist;
  };

  // Precompute full n x n similarity matrix (fast for hundreds of passages).
  const matrix = new Int16Array(n * n);
  const allPairs = [];
  for (let i = 0; i < n; i++) {
    matrix[i * n + i] = 1000;
    for (let j = i + 1; j < n; j++) {
      const s = sim(i, j);
      matrix[i * n + j] = s;
      matrix[j * n + i] = s;
      allPairs.push(s);
    }
  }

  const check = (value, t) => (t.op === "<=" ? value <= t.value : value >= t.value);

  // Per-passage pairwise hit rates & exact probability that a random hand of
  // `handSize` distinct other passages contains at least one hit.
  const passageStats = [];
  const sourceAccum = sources.map((src, idx) => ({
    index: idx,
    title: src.title ?? `source ${idx}`,
    group: src.group ?? "default",
    count: 0,
    withinPairs: [],
    crossPairs: [],
    thresholdPairSums: Object.fromEntries(thresholds.map((t) => [t.name, 0])),
    thresholdHandSums: Object.fromEntries(thresholds.map((t) => [t.name, 0])),
  }));

  // Exact hypergeometric probability: 1 - C(N-1-k, h) / C(N-1, h)
  const handHitProb = (hits, poolSize, h) => {
    if (hits <= 0) return 0;
    if (hits >= poolSize - h + 1) return 1;
    let miss = 1;
    for (let i = 0; i < h; i++) {
      miss *= (poolSize - hits - i) / (poolSize - i);
    }
    return 1 - miss;
  };

  for (let i = 0; i < n; i++) {
    const srcIdx = passages[i].s;
    const acc = sourceAccum[srcIdx];
    acc.count += 1;
    const counts = Object.fromEntries(thresholds.map((t) => [t.name, 0]));
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const s = matrix[i * n + j];
      if (j > i) {
        if (passages[j].s === srcIdx) acc.withinPairs.push(s);
        else {
          acc.crossPairs.push(s);
          sourceAccum[passages[j].s].crossPairs.push(s);
        }
      }
      for (const t of thresholds) {
        if (check(s, t)) counts[t.name] += 1;
      }
    }
    const pairRates = {};
    const handRates = {};
    for (const t of thresholds) {
      const pr = counts[t.name] / Math.max(1, n - 1);
      const hr = handHitProb(counts[t.name], n - 1, handSize);
      pairRates[t.name] = round2(pr * 100);
      handRates[t.name] = round2(hr * 100);
      acc.thresholdPairSums[t.name] += pr;
      acc.thresholdHandSums[t.name] += hr;
    }
    passageStats.push({
      id: i,
      source: srcIdx,
      group: sources[srcIdx]?.group ?? "default",
      text: passages[i].t,
      token: passages[i].k ?? null,
      pairRates,
      handRates,
    });
  }

  // Global threshold summaries + hardest/easiest passages per threshold.
  const thresholdSummary = {};
  for (const t of thresholds) {
    const hitPairs = allPairs.filter((v) => check(v, t)).length;
    const sortedByHand = [...passageStats].sort((a, b) => a.handRates[t.name] - b.handRates[t.name]);
    const handVals = passageStats.map((p) => p.handRates[t.name]);
    thresholdSummary[t.name] = {
      rule: `${t.op} ${t.value}`,
      pairHitPct: round2((hitPairs / Math.max(1, allPairs.length)) * 100),
      handHitPct: describeDistribution(handVals),
      passagesBelow50PctHand: passageStats.filter((p) => p.handRates[t.name] < 50).length,
      passagesAtZeroHits: passageStats.filter((p) => p.pairRates[t.name] === 0).length,
      hardest: sortedByHand.slice(0, 3).map((p) => ({
        id: p.id,
        source: sources[p.source]?.title ?? p.source,
        handHitPct: p.handRates[t.name],
        pairHitPct: p.pairRates[t.name],
        text: p.text,
      })),
      easiest: sortedByHand.slice(-3).reverse().map((p) => ({
        id: p.id,
        source: sources[p.source]?.title ?? p.source,
        handHitPct: p.handRates[t.name],
        pairHitPct: p.pairRates[t.name],
        text: p.text,
      })),
    };
  }

  // Optional dual-anchor bridge test (relevant for midpoint/lectern mechanics).
  const rand = mulberry32(seed);
  const bridgeSims = [];
  for (let s = 0; s < handSamples; s++) {
    const a = Math.floor(rand() * n);
    let b = Math.floor(rand() * n);
    if (b === a) b = (b + 1) % n;
    let bestCombined = -Infinity;
    let bestMin = -Infinity;
    for (let k = 0; k < handSize; k++) {
      const c = Math.floor(rand() * n);
      const sa = matrix[c * n + a];
      const sb = matrix[c * n + b];
      if (sa + sb > bestCombined) {
        bestCombined = sa + sb;
        bestMin = Math.min(sa, sb);
      }
    }
    bridgeSims.push({ bestCombined, bestMin });
  }

  const bySource = sourceAccum.map((acc) => ({
    index: acc.index,
    title: acc.title,
    group: acc.group,
    passages: acc.count,
    withinMeanSim: round1(acc.withinPairs.reduce((s, v) => s + v, 0) / Math.max(1, acc.withinPairs.length)),
    crossMeanSim: round1(acc.crossPairs.reduce((s, v) => s + v, 0) / Math.max(1, acc.crossPairs.length)),
    pairHitPct: Object.fromEntries(thresholds.map((t) => [t.name, round1((acc.thresholdPairSums[t.name] / Math.max(1, acc.count)) * 100)])),
    handHitPct: Object.fromEntries(thresholds.map((t) => [t.name, round1((acc.thresholdHandSums[t.name] / Math.max(1, acc.count)) * 100)])),
  }));

  return {
    passages: n,
    dim,
    handSize,
    globalSim: {
      ...describeDistribution(allPairs),
      p05: percentile(allPairs, 0.05),
      p25: percentile(allPairs, 0.25),
      p75: percentile(allPairs, 0.75),
      p95: percentile(allPairs, 0.95),
    },
    thresholds: thresholdSummary,
    bySource,
    dualAnchorBridge: {
      samples: handSamples,
      bestCombined: describeDistribution(bridgeSims.map((x) => x.bestCombined)),
      bestMin: describeDistribution(bridgeSims.map((x) => x.bestMin)),
    },
  };
}
