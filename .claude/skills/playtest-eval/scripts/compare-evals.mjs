#!/usr/bin/env node
// Compare a candidate playtest summary.json against either another summary.json
// or a recorded benchmark version in docs/evals/benchmarks.json.
//
// Usage:
//   node .claude/skills/playtest-eval/scripts/compare-evals.mjs <baseline> <candidate> [--version v2] [--fail-on-regression]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const positional = [];
let versionFlag = null;
let failOnRegression = false;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--version") {
    versionFlag = args[++i];
  } else if (args[i] === "--fail-on-regression") {
    failOnRegression = true;
  } else {
    positional.push(args[i]);
  }
}

if (positional.length < 2) {
  console.error(
    "Usage: compare-evals.mjs <baseline-summary-or-benchmarks.json> <candidate-summary.json> [--version v2] [--fail-on-regression]",
  );
  process.exit(2);
}

function normalize(filePath, preferredVersion) {
  const raw = JSON.parse(readFileSync(filePath, "utf8"));

  // Case 1: docs/evals/benchmarks.json format
  if (Array.isArray(raw.runs)) {
    const ver = preferredVersion ?? raw.latestVersion ?? raw.runs.at(-1)?.version;
    const run = raw.runs.find((r) => r.version === ver);
    if (!run) throw new Error(`Version "${ver}" not found in ${filePath}`);
    const metrics = {};
    for (const [sc, drivers] of Object.entries(run.keyScenarios ?? {})) {
      for (const [beh, m] of Object.entries(drivers ?? {})) {
        if (m) metrics[`${sc}::${beh}`] = m;
      }
    }
    return {
      label: `${run.version} (${run.totalMatches} matches)`,
      overallScore: run.overallScore,
      overallGrade: run.overallGrade,
      integrity: run.integrity ?? { invariantViolations: 0, replayDriftCount: 0 },
      dimensions: run.dimensions,
      metrics,
    };
  }

  // Case 2: summary.json produced by projects/library-district/playtest/run.mjs
  if (raw.rubric && Array.isArray(raw.groups)) {
    const dimensions = Object.fromEntries(
      raw.rubric.dimensions.map((d) => [d.id, { name: d.name, score: d.score, grade: d.grade }]),
    );
    const fair = raw.rubric.dimensions.find((d) => d.id === "fairness-integrity");
    const metrics = {};
    for (const g of raw.groups) {
      const spk = Number((((g.intents.speak || 0) / g.totalIntents) * 100).toFixed(1));
      const stp = Number((((g.intents.step || 0) / g.totalIntents) * 100).toFixed(1));
      const trn = Number((((g.intents.turn || 0) / g.totalIntents) * 100).toFixed(1));
      metrics[`${g.scenario}::${g.behavior}`] = {
        winPct: g.winPct,
        lossPct: g.lossPct,
        limitPct: g.limitPct,
        decisions: { p10: g.decisionsStats.p10, p50: g.decisionsStats.p50, p90: g.decisionsStats.p90 },
        minLucidity: { p10: g.trajectory.minLucidity.p10, p50: g.trajectory.minLucidity.p50 },
        speakPct: spk,
        navTaxPct: Number((stp + trn).toFixed(1)),
        wordsP50: g.metricStats?.words?.p50 ?? null,
      };
    }
    return {
      label: `${filePath} (${raw.totalMatches} matches)`,
      overallScore: raw.rubric.overallScore,
      overallGrade: raw.rubric.overallGrade,
      integrity: {
        invariantViolations: fair?.metrics?.invariantViolations ?? 0,
        replayDriftCount: fair?.metrics?.replayDriftCount ?? 0,
      },
      dimensions,
      metrics,
    };
  }

  throw new Error(`Unrecognized evaluation file format: ${filePath}`);
}

const base = normalize(positional[0], versionFlag);
const cand = normalize(positional[1], null);

const fmtDelta = (d) => (d > 0 ? `+${d}` : `${d}`);
const fmtFloatDelta = (a, b) => {
  if (a == null || b == null) return "n/a";
  const d = Number((b - a).toFixed(1));
  return d > 0 ? `+${d}` : `${d}`;
};

console.log(`Comparing:\n  Baseline : ${base.label}\n  Candidate: ${cand.label}\n`);
console.log(
  `Overall Score: ${base.overallScore} (${base.overallGrade}) -> ${cand.overallScore} (${cand.overallGrade}) [${fmtDelta(cand.overallScore - base.overallScore)}]`,
);
console.log(
  `Integrity    : violations=${cand.integrity.invariantViolations}, replayDrift=${cand.integrity.replayDriftCount}\n`,
);

console.log("| Dimension | Baseline | Candidate | Delta | Status |");
console.log("|---|---:|---:|---:|---|");

let hardFail = cand.integrity.invariantViolations > 0 || cand.integrity.replayDriftCount > 0;
for (const [id, cd] of Object.entries(cand.dimensions)) {
  const bd = base.dimensions[id];
  const delta = bd ? cd.score - bd.score : 0;
  let status = cd.grade;
  if (cd.score < 75) {
    status = `${cd.grade} (BELOW GREEN)`;
    hardFail = true;
  } else if (delta <= -5) {
    status = `${cd.grade} (REGRESSION)`;
  } else if (delta >= 5) {
    status = `${cd.grade} (IMPROVED)`;
  }
  console.log(
    `| ${cd.name} | ${bd ? `${bd.score} (${bd.grade})` : "—"} | **${cd.score} (${cd.grade})** | ${fmtDelta(delta)} | ${status} |`,
  );
}

const spotlightKeys = [
  "expedition::scholar",
  "expedition::wayfarer",
  "expedition::iconoclast",
  "expedition::reader-mid",
  "expedition::shrine_rusher",
  "expedition::walker_only",
  "expedition::random",
  "expedition-volatile::scholar",
  "escher-labyrinth::scholar",
  "guardian-gauntlet::scholar",
  "guardian-gauntlet-tight::scholar",
  "puzzle-vault::scholar",
];

console.log("\n| Scenario :: Driver | Win% | `p50` Dec | `minLuc` p50 | `speak%` | `navTax%` |");
console.log("|---|---|---|---|---|---|");
for (const key of spotlightKeys) {
  const b = base.metrics[key];
  const c = cand.metrics[key];
  if (!b || !c) continue;
  const winStr = `${b.winPct}% → ${c.winPct}% (${fmtFloatDelta(b.winPct, c.winPct)})`;
  const decStr = `${b.decisions?.p50 ?? "—"} → ${c.decisions?.p50 ?? "—"}`;
  const lucStr = `${b.minLucidity?.p50 ?? "—"} → ${c.minLucidity?.p50 ?? "—"}`;
  const spkStr =
    b.speakPct != null && c.speakPct != null
      ? `${b.speakPct}% → ${c.speakPct}% (${fmtFloatDelta(b.speakPct, c.speakPct)})`
      : "—";
  const navStr =
    b.navTaxPct != null && c.navTaxPct != null
      ? `${b.navTaxPct}% → ${c.navTaxPct}% (${fmtFloatDelta(b.navTaxPct, c.navTaxPct)})`
      : "—";
  console.log(`| \`${key}\` | ${winStr} | ${decStr} | ${lucStr} | ${spkStr} | ${navStr} |`);
}

if (failOnRegression && hardFail) {
  console.error("\nFAIL: Candidate has integrity errors or dropped below GREEN (< 75).");
  process.exit(1);
}
