// End-to-end verification of The Library District: its occult/folk/poetry/
// metaphysics surface, the `sdc-crawler` core ruleset, semantic responsiveness,
// Escher shifts, replayability, and the tightly-compressed single-file HTML.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openProject } from "../../engine/project.mjs";
import { core } from "../../engine/game.mjs";

let game, project;
before(async () => {
  ({ game, project } = await openProject("projects/library-district"));
});

test("the wizard's library surface holds 9 books across 4 wings with extracted tokens", () => {
  assert.equal(game.surface.sources.length, 9);
  assert.equal(game.surface.n, 405);
  assert.equal(game.surface.dim, 72);
  assert.deepEqual(
    [...new Set(game.surface.sources.map((s) => s.group))],
    ["arcana", "folklore", "poetry", "metaphysics"],
  );
  assert.ok(game.surface.passages.every((p) => typeof p.k === "string" && p.k.length >= 3));
});

test("starting hand has 7 cards (5 cantrips, 2 found) and never runs out", () => {
  const s = game.openMatch("library-district:test-hand");
  const cards = () => Object.values(s.state().entities).filter((e) => e.kind === "card").map((e) => e.fields);
  const initial = cards();
  assert.equal(initial.length, 7);
  assert.equal(initial.filter((c) => c.tier === 1).length, 5);
  assert.equal(initial.filter((c) => c.tier === 2).length, 2);
  assert.deepEqual(s.match.violations(), []);

  // Speak 20 words in a row onto the street: hand must always stay 7 cards.
  for (let i = 0; i < 20; i++) {
    assert.ok(s.act("speak", { slot: i % 7 }));
    assert.equal(cards().length, 7);
  }
  assert.equal(s.state().game.wordsSpoken, 20);
});

test("bookshelf, brazier, wayshrine, and Escher shift all respond semantically inside core", () => {
  const s = game.openMatch("library-district:test-world");
  // Step forward once from (3,5) to (3,4) between Wayshrine (2,4) and Brazier (4,4).
  assert.ok(s.act("step", { dir: 0 }));
  assert.equal(s.state().game.px, 3);
  assert.equal(s.state().game.py, 4);

  // Turn right toward Blue-Flame Brazier at (4,4) and forge a semantic midpoint card!
  assert.ok(s.act("turn", { delta: 1 }));
  assert.ok(s.act("speak", { slot: 0 }));
  assert.equal(s.state().game.lastAction, "brazier");
  assert.equal(s.state().game.forgesDone, 1);

  // Turn back North, step to (3,3) facing Room 0's Bookshelf at (3,2) -> examine Clue #1!
  assert.ok(s.act("turn", { delta: -1 }));
  assert.ok(s.act("step", { dir: 0 }));
  assert.ok(s.act("examine"));
  assert.equal(s.state().game.cluesFound.length, 1);

  // Step back to (3,4), turn West toward Wayshrine at (2,4) and warp to a matching district!
  assert.ok(s.act("step", { dir: 1 }));
  assert.ok(s.act("turn", { delta: -1 }));
  assert.ok(s.act("speak", { slot: 5 }));
  assert.equal(s.state().game.lastAction, "wayshrine");
  assert.equal(s.state().game.shrinesUsed, 1);
  assert.notEqual(s.state().game.roomIdx, 0);

  // Step until an Escher Shift triggers and verify core replays the whole log cleanly!
  const beforeShifts = s.state().game.shiftCount;
  for (let i = 0; i < 12 && s.state().game.shiftCount === beforeShifts; i++) {
    s.act("step", { dir: i % 2 });
  }
  assert.ok(s.state().game.shiftCount > beforeShifts, "Escher shift should trigger during navigation");
  assert.deepEqual(s.match.violations(), []);
  core.replay(game.registry, game.scenario, s.match.log);
});

test("reaching The Index reveals the underlying map and allows concluding with win", () => {
  const scholar = game.behaviors.byName.get("scholar");
  const match = new core.Match(game.registry, game.scenario, "library-district:index-test");
  const seat = new core.UtilitySeat(scholar);
  let decision = match.advance();
  while (decision && !match.state.game.indexFound) {
    match.submit(seat.choose(match.request()));
    decision = match.advance();
  }
  assert.equal(match.state.game.indexFound, true, "Seeker must be able to reach The Index");
  const concludeIdx = decision.options.findIndex((o) => o.intent === "conclude");
  assert.ok(concludeIdx >= 0, "conclude must be offered upon finding The Index");
  match.submit(concludeIdx);
  match.advance();
  assert.equal(match.state.ended?.result, "win");
  assert.deepEqual(match.violations(), []);
  core.replay(game.registry, game.scenario, match.log);
});

test("the built single-file HTML is tightly compressed and self-contained", async () => {
  const html = await readFile(`${project.dir}/index.html`, "utf8");
  assert.ok(html.includes("<title>The Library District</title>"));
  assert.ok(html.includes('DecompressionStream("deflate-raw")'));
  assert.ok(html.length < 240_000, `expected tightly compressed HTML (<240 KB), got ${html.length} bytes`);
});
