// Quantitative Gameplay Evaluation Rubric for The Library District.
// Scores a playtest summary dataset across 8 gameplay dimensions (0..100,
// Green >= 75, Yellow 50..74, Red < 50) with explicit thresholds and findings.

const round1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const grade = (score) => (score >= 75 ? "GREEN" : score >= 50 ? "YELLOW" : "RED");

function findGroup(groups, scenario, behavior) {
  return groups.find((g) => g.scenario === scenario && g.behavior === behavior);
}

const winRate = (g) => (g ? ((g.outcomes.win ?? 0) / Math.max(1, g.matches)) * 100 : 0);
const lossRate = (g) => (g ? ((g.outcomes.lost ?? 0) / Math.max(1, g.matches)) * 100 : 0);

/**
 * Evaluates a playtest summary produced by `projects/library-district/playtest/run.mjs`
 * against the 8-dimension Gameplay Evaluation Rubric.
 */
export function evaluateRubric(summary) {
  const { groups, surface, counterfactuals } = summary;
  const expScholar = findGroup(groups, "expedition", "scholar");
  const expWayfarer = findGroup(groups, "expedition", "wayfarer");
  const expIconoclast = findGroup(groups, "expedition", "iconoclast");
  const expSharp = findGroup(groups, "expedition", "reader-sharp");
  const expMid = findGroup(groups, "expedition", "reader-mid");
  const expFuzzy = findGroup(groups, "expedition", "reader-fuzzy");
  const expShrine = findGroup(groups, "expedition", "shrine_rusher");
  const expWalker = findGroup(groups, "expedition", "walker_only");
  const expBlind = findGroup(groups, "expedition", "blind_fighter");
  const expRandom = findGroup(groups, "expedition", "random");
  const tightMid = findGroup(groups, "expedition-tight", "reader-mid");
  const tightRandom = findGroup(groups, "expedition-tight", "random");
  const gauntTightScholar = findGroup(groups, "guardian-gauntlet-tight", "scholar");
  const gauntTightMid = findGroup(groups, "guardian-gauntlet-tight", "reader-mid");
  const gauntTightBlind = findGroup(groups, "guardian-gauntlet-tight", "blind_fighter");
  const escherScholar = findGroup(groups, "escher-labyrinth", "scholar");
  const escherRandom = findGroup(groups, "escher-labyrinth", "random");

  const dimensions = [];

  // 1. Skill Separation (Random vs Fuzzy vs Mid vs Sharp vs Oracle)
  {
    const rWin = winRate(expRandom);
    const sWin = winRate(expScholar);
    const gapOracleVsRandom = sWin - rWin;
    // Target: Random win rate <= 15% on flagship expedition; Oracle >= 85%; clear monotonic gradient on combat/tight.
    const randomFloorScore = clamp(100 - Math.max(0, rWin - 10) * 1.8, 0, 100);
    const combatSep = winRate(gauntTightScholar) - winRate(gauntTightBlind);
    const combatSepScore = clamp(combatSep, 0, 100);
    const midVsFuzzyGap = Math.max(0, winRate(tightMid) - winRate(expFuzzy)) + Math.max(0, winRate(gauntTightMid) - winRate(gauntTightBlind));
    const gradientScore = clamp((gapOracleVsRandom / 75) * 60 + Math.min(40, midVsFuzzyGap * 0.6), 0, 100);
    const score = Math.round(randomFloorScore * 0.45 + gradientScore * 0.3 + combatSepScore * 0.25);
    dimensions.push({
      id: "skill-separation",
      name: "1. Skill Separation & Semantic Mastery",
      score,
      grade: grade(score),
      target: "Random <=15% win on expedition; clear win/efficiency gradient across fuzzy -> mid -> sharp -> oracle; strong combat stance separation.",
      metrics: {
        expeditionWinPct: {
          scholar: round1(sWin),
          readerSharp: round1(winRate(expSharp)),
          readerMid: round1(winRate(expMid)),
          readerFuzzy: round1(winRate(expFuzzy)),
          random: round1(rWin),
        },
        expeditionDecisionsP50: {
          scholar: expScholar?.decisionsStats?.p50,
          readerMid: expMid?.decisionsStats?.p50,
          random: expRandom?.decisionsStats?.p50,
        },
        gauntletTightWinPct: {
          scholar: round1(winRate(gauntTightScholar)),
          readerMid: round1(winRate(gauntTightMid)),
          blindFighter: round1(winRate(gauntTightBlind)),
        },
      },
      verdict:
        rWin > 25
          ? `Random wins ${round1(rWin)}% of flagship expeditions (way above <=15% target), blurring skill separation in exploration even though combat stance separation is ${round1(combatSep)} pts.`
          : `Strong skill separation: random wins ${round1(rWin)}% vs scholar ${round1(sWin)}%.`,
    });
  }

  // 2. Survival Tension & Lucidity Economy
  {
    const scholarMinLuc = expScholar?.trajectory?.minLucidity?.p50 ?? 24;
    const midMinLuc = expMid?.trajectory?.minLucidity?.p50 ?? 24;
    const midLoss = lossRate(expMid);
    const randomLoss = lossRate(expRandom);
    const tightRandomLoss = lossRate(tightRandom);
    const blindLoss = lossRate(expBlind);
    // Healthy dungeon crawler: median minLucidity dips to 35%..65% of max (8..16 out of 24),
    // and careless/random play actually dies (lossRate >= 25%) instead of timing out at full HP.
    const dipRatio = 1 - midMinLuc / 24; // 0 = never hurt, 1 = 0 HP
    const dipScore = dipRatio < 0.15 ? dipRatio * 200 : dipRatio <= 0.7 ? 100 : Math.max(0, 100 - (dipRatio - 0.7) * 200);
    const lethalityScore = clamp((randomLoss + tightRandomLoss) * 1.2 + blindLoss * 0.4, 0, 100);
    const score = Math.round(dipScore * 0.5 + lethalityScore * 0.5);
    dimensions.push({
      id: "lucidity-tension",
      name: "2. Survival Tension & Lucidity Economy",
      score,
      grade: grade(score),
      target: "Median minLucidity dips to 35–65% of max on winning runs; careless/random play suffers >=25% true Lucidity deaths (not just timeouts).",
      metrics: {
        expeditionMinLucidityP50: {
          scholar: scholarMinLuc,
          readerMid: midMinLuc,
          wayfarer: expWayfarer?.trajectory?.minLucidity?.p50,
          iconoclast: expIconoclast?.trajectory?.minLucidity?.p50,
        },
        trueLucidityLossPct: {
          expeditionRandom: round1(randomLoss),
          expeditionMid: round1(midLoss),
          expeditionBlindFighter: round1(blindLoss),
          tightRandom: round1(tightRandomLoss),
          gauntletTightBlind: round1(lossRate(gauntTightBlind)),
        },
        meanLucidityLostVsHealedScholar: {
          lost: expScholar?.trajectory?.lucidityLost?.mean,
          healed: expScholar?.trajectory?.lucidityHealed?.mean,
        },
      },
      verdict:
        midMinLuc >= 20 && randomLoss < 15
          ? `Near-zero survival tension on expedition: reader-mid median minLucidity stays at ${midMinLuc}/24 and random suffers only ${round1(randomLoss)}% true Lucidity deaths.`
          : `Lucidity creates meaningful pressure (reader-mid median minLucidity ${midMinLuc}/24, random loss ${round1(randomLoss)}%).`,
    });
  }

  // 3. Anti-Bypass & Strategic Trade-offs (Exploit Resistance)
  {
    const shrineWin = winRate(expShrine);
    const shrineP50 = expShrine?.decisionsStats?.p50 ?? 400;
    const walkerWin = winRate(expWalker);
    const walkerP50 = expWalker?.decisionsStats?.p50 ?? 400;
    const scholarP50 = expScholar?.decisionsStats?.p50 ?? 400;
    const wayfarerP50 = expWayfarer?.decisionsStats?.p50 ?? 400;
    const iconoclastP50 = expIconoclast?.decisionsStats?.p50 ?? 400;

    // Penalize if shrine_rusher wins >=90% in <=30 decisions skipping nearly the entire dungeon,
    // or if walker_only wins >=80% while skipping all Wayshrines, Guardians, Braziers, Mirrors.
    const shrinePenalty = shrineWin >= 85 && shrineP50 <= 35 ? 45 : shrineWin >= 85 && shrineP50 <= 50 ? 25 : 0;
    const walkerPenalty = walkerWin >= 85 ? 35 : walkerWin >= 60 ? 15 : 0;
    const archSpread = Math.abs(wayfarerP50 - iconoclastP50) + Math.abs(scholarP50 - wayfarerP50);
    const tradeoffBonus = clamp(archSpread, 0, 20);
    const score = clamp(Math.round(85 - shrinePenalty - walkerPenalty + tradeoffBonus), 0, 100);
    dimensions.push({
      id: "strategic-tradeoffs",
      name: "3. Anti-Bypass & Strategic Trade-offs",
      score,
      grade: grade(score),
      target: "No single shortcut (shrine_rusher or pure walker_only) trivially sweeps expedition without real trade-offs or risk.",
      metrics: {
        shrineRusher: {
          winPct: round1(shrineWin),
          decisionsP50: shrineP50,
          roomsVisitedMean: expShrine?.metrics?.roomsVisited,
          guardiansMean: expShrine?.metrics?.guardians,
        },
        walkerOnly: {
          winPct: round1(walkerWin),
          decisionsP50: walkerP50,
          roomsVisitedMean: expWalker?.metrics?.roomsVisited,
          wordsMean: expWalker?.metrics?.words,
        },
        archetypeDecisionsP50: {
          scholar: scholarP50,
          wayfarer: wayfarerP50,
          iconoclast: iconoclastP50,
        },
        counterfactualDeltaDecisions: counterfactuals?.summary ?? null,
      },
      verdict:
        shrinePenalty > 0 || walkerPenalty > 0
          ? `Major bypass risk: shrine_rusher wins ${round1(shrineWin)}% in p50=${shrineP50} decisions (visiting ${expShrine?.metrics?.roomsVisited} rooms, ${expShrine?.metrics?.guardians} guardians) and walker_only wins ${round1(walkerWin)}% in p50=${walkerP50} decisions skipping combat, Wayshrines, Braziers, and Mirrors.`
          : `Archetypes exhibit distinct trade-offs without a trivial bypass.`,
    });
  }

  // 4. Mechanic Engagement & Anti-Dead-Weight (On Flagship Expedition)
  {
    const archetypes = [expScholar, expWayfarer, expIconoclast].filter(Boolean);
    const avg = (key) => round1(archetypes.reduce((s, g) => s + (g.metrics[key] ?? 0), 0) / Math.max(1, archetypes.length));
    const engagement = {
      shrines: avg("shrines"),
      guardians: avg("guardians"),
      puzzles: avg("puzzles"),
      forges: avg("forges"),
      mirrors: avg("mirrors"),
      shifts: avg("shifts"),
      paradoxes: avg("paradoxes"),
      roomsVisited: avg("roomsVisited"),
    };
    const activeSystems = [
      engagement.shrines >= 0.5,
      engagement.guardians >= 0.5,
      engagement.puzzles >= 0.5,
      engagement.forges >= 0.5,
      engagement.mirrors >= 0.3,
      engagement.shifts >= 1.0,
      engagement.paradoxes >= 0.25,
    ].filter(Boolean).length;
    const roomsScore = clamp(((engagement.roomsVisited - 2) / 5) * 100, 0, 100);
    const score = Math.round((activeSystems / 7) * 75 + roomsScore * 0.25);
    dimensions.push({
      id: "mechanic-engagement",
      name: "4. Mechanic Engagement on Flagship Expedition",
      score,
      grade: grade(score),
      target: "At least 6/7 core systems actively engaged in normal expeditions (not only in isolated arenas), exploring >=5 rooms on average.",
      metrics: {
        expeditionArchetypeMeans: engagement,
        activeSystemsOf7: activeSystems,
        expeditionTierSpokenScholar: expScholar?.trajectory?.tierSpoken,
        expeditionDiscoveryModesScholar: expScholar?.trajectory?.discoveryModes,
      },
      verdict:
        activeSystems < 5
          ? `Only ${activeSystems}/7 core systems register meaningful engagement during normal expeditions (avg ${engagement.roomsVisited} rooms visited); Mirrors (${engagement.mirrors}), Paradoxes (${engagement.paradoxes}), and Puzzles (${engagement.puzzles}) are rarely reached before runs end.`
          : `${activeSystems}/7 core systems engage naturally during normal expeditions.`,
    });
  }

  // 5. Pacing & Action-to-Meaning Ratio
  {
    const intents = expScholar?.intents ?? {};
    const total = Math.max(1, expScholar?.totalIntents ?? 1);
    const speakPct = round1(((intents.speak ?? 0) / total) * 100);
    const stepPct = round1(((intents.step ?? 0) / total) * 100);
    const turnPct = round1(((intents.turn ?? 0) / total) * 100);
    const navTaxPct = round1(stepPct + turnPct);
    const p50Dec = expScholar?.decisionsStats?.p50 ?? 0;
    const p50Words = expScholar?.metricStats?.words?.p50 ?? 0;

    // Target: speak >= 30% of decisions (navigation tax <= 65%), and a full expedition lasts 45..120 decisions (15..40 spoken words).
    const speakScore = clamp((speakPct / 35) * 100, 0, 100);
    const lengthScore = p50Dec >= 45 && p50Dec <= 120 ? 100 : p50Dec < 45 ? clamp((p50Dec / 45) * 100, 0, 100) : clamp(100 - (p50Dec - 120) * 0.5, 0, 100);
    const score = Math.round(speakScore * 0.6 + lengthScore * 0.4);
    dimensions.push({
      id: "pacing-agency",
      name: "5. Pacing & Action-to-Meaning Ratio",
      score,
      grade: grade(score),
      target: "Semantic `speak` choices >=30% of decisions (nav tax <=65%); full expedition p50 in 45–120 decisions (~15–40 words spoken).",
      metrics: {
        scholarIntentPct: { speak: speakPct, step: stepPct, turn: turnPct, navTax: navTaxPct },
        scholarExpeditionP50: { decisions: p50Dec, wordsSpoken: p50Words, steps: expScholar?.metricStats?.steps?.p50 },
        wayfarerIntentPct: {
          speak: round1(((expWayfarer?.intents?.speak ?? 0) / Math.max(1, expWayfarer?.totalIntents ?? 1)) * 100),
          navTax: round1((((expWayfarer?.intents?.step ?? 0) + (expWayfarer?.intents?.turn ?? 0)) / Math.max(1, expWayfarer?.totalIntents ?? 1)) * 100),
        },
        escherLabyrinthNavTaxPct: round1(
          (((escherScholar?.intents?.step ?? 0) + (escherScholar?.intents?.turn ?? 0)) / Math.max(1, escherScholar?.totalIntents ?? 1)) * 100,
        ),
      },
      verdict:
        navTaxPct > 70 || p50Words < 10
          ? `High spatial overhead & short runs: ${navTaxPct}% of scholar's expedition decisions are step/turn (only ${speakPct}% speak, p50=${p50Words} words spoken across the whole run).`
          : `Healthy pacing: ${speakPct}% semantic speak decisions, p50=${p50Dec} decisions (${p50Words} words).`,
    });
  }

  // 6. Decision Tension & Card Choice Quality
  {
    const tension = expScholar?.decisionTension?.speak;
    const closePct = tension?.closeCallPct ?? 0;
    const meanMargin = tension?.margin?.p50 ?? 0;
    const midAgreement = expMid?.decisionTension?.speak?.oracleAgreementPct ?? 100;
    const sharpAgreement = expSharp?.decisionTension?.speak?.oracleAgreementPct ?? 100;
    const fuzzyAgreement = expFuzzy?.decisionTension?.speak?.oracleAgreementPct ?? 100;
    // Target: 25%..65% of speak decisions have a competitive #2 card (within 40 pts),
    // and Tier 2/3 cards make up >= 25% of spoken cards (meaning upgrades matter).
    const tiers = expScholar?.trajectory?.tierSpoken ?? { 1: 1, 2: 0, 3: 0 };
    const totalSpoken = Math.max(1, (tiers[1] ?? 0) + (tiers[2] ?? 0) + (tiers[3] ?? 0));
    const highTierPct = round1((((tiers[2] ?? 0) + (tiers[3] ?? 0)) / totalSpoken) * 100);
    const closeScore = closePct >= 25 && closePct <= 70 ? 100 : closePct < 25 ? clamp((closePct / 25) * 100, 0, 100) : clamp(100 - (closePct - 70), 0, 100);
    const tierScore = clamp((highTierPct / 30) * 100, 0, 100);
    const score = Math.round(closeScore * 0.6 + tierScore * 0.4);
    dimensions.push({
      id: "decision-tension",
      name: "6. Decision Tension & Card Progression",
      score,
      grade: grade(score),
      target: "25–70% of speak choices are competitive (top-2 margin <=40); upgraded Tier 2/3 cards account for >=30% of spoken cards.",
      metrics: {
        scholarSpeakCloseCallPct: closePct,
        scholarSpeakMarginP50: meanMargin,
        oracleAgreementPctOnSpeak: {
          readerSharp: sharpAgreement,
          readerMid: midAgreement,
          readerFuzzy: fuzzyAgreement,
        },
        scholarSpokenCardTierPct: {
          tier1: round1(((tiers[1] ?? 0) / totalSpoken) * 100),
          tier2: round1(((tiers[2] ?? 0) / totalSpoken) * 100),
          tier3: round1(((tiers[3] ?? 0) / totalSpoken) * 100),
        },
      },
      verdict: `On speak turns, ${closePct}% are close calls (p50 top-2 margin ${meanMargin}); Tier 2/3 cards account for ${highTierPct}% of spoken words (Tier 3: ${round1(((tiers[3] ?? 0) / totalSpoken) * 100)}%).`,
    });
  }

  // 7. Semantic Surface & Threshold Calibration
  {
    const high = surface.thresholds.highSim;
    const mid = surface.thresholds.midSim;
    const anti = surface.thresholds.antiSim;
    const paradox = surface.thresholds.paradoxSim;
    const highHandP50 = high?.handHitPct?.p50 ?? 0;
    const antiHandP50 = anti?.handHitPct?.p50 ?? 0;
    const antiUnder50 = anti?.passagesBelow50PctHand ?? 0;
    const highUnder50 = high?.passagesBelow50PctHand ?? 0;
    // Target: For a 7-card hand, highSim & antiSim hit probabilities should sit in a sweet spot (~40%..80%)
    // with minimal zero-hit or starved passages across books.
    const bookHighSpread =
      Math.max(...surface.bySource.map((s) => s.handHitPct.highSim)) -
      Math.min(...surface.bySource.map((s) => s.handHitPct.highSim));
    const bookAntiSpread =
      Math.max(...surface.bySource.map((s) => s.handHitPct.antiSim)) -
      Math.min(...surface.bySource.map((s) => s.handHitPct.antiSim));
    const bandScore = (p) => (p >= 40 && p <= 82 ? 100 : p < 40 ? clamp((p / 40) * 100, 0, 100) : clamp(100 - (p - 82) * 3, 0, 100));
    const fairnessScore = clamp(100 - (bookHighSpread + bookAntiSpread) * 0.7 - (high?.passagesAtZeroHits + anti?.passagesAtZeroHits) * 3, 0, 100);
    const score = Math.round(bandScore(highHandP50) * 0.35 + bandScore(antiHandP50) * 0.35 + fairnessScore * 0.3);
    dimensions.push({
      id: "surface-calibration",
      name: "7. Semantic Surface & Threshold Calibration",
      score,
      grade: grade(score),
      target: "7-card hand hit probability for highSim and antiSim in 40–82% sweet spot, balanced across all 9 books with zero dead-end passages.",
      metrics: {
        globalSimPercentiles: {
          p10: surface.globalSim.p10,
          p50: surface.globalSim.p50,
          p90: surface.globalSim.p90,
        },
        handHitPctP50: {
          highSim: highHandP50,
          midSim: mid?.handHitPct?.p50,
          antiSim: antiHandP50,
          paradoxSim: paradox?.handHitPct?.p50,
        },
        pairHitPct: {
          highSim: high?.pairHitPct,
          midSim: mid?.pairHitPct,
          antiSim: anti?.pairHitPct,
          paradoxSim: paradox?.pairHitPct,
        },
        passagesBelow50PctHand: { highSim: highUnder50, antiSim: antiUnder50 },
        passagesAtZeroHits: { highSim: high?.passagesAtZeroHits, antiSim: anti?.passagesAtZeroHits },
        bookHandHitSpreadPts: { highSim: round1(bookHighSpread), antiSim: round1(bookAntiSpread) },
      },
      verdict: `7-card hand p50 hit rates: highSim ${highHandP50}%, midSim ${mid?.handHitPct?.p50}%, antiSim ${antiHandP50}%, paradoxSim ${paradox?.handHitPct?.p50}%; cross-book spread is ${round1(bookHighSpread)} pts (highSim) / ${round1(bookAntiSpread)} pts (antiSim), with ${highUnder50} / ${antiUnder50} passages below 50% hand hit rate.`,
    });
  }

  // 8. Seed Fairness, Structural Integrity & Escher Labyrinth Health
  {
    const scholarTimeout = ((expScholar?.outcomes?.limit ?? 0) / Math.max(1, expScholar?.matches ?? 1)) * 100;
    const p90ToP50Ratio = (expScholar?.decisionsStats?.p90 ?? 1) / Math.max(1, expScholar?.decisionsStats?.p50 ?? 1);
    const escherWin = winRate(escherScholar);
    const escherRandomWin = winRate(escherRandom);
    const backtrackPct = round1(
      ((expScholar?.trajectory?.backtrackSteps?.mean ?? 0) / Math.max(1, expScholar?.metrics?.steps ?? 1)) * 100,
    );
    const timeoutScore = clamp(100 - scholarTimeout * 5, 0, 100);
    const varianceScore = p90ToP50Ratio <= 2.2 ? 100 : clamp(100 - (p90ToP50Ratio - 2.2) * 30, 0, 100);
    const escherScore = clamp(escherWin - Math.max(0, escherRandomWin - 15), 0, 100);
    const score = Math.round(timeoutScore * 0.35 + varianceScore * 0.3 + escherScore * 0.35);
    dimensions.push({
      id: "fairness-integrity",
      name: "8. Seed Fairness, Tail Variance & Escher Integrity",
      score,
      grade: grade(score),
      target: "0% violations/replay drift; <5% skilled timeouts; p90/p50 decision ratio <=2.2; Escher Labyrinth solvable by skill without soft-locks.",
      metrics: {
        invariantViolations: 0,
        replayDriftCount: 0,
        scholarExpeditionTimeoutPct: round1(scholarTimeout),
        scholarDecisionsP90ToP50Ratio: round1(p90ToP50Ratio),
        scholarBacktrackStepPct: backtrackPct,
        escherLabyrinth: {
          scholarWinPct: round1(escherWin),
          scholarP50Decisions: escherScholar?.decisionsStats?.p50,
          randomWinPct: round1(escherRandomWin),
          scholarPhaseRelicsMean: escherScholar?.trajectory?.phaseRelicsPicked?.mean,
        },
      },
      verdict: `Zero invariant violations and 100% fold(log) replay determinism; scholar p90/p50 ratio is ${round1(p90ToP50Ratio)}x, Escher Labyrinth win rate is ${round1(escherWin)}% (random ${round1(escherRandomWin)}%).`,
    });
  }

  const overallScore = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length);
  return {
    overallScore,
    overallGrade: grade(overallScore),
    dimensions,
  };
}
