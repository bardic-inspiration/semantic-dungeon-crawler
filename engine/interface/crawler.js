// The "crawler" interface template: renders any game built on the `sdc-crawler`
// base ruleset in 1990s Eye-of-the-Beholder first-person stone-city style, with
// a 7-card arcane hand below and an interactive Semantic Index Map reveal.
// All game rules run strictly inside core (`engine/game.mjs`); this module only
// renders state, submits player intents, and animates visual/audio feedback.
import { openGame } from "../game.mjs";
import { openSurface } from "../surface.mjs";

const { id, interface: ui, docs, surface: packed } = window.SDC;
const surface = openSurface(packed);
const game = openGame({ ...docs, surface });
const layouts = game.table("layouts").map((row) => row.map(Number));
const wingSources = game.table("wingSources").map(Number);
const shiftThreshold = Number(game.table("shiftThreshold"));

const $ = (s) => document.getElementById(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const GROUPS = ui.groups ?? {
  arcana: { label: "Arcana", color: "#66c8e0" },
  folklore: { label: "Folklore", color: "#7cc29d" },
  poetry: { label: "Poetry", color: "#dfb46b" },
  metaphysics: { label: "Metaphysics", color: "#9db0dd" },
};
const WING_KEYS = Object.keys(GROUPS);
const WING_LIST = WING_KEYS.map((k) => GROUPS[k]);
const DISTRICTS = ui.districts ?? Array.from({ length: 12 }, (_, i) => `District ${i + 1}`);
const INDEX_NAME = ui.indexName ?? "THE INDEX";
const DIRS = ["N", "E", "S", "W"];
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const ROMAN = ["I", "II", "III"];

const passage = (idx) => packed.passages[idx] ?? { t: "", s: 0, k: "word" };
const sourceOf = (idx) => packed.sources[passage(idx).s] ?? { title: "Unknown", group: WING_KEYS[0] };
const tokenOf = (idx) => (passage(idx).k ?? "cipher").toUpperCase();
const groupOf = (idx) => GROUPS[sourceOf(idx).group] ?? WING_LIST[0];
const shortBook = (idx) => {
  const t = sourceOf(idx).title;
  return t.length > 22 ? t.slice(0, 21) + "…" : t;
};

function simBetween(aIdx, bIdx) {
  const { dim, vectors, norms } = surface;
  if (aIdx === bIdx) return 1000;
  let dot = 0;
  for (let d = 0, i = aIdx * dim, j = bIdx * dim; d < dim; d++) dot += vectors[i + d] * vectors[j + d];
  return Math.round((dot / (norms[aIdx] * norms[bIdx])) * 1000);
}

// ── Procedural WebAudio 1990s Synth (zero external assets) ───────────────────
const audio = (() => {
  let ctx = null;
  let on = true;
  const ensure = () => {
    if (!on) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx?.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  };
  const tone = (freq, dur, type = "triangle", gain = 0.08, slide = null, delay = 0) => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  };
  const noise = (dur, freq, q, gain = 0.09, delay = 0) => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(freq, t);
    flt.Q.setValueAtTime(q, t);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(t);
  };
  return {
    toggle() { on = !on; return on; },
    step() { noise(0.07, 420, 2.2, 0.07); tone(92, 0.06, "sine", 0.04, 62); },
    bump() { tone(75, 0.09, "square", 0.045, 48); },
    turn() { noise(0.05, 820, 3, 0.035); },
    shift() { noise(0.45, 190, 1.4, 0.14); tone(78, 0.42, "sawtooth", 0.05, 46); tone(116, 0.35, "triangle", 0.04, 64, 0.08); },
    res() { tone(330, 0.25, "triangle", 0.07); tone(495, 0.32, "sine", 0.065, null, 0.05); tone(660, 0.38, "triangle", 0.055, null, 0.1); },
    anti() { noise(0.16, 2200, 1.8, 0.1); tone(260, 0.18, "sawtooth", 0.06, 118); tone(185, 0.22, "square", 0.045, 92, 0.04); },
    warp() { tone(220, 0.36, "sine", 0.07, 660); tone(330, 0.4, "triangle", 0.06, 990, 0.06); noise(0.32, 1200, 3, 0.05); },
    paradox() { tone(110, 0.5, "sawtooth", 0.09, 55); tone(587, 0.35, "triangle", 0.07, 293, 0.04); noise(0.3, 1800, 1.2, 0.11); },
    clue() { tone(440, 0.22, "sine", 0.06); tone(554, 0.28, "triangle", 0.055, null, 0.07); },
    index() {
      [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => tone(f, 0.75, "triangle", 0.065, null, i * 0.08));
    },
  };
})();

// ── 4x4 Bayer Dithered 1990s Procedural Textures ───────────────────────────────
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function makeStoneTex(kind) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  // Base blue-gray stone fill
  const base = kind === "escher" ? [38, 56, 82] : kind === "index" ? [40, 54, 78] : [43, 57, 77];
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, 64, 64);

  // Ashlar stone blocks with 1990s pixel grain & bevels
  const rows = kind === "escher" ? 4 : 4;
  const rh = 64 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 16;
    const cols = 2;
    const cw = 32;
    for (let k = -1; k <= cols; k++) {
      const bx = k * cw + off;
      const by = r * rh;
      const shade = ((r * 7 + k * 13 + (kind === "escher" ? 3 : 0)) % 5 - 2) * 5;
      g.fillStyle = `rgb(${base[0] + shade},${base[1] + shade + 2},${base[2] + shade + 4})`;
      g.fillRect(bx + 1, by + 1, cw - 2, rh - 2);
      // Top/left catchlight
      g.fillStyle = `rgba(165, 194, 224, ${kind === "escher" ? 0.24 : 0.16})`;
      g.fillRect(bx + 1, by + 1, cw - 2, 1);
      g.fillRect(bx + 1, by + 1, 1, rh - 2);
      // Bottom/right mortar shadow
      g.fillStyle = "rgba(8, 13, 22, 0.72)";
      g.fillRect(bx, by + rh - 1, cw, 1);
      g.fillRect(bx + cw - 1, by, 1, rh);
    }
  }
  // Pixelated weathered speckle & damp streaks
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const h = ((x * 374761393 + y * 668265263) ^ (kind.length * 919)) & 255;
      if (h < 22) {
        g.fillStyle = "rgba(8, 12, 20, 0.26)";
        g.fillRect(x, y, 1, 1);
      } else if (h > 236) {
        g.fillStyle = "rgba(180, 205, 232, 0.18)";
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  if (kind === "escher") {
    // Glowing pale-cyan geometric Escher inlay lines so shifting walls are visually readable!
    g.strokeStyle = "rgba(111, 216, 236, 0.52)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(32, 4); g.lineTo(60, 32); g.lineTo(32, 60); g.lineTo(4, 32); g.closePath();
    g.moveTo(32, 16); g.lineTo(48, 32); g.lineTo(32, 48); g.lineTo(16, 32); g.closePath();
    g.stroke();
  } else if (kind === "index") {
    // Carved golden-silver bookshelf ribs & celestial arches
    g.fillStyle = "rgba(223, 180, 107, 0.34)";
    g.fillRect(4, 6, 56, 2);
    g.fillRect(4, 30, 56, 2);
    g.fillRect(4, 54, 56, 2);
    g.strokeStyle = "rgba(111, 216, 236, 0.35)";
    g.strokeRect(10.5, 10.5, 43, 43);
  } else {
    // Gothic stone blind arch & weathered moss smudge
    g.strokeStyle = "rgba(11, 17, 28, 0.42)";
    g.beginPath();
    g.moveTo(14, 64); g.lineTo(14, 24); g.quadraticCurveTo(32, 4, 50, 24); g.lineTo(50, 64);
    g.stroke();
  }
  return c;
}

const TEX = {
  wall: makeStoneTex("wall"),
  escher: makeStoneTex("escher"),
  index: makeStoneTex("index"),
};

// ── State & Animation Runtime ────────────────────────────────────────────────
let session = null;
let seedName = "";
let logFeed = [];
let anim = { bob: 0, turn: 0, shake: 0, flash: 0, flashColor: "#6fd8ec", cast: null, dust: [] };
let shownIndexVictory = false;
let modalRoomSelected = -1;

// Viewport geometry (Eye of the Beholder perspective boxes for depths 0..5)
const VW = 384;
const VH = 216;
const HORIZON = 98;
// Inner rectangle [x0, y0, x1, y1] of the center tile front-face at depth d (0=camera plane, 5=far wall)
const DEPTH_BOX = [
  [0, 0, VW, VH],
  [54, 28, VW - 54, VH - 26],
  [100, 50, VW - 100, VH - 50],
  [134, 68, VW - 134, VH - 68],
  [158, 80, VW - 158, VH - 82],
  [172, 88, VW - 172, VH - 92],
  [182, 94, VW - 182, VH - 98],
];

// ── State Query Helpers (pure readers of core Match state) ───────────────────
function getState() { return session.state(); }
function getRooms(st) {
  return Object.values(st.entities).filter((e) => e.kind === "room").map((e) => e.fields).sort((a, b) => a.idx - b.idx);
}
function getRoom(st, idx = st.game.roomIdx) {
  return getRooms(st).find((r) => r.idx === idx);
}
function getCards(st) {
  return Object.values(st.entities).filter((e) => e.kind === "card").map((e) => e.fields).sort((a, b) => a.slot - b.slot);
}
function getRoomFeatures(st, rIdx = st.game.roomIdx) {
  const room = getRoom(st, rIdx);
  return Object.values(st.entities)
    .filter((e) => e.kind === "feature" && e.fields.roomIdx === rIdx && (e.fields.visiblePhase === -1 || e.fields.visiblePhase === room.phase))
    .map((e) => e.fields);
}
function tileAt(room, x, y) {
  if (x < 0 || x >= 7 || y < 0 || y >= 7) return 0;
  return layouts[room.layout][y * 7 + x];
}
function isTileOpen(room, x, y) {
  const t = tileAt(room, x, y);
  return t === 1 || t >= 5 || (t === 2 && room.phase !== 2) || (t === 3 && room.phase !== 0) || (t === 4 && room.phase !== 1);
}
function isEscherTile(t) { return t === 2 || t === 3 || t === 4; }
function exitTarget(room, tile) {
  return tile === 5 ? room.nExit : tile === 6 ? room.eExit : tile === 7 ? room.sExit : tile === 8 ? room.wExit : -1;
}
function roomName(room) {
  return room.indexRoom ? INDEX_NAME : (DISTRICTS[room.idx % DISTRICTS.length] ?? `District ${room.idx + 1}`);
}
function featureAhead(st) {
  const g = st.game;
  const tx = g.px + DX[g.facing];
  const ty = g.py + DY[g.facing];
  return getRoomFeatures(st).find((f) => f.gx === tx && f.gy === ty) ?? null;
}

