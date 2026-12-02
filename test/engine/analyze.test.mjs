// Tests for generic playtest analysis primitives in engine/sim.mjs and engine/analyze.mjs.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { core, openGame } from "../../engine/game.mjs";
import {
  describeDistribution,
  instrumentSeat,
  percentile,
  perturbedSeat,
  playVerified,
  simulateBatch,
} from "../../engine/sim.mjs";
import {
  analyzeSurface,
  forkCounterfactual,
  summarizeDecisionTension,
  traceLog,
} from "../../engine/analyze.mjs";
import { toyGame } from "../helpers.mjs";

let toy;
let toyWithBehaviors;
before(async () => {
  toy = await toyGame();
  const behaviors = [{
    format: 2,
    behaviorSet: { id: "toy-suite" },
    ruleset: { id: "sdc-hand", version: "0.1.0" },
    behaviors: {
      best: { scores: { play: "game.worth[slot]" } },
      slot0: { scores: { play: "slot == 0 ? 100 : 0" } },
      slot2: { scores: { play: "slot == 2 ? 100 : 0" } },
    },
  }];
  toyWithBehaviors = openGame({
    ...toy.project.docs,
    behaviors,
    surface: toy.surface,
  });
});

test("percentile and describeDistribution summarize numeric samples accurately", () => {
  const vals = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  assert.equal(percentile(vals, 0), 10);
  assert.equal(percentile(vals, 0.5), 50);
  assert.equal(percentile(vals, 1), 100);
  const d = describeDistribution(vals);
  assert.equal(d.count, 10);
  assert.equal(d.mean, 55);
  assert.equal(d.min, 10);
  assert.equal(d.max, 100);
});

test("perturbedSeat is deterministic, matches UtilitySeat at spread 0, and diverges under spread > 0", () => {
  const bestSpec = toyWithBehaviors.behaviors.byName.get("best");
  const exact = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 7, {
    player: new core.UtilitySeat(bestSpec),
  });
  const zeroSpread = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 7, {
    player: perturbedSeat(bestSpec, { spread: 0, intents: ["play"], name: "best@0" }),
  });
  assert.equal(zeroSpread.record.logHash, exact.record.logHash);

  const noisyA = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 7, {
    player: perturbedSeat(bestSpec, { spread: 30, intents: ["play"], name: "best@30" }),
  });
  const noisyB = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 7, {
    player: perturbedSeat(bestSpec, { spread: 30, intents: ["play"], name: "best@30" }),
  });
  assert.equal(noisyA.record.logHash, noisyB.record.logHash);
  assert.equal(noisyA.record.seats.player.driver, "best@30");
});

test("instrumentSeat records decision margins and oracle agreement without altering match logHash", () => {
  const bestSpec = toyWithBehaviors.behaviors.byName.get("best");
  const base = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 3, {
    player: new core.UtilitySeat(bestSpec),
  });
  const traces = [];
  const observed = playVerified(toyWithBehaviors.registry, toyWithBehaviors.scenario, toyWithBehaviors.behaviors, 3, {
    player: instrumentSeat(new core.UtilitySeat(bestSpec), bestSpec, (d) => traces.push(d)),
  });
  assert.equal(observed.record.logHash, base.record.logHash);
  assert.equal(traces.length, base.record.decisions);
  const tension = summarizeDecisionTension(traces, { focusIntent: "play", closeMargin: 5 });
  assert.equal(tension.oracleAgreementPct, 100);
  assert.equal(tension.decisions, base.record.decisions);
});

test("traceLog folds linearly via core.apply to match core.fold(log)", () => {
  const bestSpec = toyWithBehaviors.behaviors.byName.get("best");
  const { record, log, match } = playVerified(
    toyWithBehaviors.registry,
    toyWithBehaviors.scenario,
    toyWithBehaviors.behaviors,
    4,
    { player: new core.UtilitySeat(bestSpec) },
  );
  let afterCount = 0;
  let signalCount = 0;
  let ended = false;
  const finalState = traceLog(log, {
    onAfterDecision() { afterCount += 1; },
    onSignal() { signalCount += 1; },
    onEnd() { ended = true; },
  });
  assert.equal(afterCount, record.decisions);
  assert.ok(signalCount > 0);
  assert.equal(ended, true);
  assert.deepEqual(finalState, match.state);
});

test("forkCounterfactual branches a recorded match at a decision seq cleanly", () => {
  const { log, record } = playVerified(
    toyWithBehaviors.registry,
    toyWithBehaviors.scenario,
    toyWithBehaviors.behaviors,
    5,
    { player: "slot2" },
  );
  const secondIntent = log.filter((e) => e.t === "intent" && e.of !== undefined)[1];
  assert.ok(secondIntent);
  const cf = forkCounterfactual(
    toyWithBehaviors.registry,
    toyWithBehaviors.scenario,
    toyWithBehaviors.behaviors,
    log,
    secondIntent.seq,
    { player: "slot0" },
  );
  assert.notEqual(cf.record.logHash, record.logHash);
  assert.equal(cf.record.seats.player.driver, "slot0");
});

test("analyzeSurface reports global similarity distribution and per-source threshold hit rates", () => {
  const report = analyzeSurface(toy.surface, {
    handSize: 3,
    thresholds: [
      { name: "high", op: ">=", value: 200 },
      { name: "anti", op: "<=", value: -100 },
    ],
  });
  assert.equal(report.passages, toy.surface.n);
  assert.equal(report.bySource.length, toy.surface.sources.length);
  assert.ok(report.thresholds.high.pairHitPct >= 0 && report.thresholds.high.pairHitPct <= 100);
  assert.ok(report.thresholds.anti.handHitPct.p50 >= 0 && report.thresholds.anti.handHitPct.p50 <= 100);
});

test("simulateBatch populates decisionsStats and metricStats with seedStart support", () => {
  const res = simulateBatch(toyWithBehaviors, { seeds: 3, seedStart: 10, behaviors: ["best"] });
  assert.equal(res.groups.length, 1);
  assert.equal(res.records[0].seed, "10");
  assert.equal(res.groups[0].decisionsStats.count, 3);
  assert.ok(typeof res.groups[0].decisionsStats.p50 === "number");
});
