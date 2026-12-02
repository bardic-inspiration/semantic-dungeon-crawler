// Batch simulation, hidden-information enforcement, determinism, and mechanic
// coverage assertions for The Library District, driven through `core.playMatch`.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { openProject } from "../../engine/project.mjs";
import { core } from "../../engine/game.mjs";
import { noisySeat, playVerified, simulateBatch } from "../../engine/sim.mjs";

let game;
before(async () => {
  ({ game } = await openProject("projects/library-district"));
});

test("project loads all five batch scenarios and three core behavior sets", () => {
  assert.deepEqual(
    Object.keys(game.scenarios).sort(),
    ["expedition", "expedition-volatile", "guardian-gauntlet", "puzzle-vault", "wayshrine-triangulation"],
  );
  assert.deepEqual(
    [...game.behaviors.byName.keys()].sort(),
    ["iconoclast", "scholar", "wayfarer"],
  );
});

test("step gate excludes walls and solid blockers from legal options", () => {
  const s = game.openMatch("library-district:gate-check", "expedition");
  // Room 0 start is (3,5) facing North: (3,4) is open, (2,5)/(4,5) open cobble, (3,6) is South Arch (open).
  // Move to (3,3) directly south of the Bookshelf at (3,2): stepping North (dir 0) must be gated out.
  assert.ok(s.act("step", { dir: 0 })); // (3,4)
  assert.ok(s.act("step", { dir: 0 })); // (3,3)
  const stepDirs = s.decision().options.filter((o) => o.intent === "step").map((o) => o.params.dir);
  assert.ok(!stepDirs.includes(0), "stepping into solid Bookshelf at (3,2) must be gated out");
  assert.ok(stepDirs.includes(1), "stepping back to open (3,4) must remain legal");
  assert.equal(s.act("step", { dir: 0 }), false);
});

test("hidden-information enforcement blocks peeking at indexThesis, indexRoomIdx, and unvisited anchors", () => {
  const s = game.openMatch("library-district:hidden-check", "expedition");
  const view = s.match.view("player");
  assert.equal(view.game.indexFound, false);
  assert.equal("indexThesis" in view.game, false, "indexThesis must be omitted from player view before discovery");
  assert.equal("indexRoomIdx" in view.game, false, "indexRoomIdx must be omitted from player view before discovery");

  const rooms = Object.values(view.entities).filter((e) => e.kind === "room").map((e) => e.fields);
  const startRoom = rooms.find((r) => r.idx === 0);
  assert.ok(startRoom?.anchor, "visited starting room anchor must be visible");
  const unvisited = rooms.filter((r) => !r.visited);
  assert.ok(unvisited.length > 0);
  for (const r of unvisited) {
    assert.equal("anchor" in r, false, `unvisited room ${r.idx} anchor must be hidden`);
    assert.equal("indexRoom" in r, false, `unvisited room ${r.idx} indexRoom flag must be hidden`);
  }

  // A cheating behavior trying to read each hidden address must fail closed with RuleError.
  const cheats = [
    ["game.indexThesis", "distance(all.card.first().passage, game.indexThesis)"],
    ["game.indexRoomIdx", "game.indexRoomIdx"],
    ["room.anchor", "distance(all.card.first().passage, all.room.filter(r, !r.visited).first().anchor)"],
  ];
  for (const [label, expr] of cheats) {
    const compiled = core.compileBehaviors(game.registry, [{
      format: 2,
      behaviorSet: { id: "cheat" },
      ruleset: { id: "sdc-crawler", version: "0.1.0" },
      behaviors: { cheater: { scores: { examine: expr } } },
    }]);
    assert.throws(
      () => playVerified(game.registry, game.scenarios.expedition, compiled, 1, { player: "cheater" }),
      (err) => err instanceof core.RuleError && err.message.includes("hidden"),
      `behavior reading ${label} must fail closed with a hidden-information RuleError`,
    );
  }
});

test("noisySeat wrapper is deterministic and preserves replayable logs", () => {
  const scholarSpec = game.behaviors.byName.get("scholar");
  const seatA = noisySeat(new core.UtilitySeat(scholarSpec), { noise: 0.2, name: "scholar~20" });
  const seatB = noisySeat(new core.UtilitySeat(scholarSpec), { noise: 0.2, name: "scholar~20" });
  const runA = playVerified(game.registry, game.scenarios["puzzle-vault"], game.behaviors, 5, { player: seatA });
  const runB = playVerified(game.registry, game.scenarios["puzzle-vault"], game.behaviors, 5, { player: seatB });
  assert.equal(runA.record.logHash, runB.record.logHash);
  assert.equal(runA.record.seats.player.driver, "scholar~20");
});