// ── Guardian Archetype Flavor ────────────────────────────────────────────────
function guardianMeta(feat) {
  const eff = feat.stance === "polarity" ? (feat.state === 0 ? "harmony" : "antithesis") : feat.stance;
  if (feat.stance === "antithesis") {
    return { title: "Iron Censor", cue: "Shatters on Antithesis", hint: "Play a word OPPOSITE in meaning to shatter its dogma." };
  }
  if (feat.stance === "harmony") {
    return { title: "Lost Shade", cue: "Pacified by Harmony", hint: "Play a RESONANT word to soothe & befriend it." };
  }
  if (feat.stance === "polarity") {
    return {
      title: "Escher Chimera",
      cue: eff === "harmony" ? "Polarity: Craves Harmony" : "Polarity: Breaks on Antithesis",
      hint: "Shifts polarity every turn! Match its current phase.",
    };
  }
  return {
    title: "Archivist Wyrm",
    cue: `Craves ${WING_LIST[wingSources[passage(feat.anchor.x).s]]?.label ?? "Same Wing"} / Echo / Tier II+`,
    hint: "Crack its shell with matching Wing, an active Echo Chain, or Found cards.",
  };
}

// ── Chronicle Feedback Builder (from core's structured lastAction/lastResult) ─
function buildChronicleEntry(st) {
  const g = st.game;
  const act = g.lastAction;
  const res = g.lastResult;
  const cardW = tokenOf(g.lastCard.x);
  const sim = g.lastSim;
  const simPct = Math.round(sim / 10);
  const simTag = `${sim >= 0 ? "+" : ""}${simPct}%`;
  const extraW = tokenOf(g.lastExtra.x);
  const extraQ = passage(g.lastExtra.x).t;
  const destName = roomName(getRoom(st, g.roomIdx));
  const pfx = g.paradoxTriggered ? "PARADOX SURGE! " : "";

  if (act === "start") {
    return { cls: "res", text: "You enter the shifting stone alleys of The Library District. Examine the bookshelf ahead or speak a word at the Wayshrine." };
  }
  if (act === "step") {
    if (res === "wall") return { cls: "", text: "Cold wet granite bars the way." };
    if (res === "blocked") return { cls: "anti", text: "Something stands directly in the street ahead. Speak a word to engage it." };
    if (res === "cross") return { cls: "res", text: `You cross beneath the stone archway into ${destName}.` };
    return null;
  }
  if (act === "turn") return null;
  if (act === "relic" && res === "pickup") {
    return { cls: "ok", text: `Claimed Tier ${ROMAN[g.lastPower - 1]} card [${tokenOf(g.lastTarget.x)}] — "${passage(g.lastTarget.x).t}"` };
  }
  if (act === "examine") {
    if (res === "clue") return { cls: "ok", text: `Clue recorded (#${g.cluesFound.length}): "${passage(g.lastTarget.x).t}" (${sourceOf(g.lastTarget.x).title}).` };
    if (res === "inspect") return { cls: "", text: `Examining: "${passage(g.lastTarget.x).t}" — speak a word card (1–7) to interact.` };
    return { cls: "", text: `Inscribed in the cobblestones: "${passage(g.lastTarget.x).t}"` };
  }
  if (act === "index") {
    if (res === "sealed") return { cls: "shift", text: "THE INDEX GATE is sealed! Uncover 3 clues, speak an attuned word at its arch, or fold here via Wayshrine." };
    if (res === "unsealed") return { cls: "ok", text: `${cardW} (${simTag}) shattered the seal on THE INDEX! Step through the archway!` };
    if (res === "found") return { cls: "shift", text: `THE INDEX UNCOVERED! The Escher veil parts — the true structure of the Library District stands revealed.` };
    if (res === "commune") return { cls: "res", text: `The Master Codex answers ${cardW} (${simTag}): "${passage(g.indexThesis.x).t}"` };
  }
  if (act === "wayshrine") {
    if (res === "inversion") return { cls: "shift", text: `${pfx}INVERSION LEAP! ${cardW} (${simTag}) violently folded the cobbles to the far edge: ${destName}!` };
    if (res === "index_warp") return { cls: "shift", text: `${pfx}WAYSHRINE LOCKED ON THE INDEX! ${cardW} (${simTag}) bent the labyrinth straight to THE INDEX!` };
    return { cls: "res", text: `${pfx}Wayshrine answered ${cardW} (${simTag}) — streets folded upward into ${destName}.` };
  }
  if (act === "guardian") {
    if (res === "befriend") return { cls: "ok", text: `${pfx}${cardW} (${simTag}) soothed the Word-Guardian into peace! Gained [${extraW}] & +3 Lucidity.` };
    if (res === "vanquish") return { cls: "ok", text: `${pfx}${cardW} (${simTag}) unmade the Word-Guardian! Claimed [${extraW}].` };
    if (res === "shatter") return { cls: "res", text: `${pfx}SHATTER! Opposite word ${cardW} (${simTag}) tore ${g.lastPower} words from the Censor!` };
    if (res === "soothe") return { cls: "res", text: `${pfx}RESONANCE! ${cardW} (${simTag}) calmed ${g.lastPower} fury from the Shade!` };
    if (res === "crack") return { cls: "res", text: `${pfx}CRACK! ${cardW} (${simTag}) broke the Wyrm's binding for ${g.lastPower}!` };
    if (res === "paradox_strike") return { cls: "shift", text: `PARADOX SURGE! ${cardW} blasted the Guardian for ${g.lastPower} damage & stunned its reply!` };
    if (res === "fed") return { cls: "anti", text: `${cardW} (${simTag}) AGREED with the Dogmatist! It healed & struck your Lucidity!` };
    if (res === "enraged") return { cls: "anti", text: `Discordant ${cardW} (${simTag}) enraged the Shade! It lashed back sharply!` };
    if (res === "absorbed") return { cls: "anti", text: `The Wyrm swallowed mundane ${cardW} lightly (${g.lastPower}). Try matching Wing, Echo, or Tier II+!` };
    return { cls: "", text: `${pfx}${cardW} (${simTag}) grazed the Guardian for ${g.lastPower}. Watch its stance!` };
  }
  if (act === "scales") {
    if (res === "solved") return { cls: "ok", text: `${pfx}SCALES BALANCED with ${cardW} (${simTag})! Gained Tier ${ROMAN[g.lastPower - 1]} [${extraW}], Clue & +3 Lucidity!` };
    return { cls: "anti", text: `${cardW} (${simTag}) tilted the Scales off-balance! Tension rose.` };
  }
  if (act === "lectern") {
    if (res === "synthesized") return { cls: "ok", text: `${pfx}MISSING VERSE BRIDGED by ${cardW} (${simTag})! Forged Illuminated [${extraW}] & +4 Lucidity!` };
    if (res === "half_bridge") return { cls: "res", text: `${cardW} (${simTag}) lit ONE page! The lectern offered a bridging Tier II card [${extraW}].` };
    return { cls: "anti", text: `${cardW} (${simTag}) did not bridge both verses on the Lectern.` };
  }
  if (act === "gargoyle") {
    if (res === "blessed") return { cls: "ok", text: `${pfx}The Gargoyle bowed to ${cardW} (${simTag}) — dropped [${extraW}] & whispered an Index Clue!` };
    if (res === "laugh_shift") return { cls: "shift", text: `The Gargoyle cackled at opposite ${cardW} (${simTag}) and rotated the Escher streets! (+2 Lucidity)` };
    return { cls: "res", text: `The Gargoyle traded ${cardW} (${simTag}) for a drifting Tier II card [${extraW}].` };
  }
  if (act === "brazier") {
    return { cls: "ok", text: `${pfx}Brazier fused ${cardW} (${simTag}) into Tier ${ROMAN[g.lastPower - 1]} [${extraW}] — Lucidity restored & tension calmed!` };
  }
  if (act === "mirror") {
    if (res === "elevate") return { cls: "ok", text: `${pfx}Mirror elevated resonant ${cardW} (${simTag}) into Tier ${ROMAN[g.lastPower - 1]} [${extraW}]!` };
    return { cls: "shift", text: `${pfx}Mirror INVERTED ${cardW} (${simTag}) into an Antithesis Tier II blade: [${extraW}]!` };
  }
  if (act === "bookshelf") {
    if (res === "shake_stacks") return { cls: "shift", text: `Discordant ${cardW} (${simTag}) shook the stacks! Illuminated [${extraW}] tumbled down (-2 Lucidity, Shift!).` };
    if (res === "pull_found") return { cls: "ok", text: `${cardW} (${simTag}) called down Tier II [${extraW}] from the shelf & logged an Index Clue!` };
    return { cls: "", text: `Browsed with ${cardW} (${simTag}) — drew midpoint word [${extraW}].` };
  }
  if (act === "street") {
    if (res === "attune") return { cls: "ok", text: `${pfx}${cardW} (${simTag}) attuned the cobbles (+2 Lucidity${g.lastExtra.x !== 0 ? ", hidden Clue uncovered!" : "!"})` };
    if (res === "fracture") return { cls: "shift", text: `${pfx}Opposite ${cardW} (${simTag}) FRACTURED the Escher masonry — streets rearranged!` };
    return { cls: "", text: `The stone echoed ${cardW} (${simTag}) with a whisper: "${extraQ}"` };
  }
  return null;
}

// ── Dispatch Intent to Core + Trigger Animations/Audio ───────────────────────
function dispatch(intent, params = {}) {
  const st = getState();
  if (st.ended) return;
  const ok = session.act(intent, params);
  if (!ok) {
    if (intent === "step") {
      anim.shake = 5;
      audio.bump();
    }
    return;
  }
  const next = getState();
  const g = next.game;

  // Trigger audio & kinetic animation
  if (intent === "step") {
    if (g.lastResult === "wall" || g.lastResult === "blocked" || g.lastResult === "sealed") {
      anim.shake = 5;
      audio.bump();
    } else {
      anim.bob = 1;
      audio.step();
    }
  } else if (intent === "turn") {
    anim.turn = params.delta > 0 ? 1 : -1;
    audio.turn();
  } else if (intent === "examine") {
    if (g.lastResult === "clue" || g.lastResult === "pickup") audio.clue();
    else audio.turn();
  } else if (intent === "speak") {
    const word = tokenOf(g.lastCard.x);
    let kind = "res";
    if (g.paradoxTriggered) {
      kind = "paradox";
      anim.flash = 1;
      anim.flashColor = "#f4dfae";
      anim.shake = 10;
      audio.paradox();
    } else if (g.lastAction === "wayshrine") {
      kind = "warp";
      anim.flash = 0.85;
      anim.flashColor = "#6fd8ec";
      audio.warp();
    } else if (g.lastResult === "shatter" || g.lastResult === "fracture" || g.lastResult === "invert" || g.lastResult === "enraged" || g.lastResult === "fed") {
      kind = "anti";
      anim.shake = 7;
      anim.flash = 0.5;
      anim.flashColor = "#cf6b6f";
      audio.anti();
    } else {
      anim.flash = 0.45;
      anim.flashColor = "#6fd8ec";
      audio.res();
    }
    anim.cast = { word, kind, t: 0 };
  }

  if (g.lastShifted) {
    anim.shake = Math.max(anim.shake, 11);
    audio.shift();
    for (let i = 0; i < 28; i++) {
      anim.dust.push({ x: Math.random() * VW, y: Math.random() * 60, vy: 0.9 + Math.random() * 1.8, life: 1 });
    }
  }

  const entry = buildChronicleEntry(next);
  if (entry) {
    logFeed.unshift(entry);
    if (g.lastShifted && g.lastAction !== "street" && g.lastResult !== "laugh_shift") {
      logFeed.unshift({ cls: "shift", text: `ESCHER SHIFT #${g.shiftCount}: Stone walls groaned and neighboring archways drifted!` });
    }
    logFeed = logFeed.slice(0, 6);
  }

  renderUI();

  if (g.indexFound && !shownIndexVictory) {
    shownIndexVictory = true;
    audio.index();
    setTimeout(() => openMapModal(true), 260);
  } else if (next.ended) {
    openEndModal(next.ended);
  }
}

