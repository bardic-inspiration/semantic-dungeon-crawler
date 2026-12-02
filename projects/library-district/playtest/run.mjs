#!/usr/bin/env node
// Generates the full Library District playtest dataset, runs trajectory +
// surface + counterfactual analyses, extracts human-readable spotlight
// transcripts, and evaluates the 8-dimension Gameplay Evaluation Rubric.
//
// Usage:
//   node projects/library-district/playtest/run.mjs [--seeds 40] [--out .cache/playtest/library-district]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { openProject } from "../../../engine/project.mjs";
import { core } from "../../../engine/game.mjs";
import {
  describeDistribution,
  instrumentSeat,
  noisySeat,
  perturbedSeat,
  playVerified,
} from "../../../engine/sim.mjs";
import {
  analyzeSurface,
  forkCounterfactual,
  summarizeDecisionTension,
  traceLog,
} from "../../../engine/analyze.mjs";
import { evaluateRubric } from "./rubric.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..", "..");

const args = process.argv.slice(2);
const numOpt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};
const strOpt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};

const defaultSeeds = numOpt("--seeds", 40);
const outDir = resolve(REPO_ROOT, strOpt("--out", ".cache/playtest/library-district"));

const round1 = (v) => Math.round(v * 10) / 10;
const outcomeLabel = (record) =>
  ["result", "winner"].flatMap((k) => (k in record.outcome ? [String(record.outcome[k])] : [])).join(": ") || "unknown";

function loadYamlsIn(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => parse(readFileSync(join(dir, f), "utf8")));
}

/** Extracts mid-match Library District trajectory telemetry from a single log. */
function analyzeCrawlerTrajectory(log) {
  let minLucidity = Infinity;
  let lucidityLost = 0;
  let lucidityHealed = 0;
  let maxChain = 0;
  let backtrackSteps = 0;
  let phaseRelicsPicked = 0;
  const tierSpoken = { 1: 0, 2: 0, 3: 0 };
  const speakSims = [];
  const actionResults = {};
  let discoveryMode = "none";
  let clue2Seq = null;
  let firstShrineSeq = null;

  const inc = (obj, key) => {
    obj[key] = (obj[key] ?? 0) + 1;
  };

  traceLog(log, {
    onBeforeDecision({ seq, event, state }) {
      const g = state.game;
      if (typeof g.lucidity === "number" && g.lucidity < minLucidity) minLucidity = g.lucidity;
      if (clue2Seq === null && Array.isArray(g.cluesFound) && g.cluesFound.length >= 2 && !g.indexFound) {
        clue2Seq = seq;
      }
      if (firstShrineSeq === null && event.intent === "speak" && g.lastAction !== "wayshrine") {
        // Track first decision right before a Wayshrine speak if it occurs below.
      }
    },
    onAfterDecision({ seq, event, prevState, state }) {
      const prevG = prevState.game;
      const g = state.game;
      if (typeof g.lucidity === "number") {
        if (g.lucidity < minLucidity) minLucidity = g.lucidity;
        if (typeof prevG.lucidity === "number") {
          const delta = g.lucidity - prevG.lucidity;
          if (delta < 0) lucidityLost += -delta;
          else if (delta > 0) lucidityHealed += delta;
        }
      }
      if (typeof g.chain === "number" && g.chain > maxChain) maxChain = g.chain;

      if (event.intent === "step") {
        if (g.roomIdx === prevG.roomIdx && g.px === prevG.prevPx && g.py === prevG.prevPy) {
          backtrackSteps += 1;
        } else if (g.roomIdx !== prevG.roomIdx && g.roomIdx === prevG.prevRoomIdx) {
          backtrackSteps += 1;
        }
      }

      const act = g.lastAction ?? "none";
      const res = g.lastResult ?? "none";
      if (event.intent !== "turn") {
        inc(actionResults, `${act}:${res}`);
      }
      if (act === "wayshrine" && firstShrineSeq === null) {
        firstShrineSeq = seq;
      }

      if (act === "relic" && res === "pickup") {
        // Check if any relic entity transitioned state 0 -> 2 and had visiblePhase != -1
        for (const [id, ent] of Object.entries(state.entities)) {
          if (ent.kind === "feature" && ent.fields.ftype === "relic" && ent.fields.state === 2) {
            const prevEnt = prevState.entities[id];
            if (prevEnt && prevEnt.fields.state === 0 && ent.fields.visiblePhase !== -1) {
              phaseRelicsPicked += 1;
            }
          }
        }
      }

      if (!prevG.indexFound && g.indexFound) {
        if (event.intent === "speak") {
          // Check whether this was a wayshrine warp or inversion
          const wasShrine = (g.shrinesUsed ?? 0) > (prevG.shrinesUsed ?? 0);
          discoveryMode = wasShrine ? "wayshrine_warp" : "speak_other";
        } else if (event.intent === "step") {
          discoveryMode = (g.cluesFound?.length ?? 0) >= 3 ? "walk_3clues" : "walk_unsealed";
        } else {
          discoveryMode = event.intent;
        }
      }
    },
    onSignal({ event }) {
      if (event.name === "word.spoken") {
        const tier = event.args?.tier;
        if (tier === 1 || tier === 2 || tier === 3) tierSpoken[tier] += 1;
        if (typeof event.args?.sim === "number") speakSims.push(event.args.sim);
      }
    },
  });

  return {
    minLucidity: Number.isFinite(minLucidity) ? minLucidity : 0,
    lucidityLost,
    lucidityHealed,
    maxChain,
    backtrackSteps,
    phaseRelicsPicked,
    tierSpoken,
    speakSims,
    actionResults,
    discoveryMode,
    clue2Seq,
    firstShrineSeq,
  };
}

