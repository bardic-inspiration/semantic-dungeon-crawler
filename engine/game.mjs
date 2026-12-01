// Plays a ruleset on a surface. This is the whole runtime: core compiles the
// rules and runs the match, and the surface answers core's questions about
// space (host.mjs). Nothing here touches Node, so it runs in a browser as is.
//
//   const game = openGame({ kit, base, extensions, scenario, surface });
//   const session = game.start("any seed");
//   session.view();    // { hand, worth, trail, moved, meter, streak, ended }
//   session.play(2);   // play the third passage in the hand
//
// A session is a pure function of the seed and the picks made, so
// `game.start(seed, picks)` rebuilds any earlier position.
import * as core from "./vendor/core.mjs";
import { surfaceHost, surfaceMap } from "./host.mjs";

export { core };

export function openGame({ kit, base, extensions = [], scenario, scenarios = [], behaviors = [], surface }) {
  const registry = core.compile({ kit, base, extensions });
  const host = surfaceHost(surface);
  const maps = {};
  const loadScenario = (doc) => {
    const mapId = doc.map ?? "surface";
    if (!maps[mapId]) maps[mapId] = surfaceMap(surface, doc.ruleset, mapId);
    return core.loadScenario(registry, { ...doc, map: mapId }, { maps, host });
  };
  const loaded = loadScenario(scenario);
  const scenarioList = scenarios.length > 0 ? scenarios.map(loadScenario) : [loaded];
  const scenariosById = Object.fromEntries(scenarioList.map((s) => [s.doc.scenario.id, s]));
  const compiledBehaviors = core.compileBehaviors(registry, behaviors);
  const table = (name) => core.compileExpression(registry, `tables.${name}`).evaluate(core.emptyState(), loaded);

  return {
    registry,
    scenario: loaded,
    scenarios: scenariosById,
    behaviors: compiledBehaviors,
    loadScenario,
    surface,
    /** A table of the compiled ruleset, as plain data. */
    table,
    start(seed, picks = []) {
      const match = new core.Match(registry, loaded, seed);
      let decision = match.advance();
      const session = {
        match,
        seed,
        picks: [],
        /** The state as the interface needs it. Passages are indexes into the surface. */
        view() {
          const game = match.state.game;
          const cells = (list) => (list ?? []).map((cell) => cell.x);
          return {
            hand: cells(game.hand),
            worth: [...(game.worth ?? [])],
            trail: cells(game.trail),
            moved: [...(game.moved ?? [])],
            meter: game.meter ?? 0,
            streak: game.streak ?? 0,
            ended: match.state.ended,
          };
        },
        /** Plays the passage at `slot` in the hand. */
        play(slot) {
          if (!decision) throw new Error("the match has ended");
          const index = decision.options.findIndex((o) => o.intent === "play" && o.params.slot === slot);
          if (index < 0) throw new Error(`no passage at slot ${slot}`);
          match.submit(index);
          session.picks.push(slot);
          decision = match.advance();
        },
      };
      for (const slot of picks) {
        if (!decision) break;
        session.play(slot);
      }
      return session;
    },
    /** Generic runner for any core ruleset: inspect state, legal options, and submit intents. */
    openMatch(seed, scenarioId) {
      const target = scenarioId ? scenariosById[scenarioId] : loaded;
      if (!target) throw new Error(`unknown scenario "${scenarioId}"`);
      const match = new core.Match(registry, target, seed);
      let pending = match.advance();
      return {
        match,
        seed,
        history: [],
        decision: () => pending,
        state: () => match.state,
        /** Submits the legal option matching `intent` and all key/values in `params`. */
        act(intent, params = {}) {
          if (!pending) return false;
          const idx = pending.options.findIndex(
            (o) => o.intent === intent && Object.entries(params).every(([k, v]) => o.params[k] === v),
          );
          if (idx < 0) return false;
          match.submit(idx);
          this.history.push([intent, params]);
          pending = match.advance();
          return true;
        },
      };
    },
  };
}