// ── First-Person 1990s Eye-of-the-Beholder Pixel Renderer ────────────────────
const vCanvas = $("view");
const vctx = vCanvas.getContext("2d");
vctx.imageSmoothingEnabled = false;

function drawEscherSky(ctx, room, facing, t) {
  // Deep stormy 1990s blue-gray night gradient with Bayer dither bands
  const bands = room.indexRoom
    ? ["#081020", "#0e1a32", "#162646", "#20345a", "#2b426a"]
    : ["#080d16", "#0f1726", "#162235", "#1f2e46", "#2a3c58"];
  const bh = Math.ceil(HORIZON / bands.length);
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, i * bh, VW, bh + 1);
    if (i < bands.length - 1) {
      // Ordered Bayer dither seam
      ctx.fillStyle = bands[i + 1];
      const y0 = (i + 1) * bh - 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < VW; x += 2) {
          if (BAYER[y][x & 3] < (y + 1) * 4) ctx.fillRect(x, y0 + y, 2, 1);
        }
      }
    }
  }

  // Pale mist / moon / stars
  const seed = room.idx * 97 + facing * 31 + room.phase * 17;
  if (room.indexRoom) {
    // Celestial Astrolabe Dome of The Index!
    ctx.strokeStyle = "rgba(223, 180, 107, 0.32)";
    ctx.lineWidth = 1;
    for (let r = 28; r <= 120; r += 22) {
      ctx.beginPath();
      ctx.ellipse(VW / 2, 46, r * 1.5, r * 0.45, Math.sin(t * 0.35 + r) * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 36; i++) {
      const sx = ((seed * 13 + i * 73) % (VW - 20)) + 10;
      const sy = ((seed * 7 + i * 29) % 76) + 6;
      ctx.fillStyle = i % 3 === 0 ? "#dfb46b" : "#9ff0ff";
      ctx.fillRect(sx, sy, 1 + (i % 2), 1 + (i % 2));
    }
    return;
  }

  // Crescent moon & drifting slate cloud slivers
  const mx = ((seed * 19) % 240) + 70;
  const my = 18 + (room.phase * 6);
  ctx.fillStyle = "#b7cbe0";
  ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = bands[1];
  ctx.beginPath(); ctx.arc(mx + 4, my - 2, 8, 0, Math.PI * 2); ctx.fill();

  // Absurd Escher Medieval City Skyline: crooked spires, inverted staircases, sideways bridges!
  const shiftOff = room.phase * 14;
  ctx.fillStyle = "#121b2b";
  // Far gabled stone towers & watchtowers
  for (let i = 0; i < 7; i++) {
    const tx = ((i * 64 + seed * 11 + shiftOff) % (VW + 40)) - 20;
    const tw = 24 + ((i * 13) % 22);
    const th = 42 + ((i * 19 + room.phase * 11) % 34);
    ctx.fillRect(tx, HORIZON - th, tw, th);
    // Pointed spire / crenellations
    ctx.beginPath();
    ctx.moveTo(tx - 2, HORIZON - th);
    ctx.lineTo(tx + tw / 2, HORIZON - th - 16 - (i % 3) * 6);
    ctx.lineTo(tx + tw + 2, HORIZON - th);
    ctx.fill();
    // Tiny lit cyan/amber lancet window
    ctx.fillStyle = i % 2 === 0 ? "rgba(111,216,236,0.45)" : "rgba(223,180,107,0.4)";
    ctx.fillRect(tx + Math.floor(tw / 2) - 1, HORIZON - th + 8, 2, 6);
    ctx.fillStyle = "#121b2b";
  }

  // SIGNATURE ESCHER MOTIF: Upside-down hanging stone bridge & inverted staircase spanning overhead!
  const bridgeY = 22 + room.phase * 9;
  ctx.fillStyle = "#1c283d";
  ctx.fillRect(0, bridgeY, VW, 7);
  ctx.fillStyle = "#485f7d";
  ctx.fillRect(0, bridgeY + 6, VW, 1);
  // Inverted stone steps hanging downward from the upper arch!
  const stairX = 76 + room.phase * 48;
  ctx.fillStyle = "#223149";
  for (let s = 0; s < 8; s++) {
    const sx = stairX + s * 10;
    const sh = 6 + s * 3;
    ctx.fillRect(sx, bridgeY + 7, 10, sh);
    ctx.fillStyle = "#567093";
    ctx.fillRect(sx, bridgeY + 7 + sh - 1, 10, 1);
    ctx.fillStyle = "#223149";
  }
  // Inverted gothic arches beneath the overpass
  ctx.strokeStyle = "#314663";
  ctx.lineWidth = 2;
  for (let ax = 24; ax < VW; ax += 72) {
    ctx.beginPath();
    ctx.arc(ax, bridgeY + 7, 18, 0, Math.PI, false);
    ctx.stroke();
  }
}