/** Formats a match log as a concise human-readable narrative using surface passages. */
function formatTranscript({ title, scenarioId, behaviorName, seed, record, log, surface }) {
  const passageText = (cell) => {
    if (!cell || typeof cell.x !== "number") return "?";
    const p = surface.passages[cell.x];
    if (!p) return `#${cell.x}`;
    const src = surface.sources[p.s]?.title ?? `src ${p.s}`;
    return `[${p.k ?? `#${cell.x}`}] "${p.t}" (${src})`;
  };

  const lines = [
    `### ${title}`,
    `- **Scenario**: \`${scenarioId}\` | **Driver**: \`${behaviorName}\` | **Seed**: \`${seed}\` | **Outcome**: \`${outcomeLabel(record)}\` | **Decisions**: ${record.decisions} | **logHash**: \`${record.logHash}\``,
    "",
  ];

  const turnLines = [];
  traceLog(log, {
    onAfterDecision({ decisionIndex, event, prevState, state }) {
      const g = state.game;
      const prevG = prevState.game;
      const num = decisionIndex + 1;
      const loc = `R${g.roomIdx}(${g.px},${g.py})`;
      const luc = `Luc ${g.lucidity}/${g.lucidityMax}`;
      const shiftTag = g.lastShifted ? " [SHIFT!]" : "";
      if (event.intent === "turn") {
        turnLines.push(`  ${String(num).padStart(3)}. turn(${event.params.delta > 0 ? "R" : "L"}) @ ${loc}`);
      } else if (event.intent === "step") {
        const crossed = g.roomIdx !== prevG.roomIdx ? ` -> entered R${g.roomIdx}` : "";
        const pickup = g.lastAction === "relic" ? ` + PICKED RELIC ${passageText(g.lastTarget)}` : "";
        const foundIdx = !prevG.indexFound && g.indexFound ? " *** FOUND THE INDEX ***" : "";
        turnLines.push(`  ${String(num).padStart(3)}. step(${event.params.dir}) -> ${loc}${crossed}${pickup}${foundIdx}${shiftTag}`);
      } else if (event.intent === "examine") {
        const extra = g.lastResult === "clue" ? ` -> CLUE #${g.cluesFound.length}: ${passageText(g.lastTarget)}` : ` (${g.lastResult})`;
        turnLines.push(`  ${String(num).padStart(3)}. examine @ ${loc}${extra}`);
      } else if (event.intent === "speak") {
        const sim = typeof g.lastSim === "number" ? `${g.lastSim >= 0 ? "+" : ""}${Math.round(g.lastSim / 10)}%` : "";
        const foundIdx = !prevG.indexFound && g.indexFound ? " *** FOUND THE INDEX ***" : "";
        turnLines.push(
          `  ${String(num).padStart(3)}. speak(slot ${event.params.slot}) ${passageText(g.lastCard)} -> **${g.lastAction}:${g.lastResult}** (sim ${sim}, ${luc}, chain ${g.chain})${foundIdx}${shiftTag}`,
        );
      } else {
        turnLines.push(`  ${String(num).padStart(3)}. ${event.intent} -> ${outcomeLabel(record)} (${luc})`);
      }
    },
  });

  // Keep long random logs readable by showing first 25 + last 25 turns if > 60 turns.
  if (turnLines.length > 65) {
    lines.push("```text");
    lines.push(...turnLines.slice(0, 28));
    lines.push(`  ... (${turnLines.length - 56} turns omitted) ...`);
    lines.push(...turnLines.slice(-28));
    lines.push("```");
  } else {
    lines.push("```text");
    lines.push(...turnLines);
    lines.push("```");
  }
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const startedAll = performance.now();
  const { project, game } = await openProject(join(REPO_ROOT, "projects/library-district"));

  // Load extra playtest scenarios & behaviors using core's standard APIs.
  const extraScenarioDocs = loadYamlsIn(join(HERE, "scenarios"));
  const extraBehaviorDocs = loadYamlsIn(join(HERE, "behaviors"));

  const allScenarios = { ...game.scenarios };
  for (const doc of extraScenarioDocs) {
    const loaded = game.loadScenario(doc);
    allScenarios[loaded.doc.scenario.id] = loaded;
  }

  const baseBehaviorDocs = loadYamlsIn(join(project.dir, "behaviors"));
  const compiledBehaviors = core.compileBehaviors(game.registry, [...baseBehaviorDocs, ...extraBehaviorDocs]);
  const scholarSpec = compiledBehaviors.byName.get("scholar");

  // Driver factory: creates fresh deterministic Seat for each run (optionally instrumented).
  const makeDriver = (name, onDecision) => {
    let baseSeat;
    if (name === "random") {
      baseSeat = new core.RandomSeat();
    } else if (name === "reader-sharp") {
      baseSeat = perturbedSeat(scholarSpec, { spread: 90, intents: ["speak"], name: "reader-sharp" });
    } else if (name === "reader-mid") {
      baseSeat = perturbedSeat(scholarSpec, { spread: 210, intents: ["speak"], name: "reader-mid" });
    } else if (name === "reader-fuzzy") {
      baseSeat = perturbedSeat(scholarSpec, { spread: 420, intents: ["speak"], name: "reader-fuzzy" });
    } else if (name === "scholar~15") {
      baseSeat = noisySeat(new core.UtilitySeat(scholarSpec), { noise: 0.15, name: "scholar~15" });
    } else {
      const spec = compiledBehaviors.byName.get(name);
      if (!spec) throw new Error(`unknown driver "${name}"`);
      baseSeat = new core.UtilitySeat(spec);
    }
    return onDecision ? instrumentSeat(baseSeat, scholarSpec, onDecision) : baseSeat;
  };

  // Playtest Matrix Plan:
  const ALL_DRIVERS = [
    "scholar",
    "wayfarer",
    "iconoclast",
    "reader-sharp",
    "reader-mid",
    "reader-fuzzy",
    "shrine_rusher",
    "walker_only",
    "blind_fighter",
    "random",
  ];
  const MATRIX = [
    { scenario: "expedition", seeds: defaultSeeds, drivers: ALL_DRIVERS, instrument: true },
    { scenario: "expedition-volatile", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "wayfarer", "iconoclast", "reader-mid", "shrine_rusher", "walker_only", "random"] },
    { scenario: "expedition-tight", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "wayfarer", "iconoclast", "reader-sharp", "reader-mid", "reader-fuzzy", "shrine_rusher", "walker_only", "blind_fighter", "random"] },
    { scenario: "wayshrine-triangulation", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "wayfarer", "iconoclast", "reader-mid", "shrine_rusher", "random"] },
    { scenario: "escher-labyrinth", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "wayfarer", "iconoclast", "reader-mid", "walker_only", "random"] },
    { scenario: "guardian-gauntlet", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "iconoclast", "reader-sharp", "reader-mid", "reader-fuzzy", "blind_fighter", "random"] },
    { scenario: "guardian-gauntlet-tight", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "iconoclast", "reader-sharp", "reader-mid", "reader-fuzzy", "blind_fighter", "random"], instrument: true },
    { scenario: "puzzle-vault", seeds: Math.min(defaultSeeds, 30), drivers: ["scholar", "wayfarer", "iconoclast", "reader-sharp", "reader-mid", "reader-fuzzy", "random"], instrument: true },
  ];

  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, "logs"), { recursive: true });

  const allRecords = [];
  const groups = [];
  const savedLogs = new Map(); // key -> { record, log, traj }

  console.log(`Running Library District playtest set (base seeds=${defaultSeeds})...`);

  for (const plan of MATRIX) {
    const scenario = allScenarios[plan.scenario];
    if (!scenario) throw new Error(`missing scenario ${plan.scenario}`);

    for (const driverName of plan.drivers) {
      const records = [];
      const trajs = [];
      const decisionTraces = [];
      let totalMs = 0;

      const shouldInstrument = plan.instrument && driverName !== "random";
      for (let seed = 1; seed <= plan.seeds; seed++) {
        const seat = makeDriver(
          driverName,
          shouldInstrument ? (d) => decisionTraces.push(d) : null,
        );
        const res = playVerified(game.registry, scenario, compiledBehaviors, seed, { player: seat });
        const traj = analyzeCrawlerTrajectory(res.log);
        records.push(res.record);
        trajs.push(traj);
        totalMs += res.ms;
        allRecords.push(res.record);

        // Keep spotlight logs for transcripts & counterfactual probes
        const keepForCounterfactual = plan.scenario === "expedition" && driverName === "scholar" && seed <= 20;
        const keepForTranscript =
          (plan.scenario === "expedition" && seed <= 15) ||
          (plan.scenario === "expedition-tight" && driverName === "reader-mid" && seed <= 10) ||
          (plan.scenario === "guardian-gauntlet-tight" && (driverName === "reader-mid" || driverName === "blind_fighter") && seed <= 10) ||
          (plan.scenario === "escher-labyrinth" && driverName === "scholar" && seed <= 5);
        if (keepForCounterfactual || keepForTranscript) {
          savedLogs.set(`${plan.scenario}:${driverName}:${seed}`, { record: res.record, log: res.log, traj, seed });
        }
      }

      const outcomes = {};
      const intents = {};
      let totalIntents = 0;
      const metricKeySet = new Set();
      for (const r of records) {
        const lbl = outcomeLabel(r);
        outcomes[lbl] = (outcomes[lbl] ?? 0) + 1;
        for (const [k, v] of Object.entries(r.outcome)) {
          if (k !== "result" && k !== "winner" && typeof v === "number") metricKeySet.add(k);
        }
        for (const s of Object.values(r.seats)) {
          for (const [inName, c] of Object.entries(s.intents)) {
            intents[inName] = (intents[inName] ?? 0) + c;
            totalIntents += c;
          }
        }
      }

      const metrics = {};
      const metricStats = {};
      for (const k of metricKeySet) {
        const vals = records.map((r) => r.outcome[k]).filter((v) => typeof v === "number");
        if (vals.length > 0) {
          const dist = describeDistribution(vals);
          metrics[k] = dist.mean;
          metricStats[k] = dist;
        }
      }

      // Aggregate trajectories
      const actionResults = {};
      const discoveryModes = {};
      const tierSpoken = { 1: 0, 2: 0, 3: 0 };
      const allSims = [];
      for (const t of trajs) {
        for (const [k, v] of Object.entries(t.actionResults)) actionResults[k] = (actionResults[k] ?? 0) + v;
        discoveryModes[t.discoveryMode] = (discoveryModes[t.discoveryMode] ?? 0) + 1;
        tierSpoken[1] += t.tierSpoken[1];
        tierSpoken[2] += t.tierSpoken[2];
        tierSpoken[3] += t.tierSpoken[3];
        allSims.push(...t.speakSims);
      }

      const decisionsVals = records.map((r) => r.decisions);
      const groupObj = {
        scenario: plan.scenario,
        behavior: driverName,
        matches: records.length,
        outcomes,
        winPct: round1(((outcomes.win ?? 0) / Math.max(1, records.length)) * 100),
        lossPct: round1(((outcomes.lost ?? 0) / Math.max(1, records.length)) * 100),
        limitPct: round1(((outcomes.limit ?? 0) / Math.max(1, records.length)) * 100),
        decisionsStats: describeDistribution(decisionsVals),
        meanOptions: round1(records.reduce((s, r) => s + r.options.mean, 0) / Math.max(1, records.length)),
        maxOptions: Math.max(0, ...records.map((r) => r.options.max)),
        forcedPct: round1(
          (records.reduce((s, r) => s + r.forced, 0) / Math.max(1, records.reduce((s, r) => s + r.decisions, 0))) * 100,
        ),
        intents,
        totalIntents,
        metrics,
        metricStats,
        trajectory: {
          minLucidity: describeDistribution(trajs.map((t) => t.minLucidity)),
          lucidityLost: describeDistribution(trajs.map((t) => t.lucidityLost)),
          lucidityHealed: describeDistribution(trajs.map((t) => t.lucidityHealed)),
          maxChain: describeDistribution(trajs.map((t) => t.maxChain)),
          backtrackSteps: describeDistribution(trajs.map((t) => t.backtrackSteps)),
          phaseRelicsPicked: describeDistribution(trajs.map((t) => t.phaseRelicsPicked)),
          speakSim: describeDistribution(allSims),
          tierSpoken,
          discoveryModes,
          actionResults,
        },
        decisionTension: shouldInstrument
          ? {
              all: summarizeDecisionTension(decisionTraces),
              speak: summarizeDecisionTension(decisionTraces, { focusIntent: "speak", closeMargin: 40 }),
            }
          : null,
        msPerMatch: round1(totalMs / Math.max(1, records.length)),
      };
      groups.push(groupObj);
      console.log(
        `  [${plan.scenario.padEnd(23)}] ${driverName.padEnd(14)} win=${String(groupObj.winPct).padStart(5)}% loss=${String(groupObj.lossPct).padStart(5)}% lim=${String(groupObj.limitPct).padStart(5)}% dec(p50/p90)=${groupObj.decisionsStats.p50}/${groupObj.decisionsStats.p90} minLuc(p50)=${groupObj.trajectory.minLucidity.p50} (${groupObj.msPerMatch}ms)`,
      );
    }
  }

  // 2. Surface & Threshold Calibration Analysis
  console.log("Analyzing 405-passage MiniLM surface calibration...");
  const surfaceReport = analyzeSurface(game.surface, {
    handSize: Number(game.table("handSize")),
    thresholds: [
      { name: "highSim", op: ">=", value: Number(game.table("highSim")) },
      { name: "midSim", op: ">=", value: Number(game.table("midSim")) },
      { name: "antiSim", op: "<=", value: Number(game.table("antiSim")) },
      { name: "paradoxSim", op: "<=", value: Number(game.table("paradoxSim")) },
      { name: "indexUnlockT1", op: ">=", value: Number(game.table("highSim")) + 80 },
    ],
  });

  // 3. `core.fork` Counterfactual Probes on expedition seeds 1..20
  console.log("Running core.fork counterfactual probes (2-clue fork: scholar vs shrine_rusher vs walker_only vs iconoclast)...");
  const cfRuns = [];
  for (let seed = 1; seed <= 20; seed++) {
    const base = savedLogs.get(`expedition:scholar:${seed}`);
    if (!base || base.traj.clue2Seq === null) continue;
    const seq = base.traj.clue2Seq;
    const cfShrine = forkCounterfactual(game.registry, allScenarios.expedition, compiledBehaviors, base.log, seq, {
      player: "shrine_rusher",
    });
    const cfWalker = forkCounterfactual(game.registry, allScenarios.expedition, compiledBehaviors, base.log, seq, {
      player: "walker_only",
    });
    const cfIconoclast = forkCounterfactual(game.registry, allScenarios.expedition, compiledBehaviors, base.log, seq, {
      player: "iconoclast",
    });
    cfRuns.push({
      seed,
      forkSeq: seq,
      scholar: {
        outcome: outcomeLabel(base.record),
        decisions: base.record.decisions,
        rooms: base.record.outcome.roomsVisited,
        shrines: base.record.outcome.shrines,
        guardians: base.record.outcome.guardians,
      },
      shrineRusher: {
        outcome: outcomeLabel(cfShrine.record),
        decisions: cfShrine.record.decisions,
        rooms: cfShrine.record.outcome.roomsVisited,
        shrines: cfShrine.record.outcome.shrines,
        guardians: cfShrine.record.outcome.guardians,
      },
      walkerOnly: {
        outcome: outcomeLabel(cfWalker.record),
        decisions: cfWalker.record.decisions,
        rooms: cfWalker.record.outcome.roomsVisited,
        shrines: cfWalker.record.outcome.shrines,
        guardians: cfWalker.record.outcome.guardians,
      },
      iconoclast: {
        outcome: outcomeLabel(cfIconoclast.record),
        decisions: cfIconoclast.record.decisions,
        rooms: cfIconoclast.record.outcome.roomsVisited,
        shrines: cfIconoclast.record.outcome.shrines,
        guardians: cfIconoclast.record.outcome.guardians,
      },
    });
  }

  const cfSummary = {
    forkedSeeds: cfRuns.length,
    meanDecisions: {
      scholar: round1(cfRuns.reduce((s, r) => s + r.scholar.decisions, 0) / Math.max(1, cfRuns.length)),
      shrineRusher: round1(cfRuns.reduce((s, r) => s + r.shrineRusher.decisions, 0) / Math.max(1, cfRuns.length)),
      walkerOnly: round1(cfRuns.reduce((s, r) => s + r.walkerOnly.decisions, 0) / Math.max(1, cfRuns.length)),
      iconoclast: round1(cfRuns.reduce((s, r) => s + r.iconoclast.decisions, 0) / Math.max(1, cfRuns.length)),
    },
    winPct: {
      scholar: round1((cfRuns.filter((r) => r.scholar.outcome === "win").length / Math.max(1, cfRuns.length)) * 100),
      shrineRusher: round1((cfRuns.filter((r) => r.shrineRusher.outcome === "win").length / Math.max(1, cfRuns.length)) * 100),
      walkerOnly: round1((cfRuns.filter((r) => r.walkerOnly.outcome === "win").length / Math.max(1, cfRuns.length)) * 100),
      iconoclast: round1((cfRuns.filter((r) => r.iconoclast.outcome === "win").length / Math.max(1, cfRuns.length)) * 100),
    },
    meanRoomsVisited: {
      scholar: round1(cfRuns.reduce((s, r) => s + r.scholar.rooms, 0) / Math.max(1, cfRuns.length)),
      shrineRusher: round1(cfRuns.reduce((s, r) => s + r.shrineRusher.rooms, 0) / Math.max(1, cfRuns.length)),
      walkerOnly: round1(cfRuns.reduce((s, r) => s + r.walkerOnly.rooms, 0) / Math.max(1, cfRuns.length)),
      iconoclast: round1(cfRuns.reduce((s, r) => s + r.iconoclast.rooms, 0) / Math.max(1, cfRuns.length)),
    },
  };

  // 4. Write spotlight logs & human-readable transcripts
  const pickSaved = (prefix, predicate, sortFn) => {
    const candidates = [...savedLogs.entries()]
      .filter(([k, v]) => k.startsWith(prefix) && (!predicate || predicate(v)))
      .map(([, v]) => v);
    if (candidates.length === 0) return null;
    candidates.sort(sortFn);
    return candidates[0];
  };

  const spotlights = [
    {
      title: "Spotlight 1 — Room-0 Bookshelf Shake + Wayshrine Exploit (Iconoclast)",
      scenarioId: "expedition",
      behaviorName: "iconoclast",
      entry: pickSaved("expedition:iconoclast:", (v) => outcomeLabel(v.record) === "win", (a, b) => a.record.decisions - b.record.decisions),
    },
    {
      title: "Spotlight 2 — Fastest Scholar Room-0 Wayshrine Win (Expedition)",
      scenarioId: "expedition",
      behaviorName: "scholar",
      entry: pickSaved("expedition:scholar:", (v) => outcomeLabel(v.record) === "win", (a, b) => a.record.decisions - b.record.decisions),
    },
    {
      title: "Spotlight 3 — Walker-Only Expedition (Zero Wayshrines, Combat, Braziers, or Mirrors)",
      scenarioId: "expedition",
      behaviorName: "walker_only",
      entry: pickSaved("expedition:walker_only:", (v) => outcomeLabel(v.record) === "win", (a, b) => a.record.decisions - b.record.decisions),
    },
    {
      title: "Spotlight 4 — How Random Stumbles Into an Expedition Win",
      scenarioId: "expedition",
      behaviorName: "random",
      entry: pickSaved("expedition:random:", (v) => outcomeLabel(v.record) === "win", (a, b) => a.record.decisions - b.record.decisions),
    },
    {
      title: "Spotlight 5 — Reader-Mid Under Combat Pressure (Guardian Gauntlet Tight)",
      scenarioId: "guardian-gauntlet-tight",
      behaviorName: "reader-mid",
      entry: pickSaved("guardian-gauntlet-tight:reader-mid:", null, (a, b) => a.traj.minLucidity - b.traj.minLucidity),
    },
    {
      title: "Spotlight 6 — Blind-Fighter Death in Guardian Gauntlet Tight",
      scenarioId: "guardian-gauntlet-tight",
      behaviorName: "blind_fighter",
      entry: pickSaved("guardian-gauntlet-tight:blind_fighter:", (v) => outcomeLabel(v.record) === "lost", (a, b) => a.record.decisions - b.record.decisions)
        ?? pickSaved("guardian-gauntlet-tight:blind_fighter:", null, (a, b) => a.traj.minLucidity - b.traj.minLucidity),
    },
  ].filter((s) => s.entry);

  const transcriptChunks = [
    "# Library District Playtest Spotlight Transcripts",
    "",
    "Generated directly from deterministic `core` event logs via `core.apply` + `projects/library-district/surface.json`.",
    "",
  ];
  for (const s of spotlights) {
    const logPath = join(outDir, "logs", `${s.scenarioId}.${s.behaviorName}.${s.entry.seed}.jsonl`);
    writeFileSync(logPath, s.entry.log.map((e) => JSON.stringify(e)).join("\n") + "\n");
    transcriptChunks.push(
      formatTranscript({
        title: s.title,
        scenarioId: s.scenarioId,
        behaviorName: s.behaviorName,
        seed: s.entry.seed,
        record: s.entry.record,
        log: s.entry.log,
        surface: game.surface,
      }),
    );
  }
  writeFileSync(join(outDir, "transcripts.md"), transcriptChunks.join("\n"));

  // 5. Assemble summary & evaluate the Gameplay Rubric
  const summary = {
    generatedAt: new Date().toISOString(),
    project: project.config.id,
    totalMatches: allRecords.length,
    elapsedSec: round1((performance.now() - startedAll) / 1000),
    groups,
    surface: surfaceReport,
    counterfactuals: { summary: cfSummary, runs: cfRuns },
  };
  summary.rubric = evaluateRubric(summary);

  writeFileSync(join(outDir, "matches.jsonl"), allRecords.map((r) => JSON.stringify(r)).join("\n") + "\n");
  writeFileSync(join(outDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");

  console.log(`\nCompleted ${summary.totalMatches} verified matches in ${summary.elapsedSec}s.`);
  console.log(`Rubric Overall Score: ${summary.rubric.overallScore}/100 (${summary.rubric.overallGrade})`);
  for (const d of summary.rubric.dimensions) {
    console.log(`  [${d.grade.padEnd(6)} ${String(d.score).padStart(3)}/100] ${d.name}`);
  }
  console.log(`\nArtifacts written to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
