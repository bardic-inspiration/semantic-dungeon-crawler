#!/usr/bin/env node
// sdc: the engine's command line.
//
//   sdc build <project> [--page]   build the surface and index.html
//                                  (--page: reuse the surface, rebuild the page)
//   sdc sim <project> [--games N] [--seeds N] [--seed-start N] [--scenario <id>] [--behavior <name>] [--noise <0..1>] [--logs] [--record]
//                                  play simulated games and print the figures
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildProject } from "./build.mjs";
import { core } from "./game.mjs";
import { openProject } from "./project.mjs";
import { noisySeat, simulate, simulateBatch } from "./sim.mjs";

const ENGINE = dirname(fileURLToPath(import.meta.url));
const [command, dir, ...flags] = process.argv.slice(2);
const flag = (name) => flags.includes(name);
const strOption = (name) => {
  const at = flags.indexOf(name);
  return at < 0 ? undefined : flags[at + 1];
};
const numOption = (name, fallback) => {
  const raw = strOption(name);
  return raw === undefined ? fallback : Number(raw);
};
const listOption = (name) => {
  const raw = strOption(name);
  return raw === undefined ? undefined : raw.split(",").map((s) => s.trim()).filter(Boolean);
};

if (!dir || !["build", "sim"].includes(command)) {
  console.error(
    "usage: sdc build <project> [--page]\n" +
    "       sdc sim <project> [--games N] [--seeds N] [--seed-start N] [--scenario <id>] [--behavior <name>] [--noise <0..1>] [--logs] [--record]",
  );
  process.exit(2);
}

try {
  if (command === "build") {
    await buildProject(dir, { pageOnly: flag("--page") });
  } else {
    const { project, game } = await openProject(dir);
    const useCoreBatch =
      game.behaviors.byName.size > 0 ||
      Object.keys(game.scenarios).length > 1 ||
      flag("--seeds") ||
      flag("--seed-start") ||
      flag("--scenario") ||
      flag("--behavior") ||
      flag("--noise") ||
      flag("--logs") ||
      flag("--record");

    if (!useCoreBatch) {
      console.table(simulate(game, { games: numOption("--games", 60) }));
    } else {
      const writeLogs = flag("--logs");
      const logsDir = join(ENGINE, "..", ".cache", "logs");
      if (writeLogs) mkdirSync(logsDir, { recursive: true });

      const noise = numOption("--noise", 0);
      const requestedBehaviors = listOption("--behavior");
      const resolvedBehaviors = noise > 0
        ? (requestedBehaviors ?? [...game.behaviors.byName.keys()]).map((name) => {
            if (name === "random") return "random";
            const spec = game.behaviors.byName.get(name);
            if (!spec) throw new Error(`unknown behavior "${name}"`);
            return noisySeat(new core.UtilitySeat(spec), { noise, name: `${name}~${Math.round(noise * 100)}` });
          })
        : requestedBehaviors;

      const { rows, records } = simulateBatch(game, {
        seeds: numOption("--seeds", 40),
        seedStart: numOption("--seed-start", 1),
        scenarios: listOption("--scenario"),
        behaviors: resolvedBehaviors,
        onMatch: writeLogs
          ? ({ scenarioId, behaviorName, seed, log }) => {
              const file = join(logsDir, `${project.config.id}.${scenarioId}.${behaviorName}.${seed}.jsonl`);
              writeFileSync(file, log.map((e) => JSON.stringify(e)).join("\n") + "\n");
            }
          : undefined,
      });

      console.table(rows);
      if (writeLogs) console.log(`Wrote ${records.length} event logs to ${logsDir}.`);
      if (flag("--record")) {
        const recordPath = join(project.dir, "matches.jsonl");
        writeFileSync(recordPath, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
        console.log(`Wrote ${records.length} records to ${recordPath}.`);
      }
    }
  }
} catch (error) {
  // Core lists every reason a ruleset was refused.
  console.error(error.message);
  for (const issue of error.issues ?? []) console.error(`  ${issue.path}: ${issue.message}`);
  process.exit(1);
}