test("scholar outperforms random on expedition and exercises every major semantic mechanic across the suite", () => {
  const exp = simulateBatch(game, {
    seeds: 10,
    scenarios: ["expedition"],
    behaviors: ["scholar", "wayfarer", "iconoclast", "random"],
  });
  const byBeh = Object.fromEntries(exp.groups.map((g) => [g.behavior, g]));
  const scholarWins = byBeh.scholar.outcomes.win ?? 0;
  const randomWins = byBeh.random.outcomes.win ?? 0;
  const randomLosses = byBeh.random.outcomes.lost ?? 0;
  assert.ok(scholarWins >= 8, `expected scholar >= 8/10 wins on expedition, got ${scholarWins}`);
  assert.ok(randomWins <= 2, `expected random <= 2/10 wins on expedition, got ${randomWins}`);
  assert.ok(scholarWins > randomWins, `expected scholar (${scholarWins}) to outperform random (${randomWins}) on expedition`);
  assert.ok(randomLosses >= 5, `expected random to suffer Lucidity losses (>= 5/10), got ${randomLosses}`);

  // Exact logHash determinism check: re-playing seed 1 reproduces the identical logHash.
  const replayCheck = playVerified(game.registry, game.scenarios.expedition, game.behaviors, 1, { player: "scholar" });
  assert.equal(replayCheck.record.logHash, byBeh.scholar.records[0].logHash);

  // Run focused micro-scenarios + volatile expedition to check survival, subsystems, and feature diversity.
  const focused = simulateBatch(game, {
    seeds: 4,
    scenarios: ["expedition-volatile", "guardian-gauntlet", "puzzle-vault", "wayshrine-triangulation"],
    behaviors: ["scholar", "wayfarer", "iconoclast", "random"],
  });
  const group = (scen, beh) => focused.groups.find((g) => g.scenario === scen && g.behavior === beh);

  assert.ok((group("expedition-volatile", "scholar").outcomes.win ?? 0) >= 3, "scholar should survive and win volatile expeditions");
  assert.equal(group("guardian-gauntlet", "iconoclast").outcomes.win, 4, "iconoclast should clear all 4 guardian stances");
  assert.equal(group("guardian-gauntlet", "scholar").outcomes.win, 4, "scholar should clear all 4 guardian stances");
  assert.equal(group("guardian-gauntlet", "random").outcomes.win ?? 0, 0, "random should not clear the guardian gauntlet");
  assert.equal(group("puzzle-vault", "scholar").outcomes.win, 4, "scholar should solve all 4 vault puzzles");
  assert.equal(group("puzzle-vault", "wayfarer").outcomes.win, 4, "wayfarer should solve all 4 vault puzzles");
  assert.equal(group("puzzle-vault", "random").outcomes.win ?? 0, 0, "random should not solve the puzzle vault");
  assert.ok((group("wayshrine-triangulation", "wayfarer").outcomes.win ?? 0) >= 3, "wayfarer should triangulate via wayshrines");

  // Verify every major interaction registers non-zero usage across the suite.
  const allGames = [...exp.groups, ...focused.groups].flatMap((g) => g.finalGames);
  const sum = (field) => allGames.reduce((acc, st) => acc + (st[field] ?? 0), 0);
  const cluesTotal = allGames.reduce((acc, st) => acc + (st.cluesFound?.length ?? 0), 0);

  assert.ok(sum("shrinesUsed") > 0, "Wayshrines must register non-zero usage");
  assert.ok(sum("guardiansCleared") > 0, "Guardians must register non-zero usage");
  assert.ok(sum("puzzlesSolved") > 0, "Puzzles must register non-zero usage");
  assert.ok(sum("forgesDone") > 0, "Braziers must register non-zero usage");
  assert.ok(sum("mirrorsUsed") > 0, "Mirrors must register non-zero usage");
  assert.ok(sum("shiftCount") > 0, "Escher Shifts must register non-zero usage");
  assert.ok(sum("paradoxes") > 0, "Paradox Surges must register non-zero usage");
  assert.ok(cluesTotal > 0, "Bookshelf/puzzle Clues must register non-zero usage");
});