function drawCobbleFloor(ctx, room) {
  // Blue-gray perspective flagstone floor from HORIZON to VH
  const grad = ctx.createLinearGradient(0, HORIZON, 0, VH);
  grad.addColorStop(0, "#101826");
  grad.addColorStop(0.35, "#1b283c");
  grad.addColorStop(1, "#2a3c56");
  ctx.fillStyle = grad;
  ctx.fillRect(0, HORIZON, VW, VH - HORIZON);

  // Perspective cobble rows & radial mortar seams
  ctx.strokeStyle = "rgba(8, 13, 22, 0.72)";
  ctx.lineWidth = 1;
  for (let d = 1; d <= 4; d++) {
    const y = DEPTH_BOX[d][3];
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke();
    // Subtle moonlit wet-stone catchlight below seam
    ctx.fillStyle = `rgba(140, 174, 210, ${0.14 - d * 0.025})`;
    ctx.fillRect(0, y + 1, VW, 1);
  }
  // Perspective lane lines converging to center horizon
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(VW / 2 + k * 24, HORIZON);
    ctx.lineTo(VW / 2 + k * 145, VH);
    ctx.stroke();
  }
  if (room.indexRoom) {
    // Luminous brass-cyan compass rose inlaid in The Index floor!
    ctx.strokeStyle = "rgba(223, 180, 107, 0.35)";
    ctx.beginPath();
    ctx.ellipse(VW / 2, VH - 34, 118, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function fogAlpha(depth) {
  return [0, 0.12, 0.30, 0.48, 0.64, 0.78][Math.min(5, Math.max(0, depth))];
}

function drawFrontWall(ctx, x0, y0, x1, y1, depth, tile, room, sealedArch) {
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const tex = room.indexRoom ? TEX.index : isEscherTile(tile) ? TEX.escher : TEX.wall;
  ctx.drawImage(tex, x0, y0, w, h);

  // Medieval crenellated parapet / carved cornice along the roofline of stone walls
  if (depth <= 4 && !isEscherTile(tile)) {
    const ph = Math.max(2, Math.round(h * 0.065));
    ctx.fillStyle = "#2b3b54";
    ctx.fillRect(x0, y0 - ph, w, ph);
    const teeth = 4;
    const tw = w / (teeth * 2);
    ctx.fillStyle = "#485f7d";
    for (let i = 0; i < teeth; i++) {
      ctx.fillRect(x0 + i * tw * 2 + 1, y0 - ph - Math.max(2, ph), tw, ph);
    }
    ctx.fillStyle = "rgba(170, 196, 224, 0.25)";
    ctx.fillRect(x0, y0, w, 1);
  }

  // If archway (5..8): carve out a recessed gothic stone arch portal!
  if (tile >= 5) {
    const ax = x0 + w * 0.18;
    const aw = w * 0.64;
    const ay = y0 + h * 0.12;
    const ah = h * 0.88;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax, y1);
    ctx.lineTo(ax, ay + aw * 0.38);
    ctx.quadraticCurveTo(ax + aw * 0.5, ay - aw * 0.16, ax + aw, ay + aw * 0.38);
    ctx.lineTo(ax + aw, y1);
    ctx.closePath();
    if (sealedArch) {
      // Locked Index Gate: glowing iron-and-brass portcullis with runes
      ctx.fillStyle = "#101a2c";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "#dfb46b";
      ctx.lineWidth = Math.max(1, Math.floor(w / 40));
      for (let bx = ax + aw * 0.18; bx < ax + aw; bx += aw * 0.18) {
        ctx.beginPath(); ctx.moveTo(bx, ay); ctx.lineTo(bx, y1); ctx.stroke();
      }
      for (let by = ay + ah * 0.25; by < y1; by += ah * 0.25) {
        ctx.beginPath(); ctx.moveTo(ax, by); ctx.lineTo(ax + aw, by); ctx.stroke();
      }
      ctx.strokeStyle = "#6fd8ec";
      ctx.beginPath();
      ctx.arc(ax + aw / 2, ay + ah * 0.48, aw * 0.2, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Open Escher Street Archway: swirling blue-silver depth mist!
      const gr = ctx.createLinearGradient(0, ay, 0, y1);
      gr.addColorStop(0, "#0b1525");
      gr.addColorStop(0.55, "#233d5c");
      gr.addColorStop(1, "#4d789e");
      ctx.fillStyle = gr;
      ctx.fill();
    }
    ctx.restore();
    // Carved stone voussoir rim
    ctx.strokeStyle = sealedArch ? "#dfb46b" : "#7e98b8";
    ctx.lineWidth = Math.max(1, 3 - Math.floor(depth / 2));
    ctx.beginPath();
    ctx.moveTo(ax, y1);
    ctx.lineTo(ax, ay + aw * 0.38);
    ctx.quadraticCurveTo(ax + aw * 0.5, ay - aw * 0.16, ax + aw, ay + aw * 0.38);
    ctx.lineTo(ax + aw, y1);
    ctx.stroke();
  }

  // Depth fog shading
  const fa = fogAlpha(depth);
  if (fa > 0) {
    ctx.fillStyle = `rgba(9, 14, 24, ${fa})`;
    ctx.fillRect(x0, y0, w, h);
  }
  ctx.strokeStyle = "rgba(7, 11, 18, 0.7)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
}

function drawSideWall(ctx, side, depth, tile, room, t = 0) {
  // Side trapezoid from depth `depth` (near) to `depth + 1` (far)
  const near = DEPTH_BOX[depth];
  const far = DEPTH_BOX[depth + 1];
  const xNear = side < 0 ? near[0] : near[2];
  const xFar = side < 0 ? far[0] : far[2];
  const xMin = Math.min(xNear, xFar);
  const xMax = Math.max(xNear, xFar);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(xNear, near[1]);
  ctx.lineTo(xFar, far[1]);
  ctx.lineTo(xFar, far[3]);
  ctx.lineTo(xNear, near[3]);
  ctx.closePath();
  ctx.clip();

  // Fill angled wall using stone texture + darkened side light + courses
  const w = Math.max(1, xMax - xMin);
  const h = near[3] - near[1];
  const tex = room.indexRoom ? TEX.index : isEscherTile(tile) ? TEX.escher : TEX.wall;
  ctx.drawImage(tex, xMin, near[1], w, h);

  // Angled side-wall shadow + depth fog
  const fa = Math.min(0.84, fogAlpha(depth) + 0.15);
  ctx.fillStyle = `rgba(8, 13, 22, ${fa})`;
  ctx.fillRect(xMin, near[1], w, h);

  // Perspective mortar lines following wall slope!
  ctx.strokeStyle = "rgba(6, 10, 17, 0.65)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const f = i / 4;
    ctx.beginPath();
    ctx.moveTo(xNear, near[1] + (near[3] - near[1]) * f);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * f);
    ctx.stroke();
  }
  // If Escher slab, glowing cyan diagonal chevron along perspective wall
  if (isEscherTile(tile)) {
    ctx.strokeStyle = `rgba(111, 216, 236, ${Math.max(0.15, 0.55 - depth * 0.1)})`;
    ctx.beginPath();
    ctx.moveTo(xNear, (near[1] + near[3]) / 2);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * 0.25);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * 0.75);
    ctx.closePath();
    ctx.stroke();
  }
  // If Archway on side wall, show recessed misty side arch!
  if (tile >= 5) {
    const mx = (xNear + xFar) / 2;
    const archW = Math.max(4, Math.abs(xFar - xNear) * 0.52);
    const topY = (near[1] + far[1]) / 2 + (near[3] - near[1]) * 0.14;
    const botY = (near[3] + far[3]) / 2;
    ctx.fillStyle = "#1a304a";
    ctx.fillRect(mx - archW / 2, topY, archW, botY - topY);
    ctx.strokeStyle = "#7a95b5";
    ctx.strokeRect(mx - archW / 2, topY, archW, botY - topY);
  } else if (depth === 1 || depth === 2) {
    // Wrought-iron medieval wall sconce lantern casting flickering blue-amber light!
    const lx = (xNear + xFar) / 2;
    const ly = (near[1] + far[1]) / 2 + ((near[3] - near[1]) * 0.34);
    const flick = 0.75 + 0.25 * Math.sin(t * 8 + depth * 3 + side);
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, depth === 1 ? 26 : 16);
    glow.addColorStop(0, `rgba(223, 180, 107, ${0.32 * flick})`);
    glow.addColorStop(0.5, `rgba(111, 216, 236, ${0.14 * flick})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(xMin, near[1], w, h);
    ctx.fillStyle = "#1a2330";
    ctx.fillRect(lx - 2, ly + 1, 4, 5);
    ctx.fillStyle = room.indexRoom ? "#f4dfae" : "#dfb46b";
    ctx.fillRect(lx - 1.5, ly - 3, 3, 4);
  }
  ctx.restore();

  // Crisp edge outline
  ctx.strokeStyle = "rgba(6, 10, 18, 0.85)";
  ctx.beginPath();
  ctx.moveTo(xNear, near[1]); ctx.lineTo(xFar, far[1]);
  ctx.lineTo(xFar, far[3]); ctx.lineTo(xNear, near[3]);
  ctx.stroke();
}

// ── Procedural 1990s Pixel-Art Sprites for All 10 Semantic Features ──────────
function drawFeatureSprite(ctx, feat, cx, baseY, scale, depth, t) {
  const s = scale;
  const ftype = feat.ftype;
  const solved = feat.state >= 2;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(baseY));

  // Ground shadow oval
  ctx.fillStyle = "rgba(4, 7, 13, 0.62)";
  ctx.beginPath();
  ctx.ellipse(0, -1, 24 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (ftype === "wayshrine") {
    // Faceted blue-slate obelisk with orbiting cyan runic rings
    const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
    ctx.fillStyle = "#263750";
    ctx.fillRect(-16 * s, -12 * s, 32 * s, 12 * s);
    ctx.fillStyle = "#3b5274";
    ctx.beginPath();
    ctx.moveTo(-10 * s, -12 * s);
    ctx.lineTo(-7 * s, -74 * s);
    ctx.lineTo(0, -88 * s);
    ctx.lineTo(7 * s, -74 * s);
    ctx.lineTo(10 * s, -12 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#627da3";
    ctx.fillRect(-7 * s, -72 * s, 3 * s, 58 * s);
    // Glowing cyan rune channel
    ctx.fillStyle = `rgba(111, 216, 236, ${pulse})`;
    ctx.fillRect(-2 * s, -68 * s, 4 * s, 44 * s);
    // Spinning celestial ring
    ctx.strokeStyle = `rgba(159, 240, 255, ${0.5 + 0.35 * pulse})`;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.ellipse(0, -56 * s, 22 * s, 7 * s, Math.sin(t * 1.4) * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -56 * s, 18 * s, 6 * s, -Math.sin(t * 1.1) * 0.4 + 0.6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ftype === "guardian") {
    if (solved) {
      // Vanquished / befriended drifting ink-embers on the cobbles
      ctx.fillStyle = feat.state === 3 ? "rgba(111,216,236,0.45)" : "rgba(140,160,185,0.3)";
      for (let i = 0; i < 6; i++) {
        const ax = Math.sin(t * 2 + i * 1.4) * 14 * s;
        const ay = -8 * s - ((t * 12 + i * 7) % 24) * s;
        ctx.fillRect(ax, ay, 2 * s, 2 * s);
      }
      ctx.restore();
      return;
    }
    const hover = Math.sin(t * 2.8) * 3 * s;
    const eff = feat.stance === "polarity" ? (feat.state === 0 ? "harmony" : "antithesis") : feat.stance;
    const aura = eff === "antithesis" ? "#cf6b6f" : eff === "harmony" ? "#6fd8ec" : "#dfb46b";

    // Spectral silhouette by Guardian archetype
    if (feat.stance === "antithesis") {
      // Iron Censor: towering hooded slate warden with iron-bound dogma shield
      ctx.fillStyle = "#182234";
      ctx.beginPath();
      ctx.moveTo(-20 * s, -2 * s);
      ctx.lineTo(-14 * s, -64 * s + hover);
      ctx.lineTo(0, -82 * s + hover);
      ctx.lineTo(14 * s, -64 * s + hover);
      ctx.lineTo(20 * s, -2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#5a7294";
      ctx.stroke();
      // Iron mask & crimson slit eyes
      ctx.fillStyle = "#6c84a6";
      ctx.fillRect(-7 * s, -72 * s + hover, 14 * s, 14 * s);
      ctx.fillStyle = aura;
      ctx.fillRect(-5 * s, -66 * s + hover, 4 * s, 2 * s);
      ctx.fillRect(1 * s, -66 * s + hover, 4 * s, 2 * s);
      // Heavy chained codex-shield
      ctx.fillStyle = "#2b3b54";
      ctx.fillRect(-13 * s, -46 * s + hover, 26 * s, 28 * s);
      ctx.strokeStyle = aura;
      ctx.strokeRect(-13 * s, -46 * s + hover, 26 * s, 28 * s);
    } else if (feat.stance === "harmony") {
      // Lost Shade: luminous drifting parchment-ribbon wraith
      ctx.fillStyle = "rgba(38, 62, 88, 0.9)";
      ctx.beginPath();
      ctx.ellipse(0, -48 * s + hover, 16 * s, 32 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = aura;
      ctx.stroke();
      // Trailing word-ribbons
      ctx.fillStyle = "#b8cee3";
      for (let r = -2; r <= 2; r++) {
        const sway = Math.sin(t * 3 + r) * 4 * s;
        ctx.fillRect(r * 6 * s + sway - 1.5 * s, -24 * s, 3 * s, 22 * s);
      }
      ctx.fillStyle = "#0b111c";
      ctx.fillRect(-6 * s, -62 * s + hover, 4 * s, 5 * s);
      ctx.fillRect(2 * s, -62 * s + hover, 4 * s, 5 * s);
      ctx.fillStyle = "#9ff0ff";
      ctx.fillRect(-5 * s, -60 * s + hover, 2 * s, 2 * s);
      ctx.fillRect(3 * s, -60 * s + hover, 2 * s, 2 * s);
    } else if (feat.stance === "polarity") {
      // Escher Chimera: impossible rotating geometric polyhedron sentinel!
      ctx.save();
      ctx.translate(0, -48 * s + hover);
      ctx.rotate(Math.sin(t * 1.4) * 0.45);
      ctx.fillStyle = "#263a56";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * 22 * s;
        const py = Math.sin(a) * 26 * s;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = aura;
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.stroke();
      // Inner inverted triangle & glowing eye
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Archivist Wyrm: coiled leather-and-stone book serpent
      ctx.strokeStyle = "#4d678a";
      ctx.lineWidth = Math.max(2, 9 * s);
      ctx.beginPath();
      ctx.moveTo(-16 * s, -6 * s);
      ctx.bezierCurveTo(-22 * s, -28 * s, 22 * s, -34 * s, -12 * s, -54 * s + hover);
      ctx.bezierCurveTo(-18 * s, -68 * s + hover, 12 * s, -78 * s + hover, 4 * s, -76 * s + hover);
      ctx.stroke();
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(4 * s, -74 * s + hover, 5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0a0f18";
      ctx.fillRect(3 * s, -76 * s + hover, 2 * s, 4 * s);
    }

    // SIGNATURE DETAIL: Orbiting Corpus Words literally forming the Word-Guardian!
    if (depth <= 2) {
      const words = passage(feat.anchor.x).t.split(" ").filter((w) => w.length > 3).slice(0, 4);
      ctx.font = `bold ${Math.max(6, Math.round(7.5 * s))}px monospace`;
      ctx.textAlign = "center";
      words.forEach((w, i) => {
        const ang = t * 1.1 + (i * Math.PI * 2) / Math.max(1, words.length);
        const ox = Math.cos(ang) * 28 * s;
        const oy = -48 * s + Math.sin(ang) * 18 * s + hover;
        ctx.fillStyle = "rgba(8, 13, 22, 0.78)";
        const tw = ctx.measureText(w.toUpperCase()).width + 4;
        ctx.fillRect(ox - tw / 2, oy - 6 * s, tw, 9 * s);
        ctx.fillStyle = i === 0 ? aura : "#d8e3ef";
        ctx.fillText(w.toUpperCase(), ox, oy + 1 * s);
      });
    }

    // Retro pixel HP bar above guardian
    const bw = 36 * s;
    const bh = Math.max(3, 4 * s);
    ctx.fillStyle = "#080d16";
    ctx.fillRect(-bw / 2 - 1, -92 * s + hover, bw + 2, bh + 2);
    ctx.fillStyle = aura;
    ctx.fillRect(-bw / 2, -91 * s + hover, bw * (feat.hp / feat.hpMax), bh);
  } else if (ftype === "scales") {
    // Wrought-iron Twin Scales (inverted beam if antithesis!)
    const tilt = solved ? 0 : Math.sin(t * 2.1) * 0.16;
    const inv = feat.stance === "antithesis";
    ctx.fillStyle = "#3a4f6d";
    ctx.fillRect(-10 * s, -8 * s, 20 * s, 8 * s);
    ctx.fillRect(-2.5 * s, -68 * s, 5 * s, 60 * s);
    ctx.save();
    ctx.translate(0, -64 * s);
    ctx.rotate(tilt);
    ctx.fillStyle = inv ? "#cf6b6f" : "#9cb1c8";
    ctx.fillRect(-24 * s, -2 * s, 48 * s, 4 * s);
    // Hanging pans
    for (const side of [-1, 1]) {
      const px = side * 20 * s;
      const py = inv ? -16 * s : 18 * s;
      ctx.strokeStyle = "#7a93b4";
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = solved ? "#7cc29d" : (inv ? "#cf6b6f" : "#dfb46b");
      ctx.fillRect(px - 8 * s, py, 16 * s, 4 * s);
    }
    ctx.restore();
  } else if (ftype === "lectern") {
    // Missing Verse Dual-Lectern with glowing open folios
    ctx.fillStyle = "#2b3d57";
    ctx.fillRect(-20 * s, -36 * s, 40 * s, 36 * s);
    ctx.fillStyle = "#486082";
    ctx.fillRect(-24 * s, -42 * s, 48 * s, 8 * s);
    // Open twin pages
    ctx.fillStyle = solved ? "#7cc29d" : "#dce6f0";
    ctx.fillRect(-20 * s, -50 * s, 18 * s, 11 * s);
    ctx.fillRect(2 * s, -50 * s, 18 * s, 11 * s);
    // Floating ink sparks
    ctx.fillStyle = solved ? "#7cc29d" : "#6fd8ec";
    for (let i = 0; i < 5; i++) {
      const sy = -54 * s - ((t * 14 + i * 7) % 24) * s;
      ctx.fillRect((-12 + i * 6) * s, sy, 2 * s, 2 * s);
    }
  } else if (ftype === "gargoyle") {
    // Perched winged stone grotesque with pulsing cyan eyes
    ctx.fillStyle = "#31445f";
    ctx.fillRect(-14 * s, -32 * s, 28 * s, 32 * s);
    // Wings
    ctx.fillStyle = "#465e80";
    ctx.beginPath();
    ctx.moveTo(-8 * s, -48 * s); ctx.lineTo(-28 * s, -72 * s); ctx.lineTo(-14 * s, -34 * s);
    ctx.moveTo(8 * s, -48 * s); ctx.lineTo(28 * s, -72 * s); ctx.lineTo(14 * s, -34 * s);
    ctx.fill();
    // Body & horned head
    ctx.fillStyle = "#567094";
    ctx.fillRect(-11 * s, -58 * s, 22 * s, 28 * s);
    ctx.fillRect(-8 * s, -70 * s, 16 * s, 14 * s);
    ctx.fillStyle = solved ? "#dfb46b" : "#6fd8ec";
    ctx.fillRect(-5 * s, -65 * s, 3 * s, 3 * s);
    ctx.fillRect(2 * s, -65 * s, 3 * s, 3 * s);
  } else if (ftype === "brazier") {
    // Iron tripod bowl with flickering cyan-amber pixel fire
    ctx.strokeStyle = "#495f7d";
    ctx.lineWidth = Math.max(1, 3 * s);
    ctx.beginPath();
    ctx.moveTo(-14 * s, 0); ctx.lineTo(-8 * s, -30 * s);
    ctx.moveTo(14 * s, 0); ctx.lineTo(8 * s, -30 * s);
    ctx.moveTo(0, -2 * s); ctx.lineTo(0, -30 * s);
    ctx.stroke();
    ctx.fillStyle = "#223148";
    ctx.beginPath();
    ctx.moveTo(-20 * s, -38 * s); ctx.lineTo(20 * s, -38 * s); ctx.lineTo(12 * s, -26 * s); ctx.lineTo(-12 * s, -26 * s);
    ctx.closePath();
    ctx.fill();
    // Animated layered pixel flame
    const fl = Math.sin(t * 11) * 4 * s;
    ctx.fillStyle = "#5fd4e8";
    ctx.beginPath();
    ctx.moveTo(-13 * s, -38 * s); ctx.lineTo(0, -68 * s + fl); ctx.lineTo(13 * s, -38 * s);
    ctx.fill();
    ctx.fillStyle = "#dfb46b";
    ctx.beginPath();
    ctx.moveTo(-7 * s, -38 * s); ctx.lineTo(0, -56 * s - fl * 0.5); ctx.lineTo(7 * s, -38 * s);
    ctx.fill();
    ctx.fillStyle = "#eef9ff";
    ctx.fillRect(-2 * s, -48 * s, 4 * s, 10 * s);
  } else if (ftype === "mirror") {
    // Gothic arched silvered street mirror
    ctx.fillStyle = "#3a4f6d";
    ctx.beginPath();
    ctx.moveTo(-19 * s, 0); ctx.lineTo(-19 * s, -60 * s);
    ctx.quadraticCurveTo(0, -86 * s, 19 * s, -60 * s);
    ctx.lineTo(19 * s, 0);
    ctx.closePath();
    ctx.fill();
    const gr = ctx.createLinearGradient(-14 * s, -70 * s, 14 * s, 0);
    gr.addColorStop(0, "#6f96b8");
    gr.addColorStop(0.5, "#1b2e47");
    gr.addColorStop(1, "#89b7d6");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -4 * s); ctx.lineTo(-14 * s, -58 * s);
    ctx.quadraticCurveTo(0, -78 * s, 14 * s, -58 * s);
    ctx.lineTo(14 * s, -4 * s);
    ctx.closePath();
    ctx.fill();
    // Shimmer band
    const sy = -64 * s + ((t * 22) % 58) * s;
    ctx.fillStyle = "rgba(216, 238, 255, 0.35)";
    ctx.fillRect(-12 * s, sy, 24 * s, 4 * s);
  } else if (ftype === "bookshelf") {
    // Medieval stone bookcase filled with dusty leather tomes & candle
    ctx.fillStyle = "#223147";
    ctx.fillRect(-22 * s, -72 * s, 44 * s, 72 * s);
    ctx.strokeStyle = "#5c7699";
    ctx.strokeRect(-22 * s, -72 * s, 44 * s, 72 * s);
    const colors = ["#6e4747", "#486b5f", "#5e5778", "#7d6844", "#3d5c78"];
    for (let row = 0; row < 4; row++) {
      const ry = -66 * s + row * 16 * s;
      ctx.fillStyle = "#121a28";
      ctx.fillRect(-19 * s, ry, 38 * s, 13 * s);
      for (let b = 0; b < 7; b++) {
        ctx.fillStyle = colors[(row * 5 + b * 3) % colors.length];
        const bh = (9 + ((b + row) % 4)) * s;
        ctx.fillRect(-18 * s + b * 5.2 * s, ry + (13 * s - bh), 4.2 * s, bh);
      }
    }
    // Glowing cyan clue bookmark if unsearched!
    if (!solved) {
      ctx.fillStyle = "#6fd8ec";
      ctx.fillRect(4 * s, -50 * s, 4 * s, 10 * s);
    }
  } else if (ftype === "relic") {
    if (solved) { ctx.restore(); return; }
    const bob = Math.sin(t * 3.4) * 5 * s;
    ctx.fillStyle = "#334763";
    ctx.fillRect(-10 * s, -16 * s, 20 * s, 16 * s);
    // Hovering glowing magical card tablet!
    const col = feat.rewardTier >= 3 ? "#dfb46b" : "#6fd8ec";
    ctx.fillStyle = "#142236";
    ctx.fillRect(-10 * s, -48 * s + bob, 20 * s, 26 * s);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, 2 * s);
    ctx.strokeRect(-10 * s, -48 * s + bob, 20 * s, 26 * s);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -42 * s + bob); ctx.lineTo(5 * s, -35 * s + bob);
    ctx.lineTo(0, -28 * s + bob); ctx.lineTo(-5 * s, -35 * s + bob);
    ctx.closePath();
    ctx.fill();
  } else if (ftype === "index_gate") {
    // Soaring Illuminated Master Index Codex & Celestial Astrolabe!
    const bob = Math.sin(t * 2.2) * 4 * s;
    ctx.fillStyle = "#2b3e59";
    ctx.fillRect(-18 * s, -28 * s, 36 * s, 28 * s);
    ctx.strokeStyle = "#dfb46b";
    ctx.lineWidth = Math.max(1, 1.8 * s);
    ctx.beginPath(); ctx.arc(0, -58 * s + bob, 24 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#6fd8ec";
    ctx.beginPath(); ctx.ellipse(0, -58 * s + bob, 28 * s, 10 * s, t * 0.9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -58 * s + bob, 28 * s, 10 * s, -t * 0.7, 0, Math.PI * 2); ctx.stroke();
    // Open golden luminous book
    ctx.fillStyle = "#f4dfae";
    ctx.fillRect(-14 * s, -64 * s + bob, 13 * s, 14 * s);
    ctx.fillRect(1 * s, -64 * s + bob, 13 * s, 14 * s);
  }

  // Distance fog tint over sprite
  if (depth >= 2) {
    ctx.fillStyle = `rgba(9, 14, 24, ${depth === 2 ? 0.25 : 0.5})`;
    ctx.fillRect(-32 * s, -96 * s, 64 * s, 98 * s);
  }
  ctx.restore();
}

function renderViewport(now) {
  if (!session) return;
  const t = now * 0.001;
  const st = getState();
  const g = st.game;
  const room = getRoom(st);
  const feats = getRoomFeatures(st);
  const allRooms = getRooms(st);

  // Decay animations cleanly
  anim.bob *= 0.8;
  anim.turn *= 0.76;
  anim.shake *= 0.82;
  anim.flash *= 0.86;
  if (anim.bob < 0.02) anim.bob = 0;
  if (Math.abs(anim.turn) < 0.02) anim.turn = 0;
  if (anim.shake < 0.2) anim.shake = 0;

  const ctx = vctx;
  ctx.save();
  // Camera shake & step bob
  const sx = (anim.shake ? (Math.random() - 0.5) * anim.shake : 0) + anim.turn * 16;
  const sy = (anim.shake ? (Math.random() - 0.5) * anim.shake * 0.6 : 0) + Math.sin(anim.bob * Math.PI) * 5;
  ctx.translate(Math.round(sx), Math.round(sy));

  drawEscherSky(ctx, room, g.facing, t);
  drawCobbleFloor(ctx, room);

  const fx = DX[g.facing], fy = DY[g.facing];
  const rx = DX[(g.facing + 1) % 4], ry = DY[(g.facing + 1) % 4];
  const cellAtRel = (lat, dep) => {
    const cx = g.px + fx * dep + rx * lat;
    const cy = g.py + fy * dep + ry * lat;
    const tile = tileAt(room, cx, cy);
    const open = isTileOpen(room, cx, cy);
    const destIdx = exitTarget(room, tile);
    const sealed = destIdx >= 0 && allRooms[destIdx]?.sealed && g.cluesFound.length < 3;
    const feat = feats.find((f) => f.gx === cx && f.gy === cy) ?? null;
    return { cx, cy, tile, open, destIdx, sealed, feat };
  };

  // Back-to-front classic Eye of the Beholder traversal (d = 5 down to 0)
  for (let d = 5; d >= 0; d--) {
    const box = DEPTH_BOX[d];
    const w = box[2] - box[0];

    // Left & Right side faces of the corridor at depth d
    if (d <= 4) {
      const left = cellAtRel(-1, d);
      const right = cellAtRel(1, d);
      if (!left.open || left.tile >= 5) drawSideWall(ctx, -1, d, left.tile, room, t);
      if (!right.open || right.tile >= 5) drawSideWall(ctx, 1, d, right.tile, room, t);
    }

    // Outer & inner flank walls + features at depth d (d >= 1)
    if (d >= 1) {
      // Far outer perimeter stone walls (lat = -2, +2) so medieval streets fill the full horizon!
      if (d >= 2) {
        const farL = cellAtRel(-2, d);
        const farR = cellAtRel(2, d);
        if (!farL.open || farL.tile >= 5) {
          drawFrontWall(ctx, box[0] - w * 2, box[1], box[0] - w, box[3], d, farL.tile, room, farL.sealed);
        }
        if (!farR.open || farR.tile >= 5) {
          drawFrontWall(ctx, box[2] + w, box[1], box[2] + w * 2, box[3], d, farR.tile, room, farR.sealed);
        }
      }

      const left = cellAtRel(-1, d);
      const right = cellAtRel(1, d);
      const mid = cellAtRel(0, d);

      // Left flank front face
      if (!left.open || left.tile >= 5) {
        drawFrontWall(ctx, box[0] - w, box[1], box[0], box[3], d, left.tile, room, left.sealed);
      } else if (left.feat) {
        const scale = [1, 0.92, 0.58, 0.36, 0.22, 0.14][d];
        drawFeatureSprite(ctx, left.feat, box[0] - w * 0.45, box[3] - 2, scale, d, t);
      }

      // Right flank front face
      if (!right.open || right.tile >= 5) {
        drawFrontWall(ctx, box[2], box[1], box[2] + w, box[3], d, right.tile, room, right.sealed);
      } else if (right.feat) {
        const scale = [1, 0.92, 0.58, 0.36, 0.22, 0.14][d];
        drawFeatureSprite(ctx, right.feat, box[2] + w * 0.45, box[3] - 2, scale, d, t);
      }

      // Center front face OR center feature!
      if (!mid.open || mid.tile >= 5) {
        drawFrontWall(ctx, box[0], box[1], box[2], box[3], d, mid.tile, room, mid.sealed);
      } else if (mid.feat) {
        const scale = [1, 1.04, 0.64, 0.4, 0.25, 0.16][d];
        drawFeatureSprite(ctx, mid.feat, VW / 2, box[3] - 2, scale, d, t);
      }
    }
  }

  // Falling limestone dust particles during Escher Shifts
  for (let i = anim.dust.length - 1; i >= 0; i--) {
    const p = anim.dust[i];
    p.y += p.vy;
    p.life -= 0.025;
    if (p.life <= 0) { anim.dust.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(176, 198, 222, ${p.life * 0.7})`;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }

  // Cast Word Sigil Burst Animation!
  if (anim.cast) {
    anim.cast.t += 0.045;
    const p = anim.cast.t;
    if (p >= 1) {
      anim.cast = null;
    } else {
      const cy = VH - 20 - p * (VH * 0.54);
      const alpha = p < 0.7 ? 1 : (1 - p) / 0.3;
      const col = anim.cast.kind === "anti" ? "#cf6b6f" : anim.cast.kind === "paradox" ? "#f4dfae" : "#6fd8ec";
      ctx.save();
      ctx.globalAlpha = alpha;
      // Burst ring / fracture rays
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      if (anim.cast.kind === "anti" || anim.cast.kind === "paradox") {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + p * 0.6;
          ctx.beginPath();
          ctx.moveTo(VW / 2 + Math.cos(a) * (10 + p * 20), cy + Math.sin(a) * (10 + p * 20));
          ctx.lineTo(VW / 2 + Math.cos(a) * (24 + p * 54), cy + Math.sin(a) * (24 + p * 54));
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(VW / 2, cy, 14 + p * 48, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = "bold 14px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#080d16";
      ctx.fillText(anim.cast.word, VW / 2 + 1, cy + 5);
      ctx.fillStyle = col;
      ctx.fillText(anim.cast.word, VW / 2, cy + 4);
      ctx.restore();
    }
  }

  // Brief chromatic flash on semantic strike / paradox
  if (anim.flash > 0.03) {
    ctx.fillStyle = anim.flashColor;
    ctx.globalAlpha = anim.flash * 0.22;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
  }

  // Subtle retro vignette & CRT stone-frame edge darkening
  const vg = ctx.createRadialGradient(VW / 2, VH / 2, VW * 0.3, VW / 2, VH / 2, VW * 0.66);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(4, 8, 15, 0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VW, VH);

  ctx.restore();
  requestAnimationFrame(renderViewport);
}

// ── Local 7x7 Escher Street Sight-Sketch ─────────────────────────────────────
function renderMiniMap(st) {
  const canvas = $("mini");
  const ctx = canvas.getContext("2d");
  const room = getRoom(st);
  const feats = getRoomFeatures(st);
  const allRooms = getRooms(st);
  const g = st.game;
  const cell = 22;
  const off = 4;

  ctx.fillStyle = "#090e17";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      const t = tileAt(room, x, y);
      const open = isTileOpen(room, x, y);
      const px = off + x * cell;
      const py = off + y * cell;
      if (t >= 5) {
        const dest = exitTarget(room, t);
        const sealed = dest >= 0 && allRooms[dest]?.sealed && g.cluesFound.length < 3;
        ctx.fillStyle = sealed ? "#5c4a26" : "#254463";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        ctx.strokeStyle = sealed ? "#dfb46b" : "#6fd8ec";
        ctx.strokeRect(px + 2.5, py + 2.5, cell - 5, cell - 5);
      } else if (!open) {
        ctx.fillStyle = isEscherTile(t) ? "#1c2d45" : "#151e2e";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        if (isEscherTile(t)) {
          ctx.strokeStyle = "rgba(111, 216, 236, 0.45)";
          ctx.strokeRect(px + 3.5, py + 3.5, cell - 7, cell - 7);
        }
      } else {
        ctx.fillStyle = isEscherTile(t) ? "#223854" : "#25344a";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      }
    }
  }

  // Feature sigils
  const icons = {
    wayshrine: { c: "#6fd8ec", ch: "◇" },
    guardian: { c: "#cf6b6f", ch: "⚔" },
    scales: { c: "#dfb46b", ch: "⚖" },
    lectern: { c: "#9db0dd", ch: "▤" },
    gargoyle: { c: "#7cc29d", ch: "◈" },
    brazier: { c: "#e6a85c", ch: "✦" },
    mirror: { c: "#b5d4ee", ch: "◎" },
    bookshelf: { c: "#b89c6f", ch: "≡" },
    relic: { c: "#f4dfae", ch: "★" },
    index_gate: { c: "#f4dfae", ch: "☼" },
  };
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of feats) {
    if ((f.ftype === "relic" || f.ftype === "guardian") && f.state >= 2) continue;
    const ic = icons[f.ftype] ?? { c: "#fff", ch: "·" };
    ctx.fillStyle = f.state >= 2 ? "#596d87" : ic.c;
    ctx.fillText(ic.ch, off + f.gx * cell + cell / 2, off + f.gy * cell + cell / 2 + 1);
  }

  // Player directional arrow
  const cx = off + g.px * cell + cell / 2;
  const cy = off + g.py * cell + cell / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((g.facing * Math.PI) / 2);
  ctx.fillStyle = "#eef6ff";
  ctx.beginPath();
  ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ── UI Rendering (Header, Target Plaque, Chronicle, 7-Card Hand) ─────────────
