// Verifies that Library District playtest diagnostic scenarios, ablation
// behaviors, and the 8-dimension Gameplay Evaluation Rubric compile and run
// cleanly under core's hidden-information and replay invariants.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { openProject } from "../../engine/project.mjs";
import { core } from "../../engine/game.mjs";
import { perturbedSeat, playVerified } from "../../engine/sim.mjs";
import { analyzeSurface } from "../../engine/analyze.mjs";
import { evaluateRubric } from "../../projects/library-district/playtest/rubric.mjs";

const loadYamls = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => parse(readFileSync(join(dir, f), "utf8")));

let game;
let playtestScenarios;
let playtestBehaviors;

before(async () => {
  ({ game } = await openProject("projects/library-district"));
  const extraScenarios = loadYamls("projects/library-district/playtest/scenarios");
  playtestScenarios = Object.fromEntries(extraScenarios.map((doc) => {
    const loaded = game.loadScenario(doc);
    return [loaded.doc.scenario.id, loaded];
  }));
  const baseBehaviors = loadYamls("projects/library-district/behaviors");
  const extraBehaviors = loadYamls("projects/library-district/playtest/behaviors");
  playtestBehaviors = core.compileBehaviors(game.registry, [...baseBehaviors, ...extraBehaviors]);
});

test("all playtest diagnostic scenarios and ablation behaviors compile and play with zero violations", () => {
  assert.deepEqual(
    Object.keys(playtestScenarios).sort(),
    ["escher-labyrinth", "expedition-tight", "guardian-gauntlet-tight"],
  );
  for (const name of ["shrine_rusher", "walker_only", "blind_fighter"]) {
    assert.ok(playtestBehaviors.byName.has(name), `expected behavior ${name}`);
  }

  for (const [id, scen] of Object.entries(playtestScenarios)) {
    const res = playVerified(game.registry, scen, playtestBehaviors, 1, { player: "scholar" });
    assert.ok(res.record.decisions > 0, `scenario ${id} should take decisions`);
  }

  for (const driver of ["shrine_rusher", "walker_only", "blind_fighter"]) {
    const res = playVerified(game.registry, game.scenarios.expedition, playtestBehaviors, 1, { player: driver });
    assert.ok(res.record.logHash.length === 8, `driver ${driver} should produce a valid logHash`);
  }

  // Deterministic human-proxy reader on Library District
  const scholarSpec = playtestBehaviors.byName.get("scholar");
  const rA = playVerified(game.registry, playtestScenarios["guardian-gauntlet-tight"], playtestBehaviors, 2, {
    player: perturbedSeat(scholarSpec, { spread: 210, intents: ["speak"], name: "reader-mid" }),
  });
  const rB = playVerified(game.registry, playtestScenarios["guardian-gauntlet-tight"], playtestBehaviors, 2, {
    player: perturbedSeat(scholarSpec, { spread: 210, intents: ["speak"], name: "reader-mid" }),
  });
  assert.equal(rA.record.logHash, rB.record.logHash);
});

test("evaluateRubric scores all 8 dimensions on a summary structure", () => {
  const surface = analyzeSurface(game.surface, {
    handSize: 7,
    thresholds: [
      { name: "highSim", op: ">=", value: 165 },
      { name: "midSim", op: ">=", value: 55 },
      { name: "antiSim", op: "<=", value: -105 },
      { name: "paradoxSim", op: "<=", value: -170 },
    ],
  });
  const stubGroup = (scenario, behavior, win) => ({
    scenario,
    behavior,
    matches: 10,
    outcomes: { win, lost: 10 - win },
    decisionsStats: { p50: 40, p90: 60 },
    intents: { speak: 100, step: 200, turn: 50 },
    totalIntents: 350,
    metrics: { steps: 20, words: 10, shrines: 1, guardians: 1, puzzles: 1, forges: 1, mirrors: 1, shifts: 2, paradoxes: 1, roomsVisited: 5 },
    metricStats: { words: { p50: 10 }, steps: { p50: 20 } },
    trajectory: {
      minLucidity: { p50: 14 },
      lucidityLost: { mean: 10 },
      lucidityHealed: { mean: 6 },
      backtrackSteps: { mean: 1 },
      phaseRelicsPicked: { mean: 0.5 },
      tierSpoken: { 1: 60, 2: 30, 3: 10 },
      discoveryModes: { wayshrine_warp: 5, walk_3clues: 5 },
    },
    decisionTension: { speak: { closeCallPct: 40, margin: { p50: 35 }, oracleAgreementPct: 70 } },
  });
  const rubric = evaluateRubric({
    groups: [
      stubGroup("expedition", "scholar", 10),
      stubGroup("expedition", "wayfarer", 10),
      stubGroup("expedition", "iconoclast", 10),
      stubGroup("expedition", "reader-sharp", 9),
      stubGroup("expedition", "reader-mid", 8),
      stubGroup("expedition", "reader-fuzzy", 6),
      stubGroup("expedition", "shrine_rusher", 5),
      stubGroup("expedition", "walker_only", 5),
      stubGroup("expedition", "blind_fighter", 2),
      stubGroup("expedition", "random", 1),
      stubGroup("expedition-tight", "reader-mid", 7),
      stubGroup("expedition-tight", "random", 0),
      stubGroup("guardian-gauntlet-tight", "scholar", 10),
      stubGroup("guardian-gauntlet-tight", "reader-mid", 8),
      stubGroup("guardian-gauntlet-tight", "blind_fighter", 1),
      stubGroup("escher-labyrinth", "scholar", 10),
      stubGroup("escher-labyrinth", "random", 1),
    ],
    surface,
    counterfactuals: { summary: null },
  });
  assert.equal(rubric.dimensions.length, 8);
  assert.ok(rubric.overallScore >= 0 && rubric.overallScore <= 100);
  for (const d of rubric.dimensions) {
    assert.ok(["GREEN", "YELLOW", "RED"].includes(d.grade));
  }
});