function renderUI() {
  const st = getState();
  const g = st.game;
  const room = getRoom(st);
  const cards = getCards(st);
  const ahead = featureAhead(st);
  const wing = WING_LIST[room.wing] ?? WING_LIST[0];

  // Top bar
  $("roomName").textContent = roomName(room);
  $("wingDot").style.background = wing.color;
  $("wingDot").style.color = wing.color;
  $("phaseTag").textContent = `SHIFT ${ROMAN[room.phase]}`;
  $("vpRibbon").textContent = `${roomName(room)} · ${wing.label} Wing`;
  $("vpCompass").textContent = `${DIRS[g.facing]} (${g.px},${g.py})`;
  $("seedTag").textContent = `SEED ${seedName}`;

  // Lucidity
  const pct = Math.max(0, Math.min(100, (100 * g.lucidity) / g.lucidityMax));
  $("lucFill").style.width = `${pct}%`;
  $("lucFill").classList.toggle("low", g.lucidity <= 7);
  $("lucVal").textContent = `${g.lucidity}/${g.lucidityMax}`;

  // Shift tension pips
  const pips = $("shiftPips");
  pips.replaceChildren();
  for (let i = 0; i < shiftThreshold; i++) {
    const cls = i < g.shiftTension ? (g.shiftTension >= shiftThreshold - 1 ? "spip hot" : "spip lit") : "spip";
    pips.append(el("i", cls));
  }

  // Echo Chain pill
  const cp = $("chainPill");
  cp.textContent = g.chain >= 2 ? `Echo ×${g.chain} · Paradox Ready` : `Echo ${g.chain}`;
  cp.className = "chain-pill" + (g.chain >= 2 ? " paradox" : g.chain >= 1 ? " active" : "");

  // Top buttons
  $("btnClues").textContent = `Clues (${g.cluesFound.length})`;
  $("btnMap").textContent = g.indexFound ? "The Index Map" : "Astrolabe";
  $("btnMap").classList.toggle("glow", g.indexFound);

  // Astrolabe Index Pull gauge
  const astro = $("astroVal");
  if (g.indexFound) {
    astro.textContent = room.indexRoom ? "AT THE INDEX" : "MAP REVEALED";
    astro.className = "astro-val hot";
  } else if (g.cluesFound.length === 0) {
    astro.textContent = "Find Clues First";
    astro.className = "astro-val";
  } else {
    const pull = simBetween(room.anchor.x, g.indexThesis.x);
    if (pull >= 180) { astro.textContent = "BURNING NEAR"; astro.className = "astro-val hot"; }
    else if (pull >= 60) { astro.textContent = "STIRRING WARM"; astro.className = "astro-val warm"; }
    else if (pull >= -60) { astro.textContent = "FAINT ECHO"; astro.className = "astro-val"; }
    else { astro.textContent = "COLD SLATE"; astro.className = "astro-val"; }
  }

  // Echo & Clue Sidebar Strip
  const echoRow = $("echoRow");
  echoRow.replaceChildren(
    "Last word: ",
    el("strong", "", g.hasLastWord ? tokenOf(g.lastWord.x) : "—"),
  );
  const cStrip = $("clueStrip");
  cStrip.replaceChildren();
  if (g.cluesFound.length === 0) {
    cStrip.append(el("div", "clue-mini", "Examine dusty bookshelves & gargoyles to uncover clues pointing to The Index."));
  } else {
    g.cluesFound.slice(-2).reverse().forEach((c) => {
      cStrip.append(el("div", "clue-mini", `“${passage(c.x).t}”`));
    });
  }

  // Target Inspection Plaque
  const pName = $("pName");
  const pCue = $("pCue");
  const pQuote = $("pQuote");
  const pSub = $("pSub");
  const handTarget = $("handTarget");
  const tx = g.px + DX[g.facing], ty = g.py + DY[g.facing];
  const tileAhead = tileAt(room, tx, ty);
  const archDest = exitTarget(room, tileAhead);
  const allRooms = getRooms(st);

  if (ahead && !((ahead.ftype === "relic" || ahead.ftype === "guardian") && ahead.state >= 2)) {
    const aIdx = ahead.anchor.x;
    if (ahead.ftype === "wayshrine") {
      pName.textContent = "Escher Wayshrine";
      pCue.textContent = "Speak to Fold Streets by Meaning";
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = `Resonant word leaps to matching district · Opposite word triggers Inversion Leap!`;
      handTarget.textContent = "Speak a card (1–7) at the Wayshrine to travel";
    } else if (ahead.ftype === "guardian") {
      const gm = guardianMeta(ahead);
      pName.textContent = `${gm.title} · HP ${ahead.hp}/${ahead.hpMax}`;
      pCue.textContent = gm.cue;
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = `${gm.hint} (${sourceOf(aIdx).title})`;
      handTarget.textContent = `Speak a card (1–7) to confront ${gm.title}`;
    } else if (ahead.ftype === "scales") {
      const inv = ahead.stance === "antithesis";
      pName.textContent = ahead.state >= 2 ? "Balanced Scales (Solved)" : (inv ? "Inverted Twin Scales" : "Twin Scales of Meaning");
      pCue.textContent = ahead.state >= 2 ? "Solved" : (inv ? "Needs Antithesis" : "Needs Harmony");
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = ahead.state >= 2 ? "The brass beam rests level." : (inv ? "Speak an OPPOSITE word to tip the inverted pans." : "Speak a RESONANT word to balance the scale.");
      handTarget.textContent = "Speak a card (1–7) onto the Scales";
    } else if (ahead.ftype === "lectern") {
      pName.textContent = ahead.state >= 2 ? "Restored Lectern (Solved)" : "Missing Verse Lectern";
      pCue.textContent = ahead.state >= 2 ? "Solved" : "Bridge Both Verses";
      pQuote.textContent = `I: “${passage(aIdx).t}”  ·  II: “${passage(ahead.anchor2.x).t}”`;
      pSub.textContent = ahead.state >= 2 ? "Both pages shine in harmony." : "Speak one word that bridges BOTH fragments for an Illuminated Relic!";
      handTarget.textContent = "Speak a card (1–7) to synthesize both verses";
    } else if (ahead.ftype === "gargoyle") {
      pName.textContent = ahead.state >= 2 ? "Contented Gargoyle" : "Whispering Gargoyle";
      pCue.textContent = ahead.state >= 2 ? "Answered" : "Resonate · Shift · Barter";
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = "Harmony yields Clue+Card · Antithesis rotates the Escher city · Tangent barters!";
      handTarget.textContent = "Speak a card (1–7) to the Gargoyle";
    } else if (ahead.ftype === "brazier") {
      pName.textContent = "Blue-Flame Arcane Brazier";
      pCue.textContent = "Midpoint Forge + Heal";
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = "Fuses your card + flame into a new semantic-midpoint card & restores Lucidity!";
      handTarget.textContent = "Cast a card (1–7) into the Brazier to forge";
    } else if (ahead.ftype === "mirror") {
      pName.textContent = "Whispering Street Mirror";
      pCue.textContent = "Elevate or Invert";
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = "Resonant words elevate +1 Tier · Discordant words invert into Antithesis cards!";
      handTarget.textContent = "Speak a card (1–7) into the Mirror";
    } else if (ahead.ftype === "bookshelf") {
      pName.textContent = ahead.state >= 2 ? "Searched Stacks" : "Dusty Wizard's Bookshelf";
      pCue.textContent = ahead.state >= 2 ? "Browse by Word" : "Examine Clue · Speak to Pull Card";
      pQuote.textContent = `“${passage(aIdx).t}”`;
      pSub.textContent = "Examine [Space] for Index Clue · Speak resonant word to pull Found card · Opposite shakes stacks!";
      handTarget.textContent = "Examine [Space] or speak a card (1–7) to query the shelf";
    } else if (ahead.ftype === "relic") {
      pName.textContent = `Unclaimed Tier ${ROMAN[ahead.rewardTier - 1]} Relic`;
      pCue.textContent = "Step or Examine to Claim";
      pQuote.textContent = `[${tokenOf(aIdx)}] — “${passage(aIdx).t}”`;
      pSub.textContent = `Press W or Space to claim this powerful ${ahead.rewardTier >= 3 ? "Illuminated" : "Found"} card!`;
      handTarget.textContent = "Step forward or press Space to claim the Relic";
    } else if (ahead.ftype === "index_gate") {
      pName.textContent = "Altar of THE INDEX";
      pCue.textContent = "The Underlying Map Revealed";
      pQuote.textContent = `Index Thesis: “${passage(g.indexThesis.x).t}”`;
      pSub.textContent = `Source: ${sourceOf(g.indexThesis.x).title}. Open The Index Map anytime, or keep exploring!`;
      handTarget.textContent = "Commune with any card (1–7) or open The Index Map [M]";
    }
  } else if (archDest >= 0) {
    const dest = allRooms[archDest];
    const locked = dest?.sealed && g.cluesFound.length < 3;
    pName.textContent = locked ? "Sealed Gate of THE INDEX" : `Street Archway → ${dest.visited ? roomName(dest) : "Shifting District"}`;
    pCue.textContent = locked ? "Speak Index Word or Hold 3 Clues" : "Step Forward [W] to Cross";
    pQuote.textContent = locked ? "The iron portcullis hums with the secret Thesis of The Index." : `“${passage(room.anchor.x).t}”`;
    pSub.textContent = locked ? `Clues held: ${g.cluesFound.length}/3. Speak a resonant word to shatter the seal early!` : "Crossing Escher archways builds Shift Tension.";
    handTarget.textContent = locked ? "Speak a word matching your Index Clues to unseal!" : "Step forward [W], or speak a card (1–7) to the street";
  } else {
    pName.textContent = roomName(room);
    pCue.textContent = "Resonate to Attune · Oppose to Shift";
    pQuote.textContent = `“${passage(room.anchor.x).t}”`;
    pSub.textContent = `${sourceOf(room.anchor.x).title} · Speak an opposite word to deliberately fracture & shift the Escher walls!`;
    handTarget.textContent = "Move with WASD · Speak any card (1–7) to attune, whisper, or fracture";
  }

  // Chronicle Log
  const chron = $("chronicle");
  chron.replaceChildren();
  logFeed.slice(0, 3).forEach((entry, i) => {
    chron.append(el("p", `log-line ${entry.cls}${i > 0 ? " old" : ""}`, entry.text));
  });

  // Render 7-Card Hand
  const handEl = $("hand");
  handEl.replaceChildren();
  const tierNames = ["Cantrip", "Found · 1.6×", "Illuminated · 2.3×"];
  cards.forEach((c) => {
    const pIdx = c.passage.x;
    const grp = groupOf(pIdx);
    const btn = el("button", `card tier${c.tier}`);
    btn.type = "button";
    const head = el("div", "c-head");
    head.append(el("span", "c-key", String(c.slot + 1)));
    const pipsBox = el("span", "c-pips");
    for (let i = 0; i < c.tier; i++) pipsBox.append(el("i", i < c.charges ? "cpip on" : "cpip"));
    head.append(pipsBox);
    const foot = el("div", "c-foot");
    const dot = el("i", "c-dot");
    dot.style.background = grp.color;
    foot.append(dot, shortBook(pIdx));
    btn.append(
      head,
      el("div", "c-tier", tierNames[c.tier - 1]),
      el("div", "c-token", tokenOf(pIdx)),
      el("div", "c-quote", `“${passage(pIdx).t}”`),
      foot,
    );
    btn.addEventListener("click", () => {
      btn.classList.add("flash");
      dispatch("speak", { slot: c.slot });
    });
    const showPrev = () => {
      const prev = $("cardPreview");
      prev.replaceChildren(
        el("span", "", `[${tokenOf(pIdx)}] “${passage(pIdx).t}” — ${sourceOf(pIdx).title}`),
        el("span", "", `${grp.label} · Tier ${ROMAN[c.tier - 1]} (${c.charges}/${c.tier} uses)`),
      );
    };
    btn.addEventListener("mouseenter", showPrev);
    btn.addEventListener("focus", showPrev);
    handEl.append(btn);
  });

  renderMiniMap(st);
}

// ── Modals: The Index Semantic Map Reveal, Clue Grimoire, Guide, End ─────────
function openModal(title, buildFn, footBtns = []) {
  $("modalTitle").textContent = title;
  const body = $("modalBody");
  body.replaceChildren();
  buildFn(body);
  const foot = $("modalFoot");
  foot.replaceChildren();
  for (const b of footBtns) {
    const btn = el("button", `sbtn${b.glow ? " glow" : ""}`, b.label);
    btn.type = "button";
    btn.addEventListener("click", b.onClick);
    foot.append(btn);
  }
  $("modalBg").hidden = false;
}
function closeModal() { $("modalBg").hidden = true; }

function openMapModal(isReveal = false) {
  const st = getState();
  const g = st.game;
  const rooms = getRooms(st);
  const unlocked = g.indexFound;
  modalRoomSelected = g.roomIdx;

  openModal(
    unlocked
      ? (isReveal ? "THE INDEX UNCOVERED — THE TRUE MAP OF THE LIBRARY DISTRICT" : "THE INDEX — UNDERLYING SEMANTIC ARCHITECTURE")
      : "SEEKER'S ASTROLABE — THE MAP REMAINS VEILED",
    (body) => {
      if (isReveal) {
        const stats = el("div", "stat-row");
        stats.append(
          el("span", "stat-chip", `Steps: ${g.steps}`),
          el("span", "stat-chip", `Words Spoken: ${g.wordsSpoken}`),
          el("span", "stat-chip", `Escher Shifts: ${g.shiftCount}`),
          el("span", "stat-chip", `Guardians Cleared: ${g.guardiansCleared}`),
          el("span", "stat-chip", `Puzzles Solved: ${g.puzzlesSolved}`),
          el("span", "stat-chip", `Clues Found: ${g.cluesFound.length}`),
        );
        body.append(stats);
      } else if (!unlocked) {
        body.append(el("p", "", "The Escher streets refuse fixed cartography until you reach THE INDEX. Below lie only the rooms you have stepped through, drifting across the corpus. Follow your Clues and bend streets at Wayshrines!"));
      }

      const wrap = el("div", "map-canvas-wrap inset");
      const cvs = el("canvas");
      cvs.id = "indexMap";
      wrap.append(cvs);
      body.append(wrap);

      const info = el("div", "map-info inset");
      info.id = "mapInfo";
      body.append(info);

      const drawMap = () => {
        const rect = cvs.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        cvs.width = Math.max(300, Math.round(rect.width * dpr));
        cvs.height = Math.max(180, Math.round(rect.height * dpr));
        const c = cvs.getContext("2d");
        c.scale(dpr, dpr);
        const W = rect.width, H = rect.height, pad = 28;
        const pt = (pIdx) => [
          pad + (packed.xy[pIdx * 2] / 1000) * (W - pad * 2),
          pad + (packed.xy[pIdx * 2 + 1] / 1000) * (H - pad * 2),
        ];

        c.fillStyle = "#080d16";
        c.fillRect(0, 0, W, H);

        // Background corpus constellation (all 405 passages!)
        c.globalAlpha = unlocked ? 0.55 : 0.16;
        for (let i = 0; i < packed.passages.length; i++) {
          const [x, y] = pt(i);
          c.fillStyle = groupOf(i).color;
          c.fillRect(x - 1, y - 1, 2, 2);
        }
        c.globalAlpha = 1;

        if (unlocked) {
          // Draw solid N/S city ring streets & dashed shifting Escher E/W crossings
          for (const r of rooms) {
            const [x1, y1] = pt(r.anchor.x);
            for (const nxt of [r.nExit, r.eExit]) {
              if (nxt < 0) continue;
              const target = rooms[nxt];
              const [x2, y2] = pt(target.anchor.x);
              c.save();
              if (nxt === r.eExit) {
                c.strokeStyle = "rgba(111, 216, 236, 0.32)";
                c.setLineDash([4, 4]);
              } else {
                c.strokeStyle = "rgba(135, 161, 190, 0.35)";
              }
              c.lineWidth = 1.2;
              c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
              c.restore();
            }
          }
          // Clue pull vectors to The Index!
          const [ix, iy] = pt(g.indexThesis.x);
          c.strokeStyle = "rgba(223, 180, 107, 0.4)";
          c.lineWidth = 1;
          for (const cl of g.cluesFound) {
            const [cx, cy] = pt(cl.x);
            c.beginPath(); c.moveTo(cx, cy); c.lineTo(ix, iy); c.stroke();
            c.fillStyle = "#dfb46b";
            c.fillRect(cx - 2, cy - 2, 4, 4);
          }
        }

        // Player's actual room-to-room journey path
        if (g.roomTrail.length > 1) {
          c.strokeStyle = "#dfb46b";
          c.lineWidth = 2;
          c.beginPath();
          g.roomTrail.forEach((ri, idx) => {
            const [x, y] = pt(rooms[ri].anchor.x);
            if (idx === 0) c.moveTo(x, y); else c.lineTo(x, y);
          });
          c.stroke();
        }

        // Room nodes
        const nodes = [];
        for (const r of rooms) {
          if (!unlocked && !r.visited) continue;
          const [x, y] = pt(r.anchor.x);
          nodes.push({ r, x, y });
          const col = r.indexRoom ? "#f4dfae" : WING_LIST[r.wing].color;
          c.fillStyle = "#0a101b";
          c.strokeStyle = r.idx === modalRoomSelected ? "#ffffff" : col;
          c.lineWidth = r.indexRoom ? 2.5 : 1.6;
          c.beginPath();
          c.arc(x, y, r.indexRoom ? 9 : 6, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (r.idx === g.roomIdx) {
            c.strokeStyle = "#6fd8ec";
            c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.stroke();
          }
          c.fillStyle = r.indexRoom ? "#f4dfae" : "#d8e3ef";
          c.font = `${r.indexRoom ? "bold 11px" : "10px"} monospace`;
          c.textAlign = "center";
          c.fillText(r.indexRoom ? "THE INDEX" : `R${r.idx}`, x, y - 10);
        }

        cvs.onclick = (ev) => {
          const br = cvs.getBoundingClientRect();
          const mx = ev.clientX - br.left, my = ev.clientY - br.top;
          let best = null, bd = 26;
          for (const n of nodes) {
            const d = Math.hypot(n.x - mx, n.y - my);
            if (d < bd) { bd = d; best = n.r; }
          }
          if (best) {
            modalRoomSelected = best.idx;
            drawMap();
            updateInfo();
          }
        };
      };

      const updateInfo = () => {
        const r = rooms[modalRoomSelected] ?? rooms[g.roomIdx];
        const w = WING_LIST[r.wing];
        info.replaceChildren(
          el("div", "", `${roomName(r)} (${w.label} Wing · Shift ${ROMAN[r.phase]}) — “${passage(r.anchor.x).t}”`),
          el("div", "", `Source: ${sourceOf(r.anchor.x).title}${unlocked ? ` · N→R${r.nExit} E→R${r.eExit} S→R${r.sExit} W→R${r.wExit}` : ""}`),
        );
      };
      requestAnimationFrame(() => { drawMap(); updateInfo(); });
    },
    unlocked
      ? [
          { label: "Continue Exploring", onClick: closeModal },
          { label: "New Expedition", glow: true, onClick: () => { closeModal(); startNewSeed(); } },
        ]
      : [{ label: "Return to Streets", onClick: closeModal }],
  );
}

function openCluesModal() {
  const st = getState();
  const g = st.game;
  openModal(`Clue Grimoire (${g.cluesFound.length} Collected)`, (body) => {
    body.append(el("p", "", "Every clue below is drawn from the corpus near THE INDEX's hidden Thesis. Read what their imagery shares — then speak a matching card at any Wayshrine (or hold 3 clues to unseal The Index Gate!)."));
    if (g.cluesFound.length === 0) {
      body.append(el("p", "", "No clues recorded yet. Examine dusty bookshelves, solve scales & lecterns, or defeat/befriend Word-Guardians."));
      return;
    }
    const ul = el("ul", "clue-list");
    for (const c of g.cluesFound) {
      const li = el("li");
      li.append(el("span", "qt", `“${passage(c.x).t}”`), el("span", "bk", `[${tokenOf(c.x)}] · ${sourceOf(c.x).title}`));
      ul.append(li);
    }
    body.append(ul);
  }, [{ label: "Close", onClick: closeModal }]);
}

function openHelpModal() {
  openModal("Archivist's Field Guide", (body) => {
    const grid = el("div", "help-grid");
    const cards = [
      ["Goal: Find The Index", "Explore the shifting stone streets, gather corpus Clues, and reach THE INDEX — the hidden vault that lifts the Escher veil and reveals the true semantic map of the entire city."],
      ["Controls & 7-Card Hand", "Move with WASD (Q/E strafe, Space examines). Cast words with keys 1–7 or click. Your 7-card hand never runs out — spent Cantrips replenish immediately, while Found (Tier II) and Illuminated (Tier III) cards hold multiple charges & stronger force."],
      ["Wayshrines & Escher Shifts", "Streets shift every 7 tension steps (rotating alcoves & side exits!). Speak a word at a Wayshrine to fold directly to the room closest in meaning — or speak an OPPOSITE word for an Inversion Leap!"],
      ["Word-Guardians (4 Stances)", "Iron Censors shatter on ANTITHESIS; Lost Shades soothe on HARMONY; Escher Chimeras flip polarity every turn; Archivist Wyrms crack on matching Wing, Echo Chains, or Found cards."],
      ["Echo Chains & Paradox Surges", "Speaking semantically related words back-to-back builds Echo Chain bonus power. Deliberately shattering an Echo 2+ chain with a stark OPPOSITE triggers a PARADOX SURGE: huge shock damage, +2 Lucidity, card recharge, and an Escher Shift!"],
      ["Responsive Environment", "Everything answers words: Braziers forge semantic-midpoint cards & heal; Mirrors elevate resonant words or invert discordant ones into Antithesis weapons; Bookshelves pull cards matching your query; even bare walls attune or fracture!"],
    ];
    for (const [h, p] of cards) {
      const box = el("div", "help-card");
      box.append(el("h3", "", h), el("p", "", p));
      grid.append(box);
    }
    body.append(grid);
  }, [{ label: "Begin Expedition", glow: true, onClick: closeModal }]);
}

function openEndModal(outcome) {
  openModal(
    outcome.result === "win" ? "Expedition Complete" : "Lost in the Shifting Stacks",
    (body) => {
      body.append(el("p", "", outcome.result === "win"
        ? "You mastered the Library District and unveiled The Index."
        : "Your Lucidity dissolved amid the whispering granite. The streets fold back to the Threshold Alley."));
      const stats = el("div", "stat-row");
      stats.append(
        el("span", "stat-chip", `Steps: ${outcome.steps ?? 0}`),
        el("span", "stat-chip", `Words Spoken: ${outcome.words ?? 0}`),
        el("span", "stat-chip", `Clues: ${outcome.clues ?? 0}`),
      );
      body.append(stats);
    },
    [
      { label: "Retry Same Seed", onClick: () => { closeModal(); startSeed(seedName); } },
      { label: "New Seed", glow: true, onClick: () => { closeModal(); startNewSeed(); } },
    ],
  );
}

// ── Session Boot & Input Bindings ────────────────────────────────────────────
function startSeed(name) {
  seedName = name;
  session = game.openMatch(`${id}:${name}`);
  shownIndexVictory = false;
  logFeed = [buildChronicleEntry(getState())];
  renderUI();
}
function startNewSeed() {
  const s = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, "0").toUpperCase();
  location.hash = `seed-${s}`;
  startSeed(s);
}

function boot() {
  $("title").textContent = ui.title ?? "The Library District";
  $("btnClues").addEventListener("click", openCluesModal);
  $("btnMap").addEventListener("click", () => openMapModal(false));
  $("btnHelp").addEventListener("click", openHelpModal);
  $("btnNew").addEventListener("click", startNewSeed);
  $("btnExam").addEventListener("click", () => dispatch("examine"));
  $("vpFrame").addEventListener("click", () => dispatch("examine"));
  $("btnSound").addEventListener("click", () => {
    const on = audio.toggle();
    $("btnSound").textContent = `Audio: ${on ? "On" : "Off"}`;
  });
  $("modalClose").addEventListener("click", closeModal);
  $("modalBg").addEventListener("click", (e) => { if (e.target === $("modalBg")) closeModal(); });

  document.querySelectorAll(".dbtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [act, val] = btn.dataset.act.split(":");
      if (act === "turn") dispatch("turn", { delta: Number(val) });
      else dispatch("step", { dir: Number(val) });
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$("modalBg").hidden) {
      if (e.key === "Escape") closeModal();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "w" || e.key === "ArrowUp") { e.preventDefault(); dispatch("step", { dir: 0 }); }
    else if (k === "s" || e.key === "ArrowDown") { e.preventDefault(); dispatch("step", { dir: 1 }); }
    else if (k === "a" || e.key === "ArrowLeft") { e.preventDefault(); dispatch("turn", { delta: -1 }); }
    else if (k === "d" || e.key === "ArrowRight") { e.preventDefault(); dispatch("turn", { delta: 1 }); }
    else if (k === "q") { e.preventDefault(); dispatch("step", { dir: 2 }); }
    else if (k === "e") { e.preventDefault(); dispatch("step", { dir: 3 }); }
    else if (k === " " || k === "f" || k === "enter") { e.preventDefault(); dispatch("examine"); }
    else if (k === "m") { e.preventDefault(); openMapModal(false); }
    else if (k === "g") { e.preventDefault(); openCluesModal(); }
    else if (k === "h" || k === "?") { e.preventDefault(); openHelpModal(); }
    else if (k >= "1" && k <= "7") { e.preventDefault(); dispatch("speak", { slot: Number(k) - 1 }); }
  });

  const hashSeed = (/^#seed-([a-z0-9-]{1,24})$/i.exec(location.hash) || [])[1];
  startSeed(hashSeed ? hashSeed.toUpperCase() : "ARCH1");
  requestAnimationFrame(renderViewport);
}

boot();
