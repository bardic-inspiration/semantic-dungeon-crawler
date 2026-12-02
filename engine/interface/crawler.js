// The "crawler" interface template: renders any game built on the `sdc-crawler`
// base ruleset in 1990s first-person gothic pixel-art style, with Piranesi/Escher
// shifting library architecture, hand-crafted denizens and role-readable fixtures,
// a tactile 7-card arcane hand, and the Semantic Index Map reveal.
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
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const ROMAN = ["I", "II", "III"];

const passage = (idx) => packed.passages[idx] ?? { t: "", s: 0, k: "word" };
const sourceOf = (idx) => packed.sources[passage(idx).s] ?? { title: "Unknown", group: WING_KEYS[0] };
const tokenOf = (idx) => (passage(idx).k ?? "cipher").toUpperCase();
const groupOf = (idx) => GROUPS[sourceOf(idx).group] ?? WING_LIST[0];

function simBetween(aIdx, bIdx) {
  const { dim, vectors, norms } = surface;
  if (aIdx === bIdx) return 1000;
  let dot = 0;
  for (let d = 0, i = aIdx * dim, j = bIdx * dim; d < dim; d++) dot += vectors[i + d] * vectors[j + d];
  return Math.round((dot / (norms[aIdx] * norms[bIdx])) * 1000);
}

// ── Procedural 1990s WebAudio Synth ──────────────────────────────────────────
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

// ── 4x4 Bayer Dithering & Procedural 96x96 Architectural Textures ──────────────
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function makeStoneTex(kind) {
  const S = 96;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");

  const base = kind === "escher" ? [34, 52, 76] : kind === "index" ? [46, 54, 72] : [45, 55, 72];
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, S, S);

  // Course masonry: heavy rusticated plinth at bottom, dressed ashlar above
  const rowY = [0, 12, 28, 44, 60, 76, 96];
  for (let r = 0; r < rowY.length - 1; r++) {
    const by = rowY[r];
    const rh = rowY[r + 1] - by;
    const isPlinth = r === rowY.length - 2;
    const cw = isPlinth ? 48 : 32;
    const off = (r % 2) * (cw >> 1);
    for (let bx = -cw + off; bx < S; bx += cw) {
      const h = ((r * 23 + bx * 7 + kind.length * 19) & 15) - 7;
      const warm = (r + (bx >> 4)) % 3 === 0 ? 4 : -2;
      const rr = base[0] + h + (isPlinth ? -5 : warm);
      const gg = base[1] + h + (isPlinth ? -4 : 1);
      const bb = base[2] + h + (isPlinth ? -3 : 3);
      g.fillStyle = `rgb(${rr},${gg},${bb})`;
      g.fillRect(bx + 1, by + 1, cw - 2, rh - 2);
      // Beveled moonlit edge & recessed mortar
      g.fillStyle = `rgba(174, 200, 226, ${kind === "escher" ? 0.24 : 0.16})`;
      g.fillRect(bx + 1, by + 1, cw - 2, 1);
      g.fillRect(bx + 1, by + 1, 1, rh - 2);
      g.fillStyle = "rgba(6, 10, 18, 0.78)";
      g.fillRect(bx, by + rh - 1, cw, 1);
      g.fillRect(bx + cw - 1, by, 1, rh);
    }
  }

  // Pixelated limestone grain, weathering, & damp vertical rain streaks
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const h = ((x * 374761393 + y * 668265263) ^ (kind.length * 919)) & 255;
      if (h < 24) {
        g.fillStyle = "rgba(7, 11, 19, 0.28)";
        g.fillRect(x, y, 1, 1);
      } else if (h > 236) {
        g.fillStyle = "rgba(188, 210, 234, 0.17)";
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  for (let sx = 8; sx < S; sx += 22) {
    g.fillStyle = "rgba(7, 11, 18, 0.18)";
    g.fillRect(sx, 12, 2, 42 + (sx % 24));
  }

  if (kind === "escher") {
    // Interlocking stepped Escher coffers + luminous cyan architectural plumb-lines
    g.fillStyle = "rgba(12, 22, 38, 0.5)";
    g.beginPath();
    g.moveTo(48, 14); g.lineTo(82, 48); g.lineTo(48, 82); g.lineTo(14, 48); g.closePath();
    g.fill();
    g.fillStyle = "rgba(44, 68, 98, 0.72)";
    g.beginPath();
    g.moveTo(48, 24); g.lineTo(72, 48); g.lineTo(48, 72); g.lineTo(24, 48); g.closePath();
    g.fill();
    // Stepped internal stair illusion
    g.fillStyle = "rgba(14, 24, 40, 0.75)";
    for (let i = 0; i < 4; i++) g.fillRect(36 + i * 6, 36 + i * 6, 6, 24 - i * 6);
    g.strokeStyle = "rgba(105, 214, 234, 0.58)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(48, 12); g.lineTo(84, 48); g.lineTo(48, 84); g.lineTo(12, 48); g.closePath();
    g.moveTo(48, 24); g.lineTo(72, 48); g.lineTo(48, 72); g.lineTo(24, 48); g.closePath();
    g.moveTo(48, 0); g.lineTo(48, 12);
    g.moveTo(48, 84); g.lineTo(48, 96);
    g.moveTo(0, 48); g.lineTo(12, 48);
    g.moveTo(84, 48); g.lineTo(96, 48);
    g.stroke();
  } else if (kind === "index") {
    // Grand Rotunda marble pilasters framing gilded arched book alcoves
    g.fillStyle = "rgba(10, 15, 25, 0.65)";
    g.beginPath();
    g.moveTo(16, 76); g.lineTo(16, 28); g.quadraticCurveTo(48, 4, 80, 28); g.lineTo(80, 76);
    g.closePath();
    g.fill();
    const spines = ["#8b6a3b", "#64453d", "#44606b", "#7a613a", "#524c70"];
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 32 + shelf * 15;
      g.fillStyle = "#5c4a2e";
      g.fillRect(18, sy + 11, 60, 2);
      for (let b = 0; b < 11; b++) {
        g.fillStyle = spines[(shelf * 7 + b * 3) % spines.length];
        const bh = 8 + ((b + shelf) % 3);
        g.fillRect(20 + b * 5, sy + 11 - bh, 4, bh);
        g.fillStyle = "rgba(240, 206, 134, 0.45)";
        g.fillRect(20 + b * 5, sy + 12 - bh, 4, 1);
      }
    }
    g.strokeStyle = "rgba(226, 182, 104, 0.55)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(16, 76); g.lineTo(16, 28); g.quadraticCurveTo(48, 4, 80, 28); g.lineTo(80, 76);
    g.stroke();
    // Fluted pilaster edges
    g.fillStyle = "rgba(226, 182, 104, 0.25)";
    g.fillRect(4, 12, 5, 64);
    g.fillRect(87, 12, 5, 64);
  } else {
    // Gothic Library District street wall: recessed blind arch, stone mullion, & carved cornice
    g.fillStyle = "rgba(10, 15, 24, 0.42)";
    g.beginPath();
    g.moveTo(20, 76); g.lineTo(20, 34); g.quadraticCurveTo(48, 10, 76, 34); g.lineTo(76, 76);
    g.closePath();
    g.fill();
    // Subtle dark-wood carved library shelves / recessed stone relief inside niche
    g.fillStyle = "rgba(22, 31, 46, 0.55)";
    g.fillRect(26, 38, 44, 34);
    g.strokeStyle = "rgba(130, 154, 184, 0.2)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(48, 19); g.lineTo(48, 76);
    g.moveTo(20, 44); g.lineTo(76, 44);
    g.moveTo(20, 76); g.lineTo(20, 34); g.quadraticCurveTo(48, 10, 76, 34); g.lineTo(76, 76);
    g.stroke();
    // Side stone pilaster ribs
    g.fillStyle = "rgba(160, 186, 214, 0.1)";
    g.fillRect(2, 12, 4, 64);
    g.fillRect(90, 12, 4, 64);
    // Molded upper cornice band
    g.fillStyle = "rgba(168, 196, 224, 0.22)";
    g.fillRect(0, 11, S, 1);
    g.fillStyle = "rgba(6, 10, 18, 0.65)";
    g.fillRect(0, 12, S, 2);
  }
  return c;
}

const TEX = {
  wall: makeStoneTex("wall"),
  escher: makeStoneTex("escher"),
  index: makeStoneTex("index"),
};

// ── Wing Atmospheric Palettes ────────────────────────────────────────────────
const WING_SKY = [
  // 0: Arcana — deep twilight sapphire & pale astral cyan mist
  { sky: ["#050912", "#0a1324", "#111f37", "#1a2e4d", "#243e61"], mist: "rgba(96, 196, 222, 0.14)", win: "#7de2f4", accent: "#69d6ea" },
  // 1: Folklore — moonlit pine-slate fog & warm amber hearth glow
  { sky: ["#060b10", "#0b161e", "#12232c", "#1b323b", "#26424a"], mist: "rgba(116, 190, 152, 0.12)", win: "#e8bb6e", accent: "#74bd95" },
  // 2: Poetry — nocturnal indigo-plum dusk & rich tallow candlelight
  { sky: ["#080914", "#121327", "#1c1d38", "#272748", "#353359"], mist: "rgba(226, 182, 104, 0.12)", win: "#f0c87c", accent: "#e2b668" },
  // 3: Metaphysics — crisp silver-slate starlight & lunar geometry
  { sky: ["#060a13", "#0c1424", "#152138", "#21324e", "#2f4466"], mist: "rgba(164, 188, 228, 0.13)", win: "#c4daf5", accent: "#9db0dd" },
];

// ── State, Viewport Geometry & Ambient Life ──────────────────────────────────
const VW = 480;
const VH = 270;
const HORIZON = 122;

const DEPTH_BOX = [
  [0, 0, VW, VH],
  [70, 34, VW - 70, VH - 34],
  [128, 62, VW - 128, VH - 64],
  [168, 84, VW - 168, VH - 86],
  [196, 98, VW - 196, VH - 102],
  [214, 108, VW - 214, VH - 114],
  [226, 114, VW - 226, VH - 122],
];

let session = null;
let seedName = "";
let logFeed = [];
let shownIndexVictory = false;
let modalRoomSelected = -1;

// Pre-allocated living ambient particles (drifting pages, lantern motes, mist wisps)
const PAGES = Array.from({ length: 7 }, (_, i) => ({
  x: (i * 73 + 29) % VW,
  y: 18 + (i * 19) % 88,
  vx: 0.14 + (i % 3) * 0.06,
  ph: i * 1.3,
  sz: 2 + (i % 2),
}));
const MOTES = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 41 + 17) % VW,
  y: 34 + (i * 37) % (VH - 48),
  vy: 0.08 + (i % 4) * 0.04,
  ph: i * 0.9,
  warm: i % 3 !== 0,
}));

const anim = {
  bob: 0,
  turn: 0,
  shake: 0,
  flash: 0,
  flashColor: "#69d6ea",
  shiftSlide: 0,
  cast: null,
  dust: [],
};

// ── Pure Core State Query Helpers ────────────────────────────────────────────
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
  const room = getRoom(st, g.roomIdx);
  const feats = getRoomFeatures(st).filter(
    (f) => !(f.ftype === "relic" && f.state >= 2) && !(f.ftype === "guardian" && f.state >= 2),
  );
  const tx1 = g.px + DX[g.facing];
  const ty1 = g.py + DY[g.facing];
  const f1 = feats.find((f) => f.gx === tx1 && f.gy === ty1);
  if (f1) return f1;
  const t1 = tileAt(room, tx1, ty1);
  const open1 = t1 === 1 || (t1 === 2 && room.phase !== 2) || (t1 === 3 && room.phase !== 0) || (t1 === 4 && room.phase !== 1);
  if (!open1) return null;
  const tx2 = g.px + DX[g.facing] * 2;
  const ty2 = g.py + DY[g.facing] * 2;
  return feats.find((f) => f.gx === tx2 && f.gy === ty2) ?? null;
}
function isGateSealed(g, destRoom) {
  return Boolean(destRoom?.sealed && (g.cluesFound.length < 3 || g.guardiansCleared + g.puzzlesSolved < 2));
}

// ── Denizen Titles ───────────────────────────────────────────────────────────
function guardianTitle(feat) {
  if (feat.stance === "antithesis") return "Iron Censor";
  if (feat.stance === "harmony") return "Weeping Shade";
  if (feat.stance === "polarity") return "Paradox Anomaly";
  return "Stone Reliquary";
}

// ── Terse Atmospheric Chronicle Builder ──────────────────────────────────────
function buildChronicleEntry(st) {
  const g = st.game;
  const act = g.lastAction;
  const res = g.lastResult;
  const cardW = tokenOf(g.lastCard.x);
  const sim = g.lastSim;
  const simTag = `${sim >= 0 ? "+" : ""}${Math.round(sim / 10)}%`;
  const extraW = tokenOf(g.lastExtra.x);
  const extraQ = passage(g.lastExtra.x).t;
  const destName = roomName(getRoom(st, g.roomIdx));
  const pfx = g.paradoxTriggered ? "Paradox Surge — " : "";

  if (act === "start") {
    return { cls: "", text: "Moonlit cobbles hum beneath the shifting arches." };
  }
  if (act === "step") {
    if (res === "wall") return { cls: "", text: "Cold granite bars the way." };
    if (res === "blocked") return { cls: "anti", text: "A figure holds the street ahead." };
    if (res === "cross") return { cls: "res", text: `Crossed into ${destName}.` };
    return null;
  }
  if (act === "turn") return null;
  if (act === "relic" && res === "pickup") {
    return { cls: "ok", text: `Claimed [${tokenOf(g.lastTarget.x)}] from the altar.` };
  }
  if (act === "examine") {
    if (res === "clue") return { cls: "ok", text: `Clue transcribed from ${sourceOf(g.lastTarget.x).title}.` };
    if (res === "inspect") return { cls: "", text: `“${passage(g.lastTarget.x).t}”` };
    return { cls: "", text: `Carved in the stones: “${passage(g.lastTarget.x).t}”` };
  }
  if (act === "index") {
    if (res === "sealed") return { cls: "shift", text: "The iron gate demands 3 clues & 2 mastered trials (or an attuned word at the arch)." };
    if (res === "unsealed") return { cls: "ok", text: `${cardW} (${simTag}) broke the seal on ${INDEX_NAME}.` };
    if (res === "found") return { cls: "shift", text: `${INDEX_NAME} stands unveiled before you.` };
    if (res === "commune") return { cls: "res", text: `The Codex answered ${cardW} (${simTag}).` };
  }
  if (act === "wayshrine") {
    if (res === "inversion") return { cls: "shift", text: `${pfx}Inversion leap — the waygate tore open into ${destName} (-1 Lucidity).` };
    if (res === "index_warp") return { cls: "shift", text: `${pfx}The waygate locked straight onto ${INDEX_NAME}.` };
    return { cls: "res", text: `${pfx}The waygate folded the alley into ${destName}.` };
  }
  if (act === "guardian") {
    if (res === "befriend") return { cls: "ok", text: `${pfx}${cardW} quieted the shade — claimed [${extraW}] (+2 Lucidity).` };
    if (res === "vanquish") return { cls: "ok", text: `${pfx}${cardW} unmade the sentinel — claimed [${extraW}].` };
    if (res === "shatter") return { cls: "res", text: `${pfx}${cardW} (${simTag}) shattered its dogma (-${g.lastPower}).` };
    if (res === "soothe") return { cls: "res", text: `${pfx}${cardW} (${simTag}) soothed its grief (-${g.lastPower}).` };
    if (res === "crack") return { cls: "res", text: `${pfx}${cardW} (${simTag}) cracked its masonry (-${g.lastPower}).` };
    if (res === "paradox_strike") return { cls: "shift", text: `Paradox Surge — ${cardW} blasted it (-${g.lastPower}) & stunned its reply.` };
    if (res === "fed") return { cls: "anti", text: `${cardW} (${simTag}) fed its dogma — it struck back.` };
    if (res === "enraged") return { cls: "anti", text: `${cardW} (${simTag}) tore at the shade — it lashed back.` };
    if (res === "absorbed") return { cls: "anti", text: `Its stone shell dulled ${cardW} (-${g.lastPower}).` };
    return { cls: "", text: `${pfx}${cardW} (${simTag}) grazed it (-${g.lastPower}).` };
  }
  if (act === "scales") {
    if (res === "solved") return { cls: "ok", text: `${pfx}The scales fell level — claimed [${extraW}], clue & +2 Lucidity.` };
    return { cls: "anti", text: `${cardW} (${simTag}) tipped the brass beam awry (-1 Lucidity).` };
  }
  if (act === "lectern") {
    if (res === "synthesized") return { cls: "ok", text: `${pfx}${cardW} bridged both verses — forged [${extraW}] (+3 Lucidity).` };
    if (res === "half_bridge") return { cls: "res", text: `${cardW} lit one folio — received [${extraW}].` };
    return { cls: "anti", text: `${cardW} (${simTag}) faded between the open pages (-1 Lucidity).` };
  }
  if (act === "gargoyle") {
    if (res === "blessed") return { cls: "ok", text: `${pfx}The gargoyle bowed — dropped [${extraW}] & whispered a clue.` };
    if (res === "laugh_shift") return { cls: "shift", text: `The gargoyle laughed at ${cardW} and turned the streets.` };
    return { cls: "res", text: `The gargoyle bartered ${cardW} for [${extraW}].` };
  }
  if (act === "brazier") {
    return { cls: "ok", text: `${pfx}The crucible forged [${extraW}] — first light steadies Lucidity & tension.` };
  }
  if (act === "mirror") {
    if (res === "elevate") return { cls: "ok", text: `${pfx}Quicksilver elevated ${cardW} into [${extraW}].` };
    return { cls: "shift", text: `${pfx}Quicksilver inverted ${cardW} into [${extraW}].` };
  }
  if (act === "bookshelf") {
    if (res === "shake_stacks") return { cls: "shift", text: `${cardW} shook the stacks — [${extraW}] tumbled down (-2 Lucidity).` };
    if (res === "pull_found") return { cls: "ok", text: `${cardW} drew [${extraW}] and a clue from the stacks.` };
    return { cls: "", text: `Pulled [${extraW}] from the dust.` };
  }
  if (act === "street") {
    if (res === "attune") return { cls: "ok", text: `${pfx}${cardW} attuned the cobbles (+1 Lucidity on first attunement).` };
    if (res === "fracture") return { cls: "shift", text: `${pfx}${cardW} fractured the masonry — streets shifted (-2 Lucidity).` };
    return { cls: "anti", text: `Unaligned whisper drained Lucidity: “${extraQ}”` };
  }
  return null;
}

// ── Dispatch Intent to Core + Kinetic / Audio Feedback ───────────────────────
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
      anim.flashColor = "#69d6ea";
      audio.warp();
    } else if (g.lastResult === "shatter" || g.lastResult === "fracture" || g.lastResult === "invert" || g.lastResult === "enraged" || g.lastResult === "fed") {
      kind = "anti";
      anim.shake = 7;
      anim.flash = 0.48;
      anim.flashColor = "#cf666a";
      audio.anti();
    } else {
      anim.flash = 0.4;
      anim.flashColor = "#69d6ea";
      audio.res();
    }
    anim.cast = { word, kind, t: 0 };
  }

  if (g.lastShifted) {
    anim.shake = Math.max(anim.shake, 11);
    anim.shiftSlide = 1;
    audio.shift();
    for (let i = 0; i < 34; i++) {
      anim.dust.push({
        x: Math.random() * VW,
        y: Math.random() * 72,
        vx: (Math.random() - 0.5) * 0.4,
        vy: 0.9 + Math.random() * 1.9,
        life: 1,
      });
    }
  }

  const entry = buildChronicleEntry(next);
  if (entry) {
    logFeed.unshift(entry);
    if (g.lastShifted && g.lastAction !== "street" && g.lastResult !== "laugh_shift") {
      logFeed.unshift({ cls: "shift", text: "Masonry groaned — staircases and arches rearranged." });
    }
    logFeed = logFeed.slice(0, 5);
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

// ── First-Person 480x270 Piranesi / Escher Gothic Pixel Renderer ─────────────
const vCanvas = $("view");
const vctx = vCanvas.getContext("2d");
vctx.imageSmoothingEnabled = false;

function drawPiranesiBackdrop(ctx, room, facing, t) {
  const pal = WING_SKY[room.wing % WING_SKY.length];
  const bands = room.indexRoom
    ? ["#080e1c", "#0f1a31", "#182848", "#233960", "#324c72"]
    : pal.sky;

  // 1. Ordered 4x4 Bayer-dithered nocturnal sky
  const bh = Math.ceil(HORIZON / bands.length);
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, i * bh, VW, bh + 1);
    if (i < bands.length - 1) {
      ctx.fillStyle = bands[i + 1];
      const y0 = (i + 1) * bh - 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < VW; x += 2) {
          if (BAYER[y][x & 3] < (y + 1) * 4) ctx.fillRect(x, y0 + y, 2, 1);
        }
      }
    }
  }

  // Soft Wing-tinted horizon mist haze
  const hzGlow = ctx.createLinearGradient(0, HORIZON - 56, 0, HORIZON + 8);
  hzGlow.addColorStop(0, "rgba(0,0,0,0)");
  hzGlow.addColorStop(1, room.indexRoom ? "rgba(226, 182, 104, 0.24)" : pal.mist);
  ctx.fillStyle = hzGlow;
  ctx.fillRect(0, HORIZON - 56, VW, 64);

  const seed = room.idx * 97 + facing * 43 + room.phase * 29;

  // Special celestial dome for The Index Rotunda
  if (room.indexRoom) {
    // Coffered dome vault ribs
    ctx.strokeStyle = "rgba(226, 182, 104, 0.22)";
    ctx.lineWidth = 1;
    for (let k = -5; k <= 5; k++) {
      ctx.beginPath();
      ctx.moveTo(VW / 2 + k * 8, 12);
      ctx.quadraticCurveTo(VW / 2 + k * 42, 62, VW / 2 + k * 66, HORIZON);
      ctx.stroke();
    }
    // Descending golden oculus light shafts
    const shaft = ctx.createLinearGradient(VW / 2, 0, VW / 2, HORIZON + 20);
    shaft.addColorStop(0, "rgba(244, 218, 152, 0.28)");
    shaft.addColorStop(1, "rgba(244, 218, 152, 0)");
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(VW / 2 - 44, 0); ctx.lineTo(VW / 2 + 44, 0);
    ctx.lineTo(VW / 2 + 128, HORIZON + 18); ctx.lineTo(VW / 2 - 128, HORIZON + 18);
    ctx.closePath();
    ctx.fill();

    // Turning brass armillary astrolabe rings
    for (let r = 34; r <= 146; r += 26) {
      ctx.strokeStyle = r % 52 === 8 ? "rgba(105, 214, 234, 0.32)" : "rgba(226, 182, 104, 0.4)";
      ctx.beginPath();
      ctx.ellipse(VW / 2, 52, r * 1.45, r * 0.38, Math.sin(t * 0.28 + r * 0.03) * 0.18, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Starfield constellations
    for (let i = 0; i < 48; i++) {
      const sx = ((seed * 13 + i * 71) % (VW - 20)) + 10;
      const sy = ((seed * 7 + i * 29) % 96) + 6;
      const tw = 0.55 + 0.45 * Math.sin(t * 2.4 + i);
      ctx.fillStyle = i % 3 === 0 ? `rgba(244, 214, 146, ${tw})` : `rgba(155, 235, 255, ${tw})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
    return;
  }

  // Faint nocturnal stars
  for (let i = 0; i < 34; i++) {
    const sx = ((seed * 17 + i * 67) % (VW - 16)) + 8;
    const sy = ((seed * 11 + i * 23) % 68) + 4;
    const tw = 0.25 + 0.35 * Math.sin(t * 1.9 + i * 1.7);
    ctx.fillStyle = `rgba(210, 228, 248, ${tw})`;
    ctx.fillRect(sx, sy, 1, 1);
  }

  // Luminous crescent moon drawn as a true transparent crescent path over its halo
  const mx = ((seed * 23 + facing * 64) % 260) + 110;
  const my = 17 + (room.phase * 2);
  const mHalo = ctx.createRadialGradient(mx, my, 3, mx, my, 42);
  mHalo.addColorStop(0, "rgba(202, 226, 248, 0.3)");
  mHalo.addColorStop(0.5, "rgba(130, 174, 214, 0.08)");
  mHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = mHalo;
  ctx.fillRect(mx - 42, my - 42, 84, 84);
  ctx.fillStyle = "#dceafa";
  ctx.beginPath();
  ctx.arc(mx, my, 9.5, Math.PI * 0.28, Math.PI * 1.72, false);
  ctx.quadraticCurveTo(mx - 4, my, mx + Math.cos(Math.PI * 0.28) * 9.5, my + Math.sin(Math.PI * 0.28) * 9.5);
  ctx.closePath();
  ctx.fill();

  // Slow-drifting moonlit cloud strata
  ctx.fillStyle = "rgba(44, 64, 92, 0.24)";
  for (let c = 0; c < 4; c++) {
    const cx = ((t * (2.0 + c * 0.6) + c * 135 + seed * 9) % (VW + 150)) - 75;
    const cy = 14 + c * 11;
    ctx.fillRect(Math.round(cx), cy, 74 + c * 18, 3);
    ctx.fillRect(Math.round(cx) + 14, cy - 2, 44 + c * 10, 2);
  }

  const slideOff = anim.shiftSlide * 26;
  const phase = room.phase;
  const sway = Math.sin(t * 1.15 + room.idx) * 2.4;

  // 2. FAR HORIZON: Distant Piranesi Library Cathedrals, Domes & Sideways Escher Spires
  const farShift = ((facing * 52 + phase * 22 + slideOff) % VW + VW) % VW;
  for (let i = 0; i < 9; i++) {
    const tx = Math.round(((i * 60 + seed * 13 + farShift * 0.5) % (VW + 70)) - 35);
    const tw = 24 + ((i * 11) % 24);
    const th = 50 + ((i * 17 + phase * 11) % 44);
    const topY = HORIZON - th;

    ctx.fillStyle = i % 2 === 0 ? "#0e1726" : "#121d30";
    ctx.fillRect(tx, topY, tw, th);

    if (i % 3 === 0) {
      // Ribbed cathedral library dome + lantern cupola
      ctx.beginPath();
      ctx.arc(tx + tw / 2, topY, tw * 0.52, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(tx + tw / 2 - 2, topY - tw * 0.52 - 8, 4, 9);
    } else if (i % 3 === 1) {
      // Needle gothic bell-spire + twin corner pinnacles
      ctx.beginPath();
      ctx.moveTo(tx - 2, topY);
      ctx.lineTo(tx + tw / 2, topY - 22 - (i % 3) * 5);
      ctx.lineTo(tx + tw + 2, topY);
      ctx.fill();
      ctx.fillRect(tx - 1, topY - 7, 3, 7);
      ctx.fillRect(tx + tw - 2, topY - 7, 3, 7);
    } else {
      // Stepped scriptorium gable + impossible sideways Escher spire jutting horizontally!
      ctx.fillRect(tx + 3, topY - 5, tw - 6, 5);
      ctx.fillRect(tx + 7, topY - 10, tw - 14, 5);
      const dir = i % 2 === 0 ? 1 : -1;
      const jx = dir > 0 ? tx + tw : tx - 22;
      const jy = topY + 14;
      ctx.fillStyle = "#17253a";
      ctx.fillRect(jx, jy, 22, 9);
      ctx.beginPath();
      ctx.moveTo(dir > 0 ? jx + 22 : jx, jy - 1);
      ctx.lineTo(dir > 0 ? jx + 34 : jx - 12, jy + 4.5);
      ctx.lineTo(dir > 0 ? jx + 22 : jx, jy + 10);
      ctx.fill();
      // Tiny lit sideways lancet window on horizontal tower
      ctx.fillStyle = pal.win;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(jx + 8, jy + 3, 6, 2);
      ctx.globalAlpha = 1;
    }

    // Moonlit rim catchlight on left tower flank
    ctx.fillStyle = "rgba(142, 178, 214, 0.16)";
    ctx.fillRect(tx, topY, 1, th);

    // Warm flickering clerestory lancets & rose oculi
    const fl = 0.62 + 0.3 * Math.sin(t * 2.1 + i * 2.3);
    ctx.fillStyle = i % 3 === 0 ? pal.accent : pal.win;
    ctx.globalAlpha = fl * 0.72;
    if (tw >= 32) {
      ctx.fillRect(tx + Math.floor(tw * 0.28), topY + 14, 2, 9);
      ctx.fillRect(tx + Math.floor(tw * 0.66), topY + 14, 2, 9);
      ctx.fillRect(tx + Math.floor(tw * 0.47), topY + 5, 3, 3);
    } else {
      ctx.fillRect(tx + Math.floor(tw / 2) - 1, topY + 11, 2, 8);
      if (th > 66) ctx.fillRect(tx + Math.floor(tw / 2) - 1, topY + 26, 2, 8);
    }
    ctx.globalAlpha = 1;
  }

  // 3. MIDGROUND: Monumental Solid-Masonry Piranesi Vaulted Viaducts (real upward arches!)
  const vY = 34 + phase * 7 + Math.round(slideOff * 0.3);
  const archSpan = 96;
  const archOff = ((facing * 28 + phase * 34) % archSpan);
  const archR = 34;

  // Solid viaduct upper deck & carved balustrade parapet
  ctx.fillStyle = "#182438";
  ctx.fillRect(0, vY, VW, 10);
  ctx.fillStyle = "#4d678c";
  ctx.fillRect(0, vY, VW, 1);
  ctx.fillStyle = "#2b3e5a";
  ctx.fillRect(0, vY + 8, VW, 2);
  // Parapet crenellations / tiny stone balusters along bridge top
  ctx.fillStyle = "#22324a";
  for (let bx = (archOff % 16); bx < VW; bx += 16) {
    ctx.fillRect(bx, vY - 4, 8, 4);
    ctx.fillStyle = "#4c678b";
    ctx.fillRect(bx, vY - 4, 8, 1);
    ctx.fillStyle = "#22324a";
  }

  // Solid masonry piers & spandrel arches spanning down to horizon mist
  for (let ax = -archSpan + archOff; ax < VW + archSpan; ax += archSpan) {
    const px = Math.round(ax);
    const midX = px + archSpan / 2;
    const springY = vY + 10 + archR;

    // Solid left & right pier shafts descending into haze
    ctx.fillStyle = "#141f31";
    ctx.fillRect(px - 14, vY + 10, 28, HORIZON - (vY + 10));
    // Moonlit bevel on left edge of stone pier
    ctx.fillStyle = "#314665";
    ctx.fillRect(px - 14, vY + 10, 2, HORIZON - (vY + 10));
    ctx.fillStyle = "#0a101b";
    ctx.fillRect(px + 12, vY + 10, 2, HORIZON - (vY + 10));

    // Solid stone spandrel corners above the upward-curving Roman/Gothic arch!
    ctx.fillStyle = "#141f31";
    ctx.beginPath();
    ctx.moveTo(px + 14, vY + 10);
    ctx.lineTo(px + archSpan - 14, vY + 10);
    ctx.lineTo(px + archSpan - 14, springY);
    ctx.arc(midX, springY, archR, 0, Math.PI, true);
    ctx.lineTo(px + 14, vY + 10);
    ctx.closePath();
    ctx.fill();

    // Recessed darker stone inner vault ring (Piranesi depth shadow!)
    ctx.strokeStyle = "#0b1220";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(midX, springY, archR + 1, Math.PI, 0, false);
    ctx.stroke();
    // Carved voussoir arch rim highlight + keystone
    ctx.strokeStyle = "#4b668a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(midX, springY, archR, Math.PI + 0.08, -0.08, false);
    ctx.stroke();
    ctx.fillStyle = "#5c7a9f";
    ctx.fillRect(midX - 3, vY + 10, 6, 5);

    // Swaying Piranesi wrought-iron chain & warm amber hanging lantern beneath arch peak!
    const lx = Math.round(midX + sway);
    const ly = vY + 34;
    ctx.strokeStyle = "rgba(92, 118, 150, 0.58)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, vY + 14);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    const lf = 0.74 + 0.26 * Math.sin(t * 5.1 + ax);
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 15);
    lg.addColorStop(0, `rgba(242, 196, 112, ${0.52 * lf})`);
    lg.addColorStop(0.5, `rgba(210, 150, 68, ${0.14 * lf})`);
    lg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 15, ly - 15, 30, 30);
    ctx.fillStyle = "#161f2e";
    ctx.fillRect(lx - 2, ly - 2, 4, 5);
    ctx.fillStyle = "#ffe096";
    ctx.fillRect(lx - 1, ly - 1, 2, 3);
  }

  // 4. ESCHER IMPOSSIBLE ARCHITECTURE (reconfigures dramatically across phases 0, 1, 2!)
  if (phase === 0) {
    // Phase I: Inverted stone staircase clinging upside-down beneath viaduct + ascending diagonal stair
    const sx0 = 138 + ((facing * 38) % 120);
    for (let s = 0; s < 9; s++) {
      const sx = sx0 + s * 10;
      const sh = 6 + s * 3.5;
      ctx.fillStyle = "#1d2b42";
      ctx.fillRect(sx, vY + 10, 10, sh);
      ctx.fillStyle = "#526f94";
      ctx.fillRect(sx, vY + 10 + sh - 1, 10, 1);
      ctx.fillStyle = "#2f4462";
      ctx.fillRect(sx, vY + 10, 1, sh);
      if (s % 2 === 0) {
        ctx.fillStyle = "#415b7d";
        ctx.fillRect(sx + 4, vY + 10 + sh, 2, 5);
      }
    }
    // Sweeping diagonal ascending stair rising across the left Piranesi vault
    for (let s = 0; s < 10; s++) {
      const sx = 24 + s * 11;
      const sy = HORIZON - 10 - s * 6;
      ctx.fillStyle = "#1b283d";
      ctx.fillRect(sx, sy, 12, 8);
      ctx.fillStyle = "#486387";
      ctx.fillRect(sx, sy, 12, 1);
    }
  } else if (phase === 1) {
    // Phase II: Crisscrossing Escher X-stairways + candlelit aerial scholar's bridge
    for (let s = 0; s < 11; s++) {
      const sx = 72 + s * 13;
      const sy = vY + 16 + s * 5.5;
      ctx.fillStyle = "#1c2a40";
      ctx.fillRect(sx, sy, 14, 7);
      ctx.fillStyle = "#516c91";
      ctx.fillRect(sx, sy, 14, 1);
      const rx = 390 - s * 13;
      ctx.fillStyle = "#182438";
      ctx.fillRect(rx, sy + 3, 14, 7);
      ctx.fillStyle = "#455e80";
      ctx.fillRect(rx, sy + 3, 14, 1);
    }
    // Suspended timber-and-stone enclosed library bridge high on the right
    ctx.fillStyle = "#1d2c42";
    ctx.fillRect(286, vY + 26, 134, 15);
    ctx.fillStyle = "#567297";
    ctx.fillRect(286, vY + 26, 134, 1);
    for (let w = 0; w < 5; w++) {
      ctx.fillStyle = pal.win;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(298 + w * 24, vY + 30, 6, 8);
    }
    ctx.globalAlpha = 1;
  } else {
    // Phase III: Colossal slowly turning celestial astrolabe wheel + upside-down hanging bell-tower!
    const wx = 240 + ((facing - 1.5) * 44);
    const wy = 78;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(t * 0.08);
    ctx.strokeStyle = "rgba(105, 214, 234, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(226, 182, 104, 0.34)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
      ctx.stroke();
    }
    ctx.restore();
    // Upside-down hanging gothic spire descending from the viaduct!
    const ix = 112 + ((facing * 56) % 220);
    ctx.fillStyle = "#1a283e";
    ctx.fillRect(ix, vY + 10, 26, 28);
    ctx.beginPath();
    ctx.moveTo(ix - 2, vY + 38);
    ctx.lineTo(ix + 13, vY + 62);
    ctx.lineTo(ix + 28, vY + 38);
    ctx.fill();
    ctx.fillStyle = pal.win;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(ix + 12, vY + 18, 2, 10);
    ctx.globalAlpha = 1;
  }

  // 5. Drifting illuminated parchment pages tumbling lazily across the high vaults!
  for (const pg of PAGES) {
    const px = ((pg.x + t * pg.vx * 22) % (VW + 24)) - 12;
    const py = pg.y + Math.sin(t * 1.6 + pg.ph) * 6;
    const rot = Math.sin(t * 2.3 + pg.ph) * 0.8;
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(232, 220, 192, 0.48)";
    ctx.fillRect(-pg.sz, -pg.sz * 0.6, pg.sz * 2, pg.sz * 1.2);
    ctx.restore();
  }
}

function drawCobbleFloor(ctx, room, t) {
  const grad = ctx.createLinearGradient(0, HORIZON, 0, VH);
  grad.addColorStop(0, "#0b111c");
  grad.addColorStop(0.28, "#152031");
  grad.addColorStop(0.68, "#202f45");
  grad.addColorStop(1, "#2a3c55");
  ctx.fillStyle = grad;
  ctx.fillRect(0, HORIZON, VW, VH - HORIZON);

  // Subtle wet moonlit central reflection path along the cobbles
  const sheen = ctx.createRadialGradient(VW / 2, HORIZON + 42, 10, VW / 2, VH - 10, 175);
  sheen.addColorStop(0, room.indexRoom ? "rgba(226, 182, 104, 0.14)" : "rgba(136, 178, 218, 0.11)");
  sheen.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, HORIZON, VW, VH - HORIZON);

  // Perspective flagstone rows (finer subdivided cobble courses)
  const rows = [128, 134, 142, 152, 164, 178, 196, 218, 244, 268];
  for (let i = 0; i < rows.length; i++) {
    const y = rows[i];
    const f = (y - HORIZON) / (VH - HORIZON);
    ctx.fillStyle = `rgba(6, 10, 18, ${0.35 + f * 0.45})`;
    ctx.fillRect(0, y, VW, 1);
    // Moonlit wet-flagstone top bevel
    ctx.fillStyle = `rgba(154, 186, 218, ${0.04 + f * 0.11})`;
    ctx.fillRect(0, y + 1, VW, 1);
    // Staggered transverse flagstone mortar joints
    if (i < rows.length - 1) {
      const nextY = rows[i + 1];
      const cols = 7;
      const stagger = (i % 2) * 0.5;
      ctx.strokeStyle = `rgba(6, 10, 18, ${0.22 + f * 0.35})`;
      ctx.lineWidth = 1;
      for (let k = -cols; k <= cols; k++) {
        const u = k + stagger;
        const x0 = VW / 2 + u * (14 + f * 78);
        const f2 = (nextY - HORIZON) / (VH - HORIZON);
        const x1 = VW / 2 + u * (14 + f2 * 78);
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, nextY);
        ctx.stroke();
      }
    }
  }

  // Subtle brass inlaid drainage / meridian strip down center lane
  ctx.strokeStyle = room.indexRoom ? "rgba(226, 182, 104, 0.32)" : "rgba(105, 165, 198, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(VW / 2 - 4, HORIZON); ctx.lineTo(VW / 2 - 44, VH);
  ctx.moveTo(VW / 2 + 4, HORIZON); ctx.lineTo(VW / 2 + 44, VH);
  ctx.stroke();

  if (room.indexRoom) {
    // Inlaid gilded celestial compass mosaic in The Index Rotunda floor
    ctx.strokeStyle = "rgba(226, 182, 104, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(VW / 2, VH - 46, 152, 26, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(105, 214, 234, 0.32)";
    ctx.beginPath(); ctx.ellipse(VW / 2, VH - 46, 104, 17, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // Low drifting nocturnal mist wisps hugging the far horizon cobbles
  const mw = Math.sin(t * 0.45) * 28;
  const mist = ctx.createLinearGradient(0, HORIZON - 2, 0, HORIZON + 26);
  mist.addColorStop(0, "rgba(18, 29, 46, 0.55)");
  mist.addColorStop(1, "rgba(18, 29, 46, 0)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, HORIZON - 2, VW, 28);
  ctx.fillStyle = "rgba(130, 168, 204, 0.06)";
  ctx.fillRect(40 + mw, HORIZON + 4, 160, 4);
  ctx.fillRect(260 - mw * 0.8, HORIZON + 9, 170, 3);
}

function fogAlpha(depth) {
  return [0, 0.09, 0.24, 0.42, 0.58, 0.72][Math.min(5, Math.max(0, depth))];
}

function drawFrontWall(ctx, x0, y0, x1, y1, depth, tile, room, sealedArch, cluesCount, t, cellKey = 0) {
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const escher = isEscherTile(tile);
  const tex = room.indexRoom ? TEX.index : escher ? TEX.escher : TEX.wall;
  const pal = WING_SKY[room.wing % WING_SKY.length];

  // Varied Upper-Story Gothic Library Facades above permanent street walls
  // Mixes tall gabled lofts, library turrets, and open crenellated terraces so the Piranesi vista breathes!
  const style = Math.abs(cellKey * 7 + room.idx * 3) % 4;
  if (!escher && !room.indexRoom && depth >= 2 && depth <= 5) {
    if (style === 1) {
      // Crenellated stone parapet terrace — low silhouette opening clear sky & viaduct vista!
      const bh = Math.max(3, Math.round(h * 0.1));
      ctx.fillStyle = "#1d293c";
      ctx.fillRect(x0, y0 - bh, w, bh);
      const teeth = 4;
      const tw = w / (teeth * 2);
      ctx.fillStyle = "#2b3d57";
      for (let i = 0; i < teeth; i++) {
        ctx.fillRect(x0 + i * tw * 2 + 1, y0 - bh - Math.max(2, Math.round(bh * 0.65)), tw, Math.round(bh * 0.65));
      }
      ctx.fillStyle = "rgba(150, 180, 214, 0.24)";
      ctx.fillRect(x0, y0 - bh, w, 1);
    } else {
      const upH = Math.round(h * (style === 2 ? 0.56 : 0.4));
      const upY = y0 - upH;
      ctx.fillStyle = "#182334";
      ctx.fillRect(x0, upY, w, upH);
      ctx.fillStyle = "#354b69";
      ctx.fillRect(x0 - 1, y0 - 2, w + 2, 2);
      ctx.fillStyle = "#293b54";
      ctx.fillRect(x0, upY, w, 2);

      if (style === 0) {
        // Steep gothic pitched gable with finial spire
        ctx.fillStyle = "#121a28";
        ctx.beginPath();
        ctx.moveTo(x0 - 1, upY);
        ctx.lineTo(x0 + w / 2, upY - Math.round(upH * 0.52));
        ctx.lineTo(x1 + 1, upY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(120, 152, 188, 0.26)";
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (style === 2) {
        // Narrow scholar watch-turret rising with conical spire
        const tw = Math.round(w * 0.64);
        const tx = Math.round(x0 + (w - tw) / 2);
        const th = Math.round(upH * 0.45);
        ctx.fillStyle = "#141f30";
        ctx.fillRect(tx, upY - th, tw, th);
        ctx.beginPath();
        ctx.moveTo(tx - 2, upY - th);
        ctx.lineTo(x0 + w / 2, upY - th - Math.round(th * 0.85));
        ctx.lineTo(tx + tw + 2, upY - th);
        ctx.closePath();
        ctx.fill();
      } else {
        // Stepped Venetian-Gothic scriptorium pediment
        ctx.fillStyle = "#152031";
        ctx.fillRect(x0 + w * 0.14, upY - Math.round(upH * 0.22), w * 0.72, Math.round(upH * 0.22));
        ctx.fillRect(x0 + w * 0.3, upY - Math.round(upH * 0.42), w * 0.4, Math.round(upH * 0.2));
      }

      // Depth fog over dark masonry first — THEN draw glowing warm candlelit library windows!
      const ufa = fogAlpha(depth) * 0.85;
      if (ufa > 0) {
        ctx.fillStyle = `rgba(7, 11, 18, ${ufa})`;
        ctx.fillRect(x0 - 1, upY - Math.round(upH * 0.65), w + 2, upH + Math.round(upH * 0.67));
      }

      if (w >= 24) {
        const ww = Math.max(4, Math.round(w * 0.17));
        const wh = Math.max(7, Math.round(upH * 0.54));
        const wx = Math.round(x0 + (w - ww) / 2);
        const wy = Math.round(upY + upH * 0.24);
        const fl = 0.76 + 0.2 * Math.sin(t * 3.1 + cellKey * 1.9);
        const vis = Math.max(0.32, 0.92 - depth * 0.12) * fl;
        // Soft warm amber candlelight bloom on upper masonry
        const wg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 1, wx + ww / 2, wy + wh / 2, ww * 1.8);
        wg.addColorStop(0, `rgba(244, 198, 116, ${0.28 * vis})`);
        wg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = wg;
        ctx.fillRect(wx - ww * 2, wy - wh, ww * 5, wh * 3);
        // Pointed gothic lancet window frame & warm lit glass (true pointed arch silhouette!)
        const winPath = (pad) => {
          ctx.beginPath();
          ctx.moveTo(wx - pad, wy + wh + pad);
          ctx.lineTo(wx - pad, wy + ww * 0.48);
          ctx.quadraticCurveTo(wx + ww / 2, wy - 2 - pad, wx + ww + pad, wy + ww * 0.48);
          ctx.lineTo(wx + ww + pad, wy + wh + pad);
          ctx.closePath();
        };
        ctx.fillStyle = "#090f1a";
        winPath(1.2);
        ctx.fill();
        ctx.fillStyle = style === 2 ? pal.accent : "#f2c672";
        ctx.globalAlpha = vis;
        winPath(0);
        ctx.fill();
        ctx.globalAlpha = 1;
        // Stone window sill & leaded mullions
        ctx.fillStyle = "#485f7e";
        ctx.fillRect(wx - 2, wy + wh + 1, ww + 4, 1.5);
        ctx.fillStyle = "rgba(18, 28, 44, 0.72)";
        ctx.fillRect(wx + Math.floor(ww / 2), wy + 1, 1, wh - 1);
        ctx.fillRect(wx, wy + Math.floor(wh * 0.54), ww, 1);
      }
    }
  }

  // Main street-level stone masonry
  ctx.drawImage(tex, x0, y0, w, h);

  // Subtle breathing cyan glow along Escher shifting stone monoliths
  if (escher) {
    const ep = 0.3 + 0.22 * Math.sin(t * 2.6 + depth) + anim.shiftSlide * 0.45;
    ctx.strokeStyle = `rgba(105, 214, 234, ${Math.min(0.9, ep)})`;
    ctx.lineWidth = Math.max(1, 2 - Math.floor(depth / 3));
    ctx.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4);
    // Floating stepped Escher crown slab
    const fh = Math.max(2, Math.round(h * 0.05));
    const lev = Math.round(Math.sin(t * 2.2) * 1.5);
    ctx.fillStyle = "#2b425e";
    ctx.fillRect(x0 + w * 0.12, y0 - fh - 3 + lev, w * 0.76, fh);
    ctx.fillStyle = "rgba(105, 214, 234, 0.5)";
    ctx.fillRect(x0 + w * 0.12, y0 - 3 + lev, w * 0.76, 1);
  } else if (depth <= 4) {
    // Carved gothic stone cornice edge
    const ph = Math.max(2, Math.round(h * 0.04));
    ctx.fillStyle = "#2b3b52";
    ctx.fillRect(x0, y0 - ph, w, ph);
    ctx.fillStyle = "rgba(170, 196, 224, 0.24)";
    ctx.fillRect(x0, y0 - ph, w, 1);
  }

  // Recessed Gothic Pointed Street Archway (Exits 5..8)
  if (tile >= 5) {
    const ax = x0 + w * 0.16;
    const aw = w * 0.68;
    const ay = y0 + h * 0.1;
    const ah = h * 0.9;
    const archPath = () => {
      ctx.beginPath();
      ctx.moveTo(ax, y1);
      ctx.lineTo(ax, ay + aw * 0.4);
      ctx.quadraticCurveTo(ax + aw * 0.25, ay + aw * 0.04, ax + aw * 0.5, ay - aw * 0.06);
      ctx.quadraticCurveTo(ax + aw * 0.75, ay + aw * 0.04, ax + aw, ay + aw * 0.4);
      ctx.lineTo(ax + aw, y1);
      ctx.closePath();
    };

    ctx.save();
    archPath();
    if (sealedArch) {
      // Sealed Gate of THE INDEX: glowing arcane barrier + iron-and-brass portcullis!
      const gr = ctx.createLinearGradient(0, ay, 0, y1);
      gr.addColorStop(0, "#0b1424");
      gr.addColorStop(0.5, "#192d46");
      gr.addColorStop(1, "#2a3c54");
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "#d9ad60";
      ctx.lineWidth = Math.max(1, Math.floor(w / 46));
      for (let bx = ax + aw * 0.18; bx < ax + aw - 1; bx += aw * 0.16) {
        ctx.beginPath(); ctx.moveTo(bx, ay); ctx.lineTo(bx, y1); ctx.stroke();
      }
      for (let by = ay + ah * 0.22; by < y1; by += ah * 0.22) {
        ctx.beginPath(); ctx.moveTo(ax, by); ctx.lineTo(ax + aw, by); ctx.stroke();
      }
      const cx = ax + aw / 2;
      const cy = ay + ah * 0.48;
      const pulse = 0.65 + 0.35 * Math.sin(t * 3.2);
      ctx.strokeStyle = `rgba(105, 214, 234, ${pulse})`;
      ctx.lineWidth = Math.max(1, 1.8 - depth * 0.2);
      ctx.beginPath(); ctx.arc(cx, cy, aw * 0.2, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const sx = cx + (i - 1) * (aw * 0.17);
        const sy = ay + ah * 0.2;
        const lit = i < cluesCount;
        ctx.fillStyle = lit ? "#f2cc7e" : "#152133";
        ctx.strokeStyle = lit ? "#fff2cc" : "#6c5a37";
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2, aw * 0.05), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Open Street Archway: deep recessed barrel-vault ribs & misty alley beyond!
      const gr = ctx.createLinearGradient(0, ay, 0, y1);
      gr.addColorStop(0, "#091220");
      gr.addColorStop(0.45, "#192d46");
      gr.addColorStop(0.82, "#35587c");
      gr.addColorStop(1, "#4e7699");
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.clip();
      for (let r = 1; r <= 3; r++) {
        const inset = r * (aw * 0.08);
        ctx.strokeStyle = `rgba(8, 14, 24, ${0.55 - r * 0.12})`;
        ctx.lineWidth = Math.max(1, 2.5 - r * 0.4);
        ctx.beginPath();
        ctx.moveTo(ax + inset, y1);
        ctx.lineTo(ax + inset, ay + aw * 0.4 + inset * 0.6);
        ctx.quadraticCurveTo(ax + aw * 0.5, ay + inset * 0.8, ax + aw - inset, ay + aw * 0.4 + inset * 0.6);
        ctx.lineTo(ax + aw - inset, y1);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(10, 18, 30, 0.35)";
      ctx.fillRect(ax + aw * 0.3, ay + ah * 0.44, aw * 0.14, ah * 0.56);
      ctx.fillRect(ax + aw * 0.58, ay + ah * 0.38, aw * 0.16, ah * 0.62);
    }
    ctx.restore();

    ctx.strokeStyle = sealedArch ? "#e2b668" : "#7791b0";
    ctx.lineWidth = Math.max(1, 3.2 - depth * 0.5);
    archPath();
    ctx.stroke();
    ctx.fillStyle = sealedArch ? "#e2b668" : "#8ba5c4";
    const ks = Math.max(2, Math.round(aw * 0.09));
    ctx.fillRect(ax + aw / 2 - ks / 2, ay - aw * 0.06 - ks / 2, ks, ks);

    if (depth <= 2) {
      const fl = 0.78 + 0.22 * Math.sin(t * 7.5 + depth);
      for (const side of [-1, 1]) {
        const lx = side < 0 ? ax - w * 0.07 : ax + aw + w * 0.07;
        const ly = ay + ah * 0.42;
        const lr = depth === 1 ? 26 : 16;
        const gl = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr);
        gl.addColorStop(0, `rgba(236, 188, 106, ${0.42 * fl})`);
        gl.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gl;
        ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
        ctx.fillStyle = "#161f2d";
        ctx.fillRect(lx - 2, ly + 1, 4, 6);
        ctx.fillStyle = "#f4d388";
        ctx.fillRect(lx - 1.5, ly - 3, 3, 4);
      }
    }
  }

  // Distance depth fog
  const fa = fogAlpha(depth);
  if (fa > 0) {
    ctx.fillStyle = `rgba(7, 11, 18, ${fa})`;
    ctx.fillRect(x0, y0, w, h);
  }
  ctx.strokeStyle = "rgba(5, 8, 14, 0.75)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
}

function drawSideWall(ctx, side, depth, tile, room, t = 0) {
  const near = DEPTH_BOX[depth];
  const far = DEPTH_BOX[depth + 1];
  const xNear = side < 0 ? near[0] : near[2];
  const xFar = side < 0 ? far[0] : far[2];
  const xMin = Math.min(xNear, xFar);
  const xMax = Math.max(xNear, xFar);
  const escher = isEscherTile(tile);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(xNear, near[1]);
  ctx.lineTo(xFar, far[1]);
  ctx.lineTo(xFar, far[3]);
  ctx.lineTo(xNear, near[3]);
  ctx.closePath();
  ctx.clip();

  const w = Math.max(1, xMax - xMin);
  const h = near[3] - near[1];
  const tex = room.indexRoom ? TEX.index : escher ? TEX.escher : TEX.wall;
  ctx.drawImage(tex, xMin, near[1], w, h);

  // Angled side-wall shadow + depth fog
  const fa = Math.min(0.82, fogAlpha(depth) + 0.14);
  ctx.fillStyle = `rgba(6, 10, 18, ${fa})`;
  ctx.fillRect(xMin, near[1], w, h);

  // Perspective mortar seams converging toward vanishing point
  ctx.strokeStyle = "rgba(5, 8, 15, 0.7)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const f = i / 5;
    ctx.beginPath();
    ctx.moveTo(xNear, near[1] + (near[3] - near[1]) * f);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * f);
    ctx.stroke();
  }

  // Escher shifting slab chevron inlay
  if (escher) {
    const ep = Math.max(0.18, 0.56 - depth * 0.09 + anim.shiftSlide * 0.35);
    ctx.strokeStyle = `rgba(105, 214, 234, ${ep})`;
    ctx.beginPath();
    ctx.moveTo(xNear, (near[1] + near[3]) / 2);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * 0.24);
    ctx.lineTo(xFar, far[1] + (far[3] - far[1]) * 0.76);
    ctx.closePath();
    ctx.stroke();
  }

  if (tile >= 5) {
    // Side street archway
    const mx = (xNear + xFar) / 2;
    const archW = Math.max(5, Math.abs(xFar - xNear) * 0.56);
    const topY = (near[1] + far[1]) / 2 + (near[3] - near[1]) * 0.12;
    const botY = (near[3] + far[3]) / 2;
    ctx.fillStyle = "#1a3049";
    ctx.fillRect(mx - archW / 2, topY, archW, botY - topY);
    ctx.strokeStyle = "#7a95b5";
    ctx.strokeRect(mx - archW / 2, topY, archW, botY - topY);
  } else if (!escher && (depth === 1 || depth === 2)) {
    // Forged-iron medieval wall sconce casting warm flickering candlelight (permanent walls only!)
    const lx = (xNear + xFar) / 2;
    const ly = (near[1] + far[1]) / 2 + ((near[3] - near[1]) * 0.33);
    const flick = 0.78 + 0.22 * Math.sin(t * 7.8 + depth * 3 + side * 2);
    const rad = depth === 1 ? 40 : 24;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, rad);
    glow.addColorStop(0, `rgba(242, 192, 106, ${0.46 * flick})`);
    glow.addColorStop(0.45, `rgba(202, 138, 64, ${0.15 * flick})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(xMin, near[1], w, h);
    ctx.fillStyle = "#121a26";
    ctx.fillRect(lx - 2.5, ly + 2, 5, 6);
    ctx.fillRect(lx - 3, ly - 5, 6, 2);
    ctx.fillStyle = room.indexRoom ? "#fff1c7" : "#f6d488";
    ctx.fillRect(lx - 1.5, ly - 3, 3, 5);
  }
  ctx.restore();

  // Warm amber lantern puddle cast onto the wet cobbles below wall sconces!
  if (!escher && tile < 5 && (depth === 1 || depth === 2)) {
    const lx = (xNear + xFar) / 2;
    const fy = (near[3] + far[3]) / 2 + 4;
    const flick = 0.78 + 0.22 * Math.sin(t * 7.8 + depth * 3 + side * 2);
    const pool = ctx.createRadialGradient(lx, fy, 1, lx, fy, depth === 1 ? 32 : 20);
    pool.addColorStop(0, `rgba(236, 184, 98, ${0.22 * flick})`);
    pool.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(lx, fy, depth === 1 ? 32 : 20, depth === 1 ? 8 : 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(5, 8, 15, 0.88)";
  ctx.beginPath();
  ctx.moveTo(xNear, near[1]); ctx.lineTo(xFar, far[1]);
  ctx.lineTo(xFar, far[3]); ctx.lineTo(xNear, near[3]);
  ctx.stroke();
}

// ── Hand-Crafted 1990s Dark-Fantasy Denizens (4 Distinct Archetypes) ─────────
function drawGuardian(ctx, feat, s, depth, t) {
  if (feat.state >= 2) {
    // Vanquished / Pacified residual motes hovering over a quiet chalk seal
    const col = feat.state === 3 ? "rgba(105, 214, 234, 0.5)" : "rgba(164, 178, 198, 0.34)";
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath(); ctx.ellipse(0, -2 * s, 16 * s, 4 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = col;
    for (let i = 0; i < 7; i++) {
      const ax = Math.sin(t * 1.9 + i * 1.5) * 13 * s;
      const ay = -6 * s - ((t * 12 + i * 9) % 28) * s;
      ctx.fillRect(ax, ay, 2 * s, 2 * s);
    }
    return;
  }

  const hover = Math.sin(t * 2.5 + feat.gx) * 2.8 * s;
  const eff = feat.stance === "polarity" ? (feat.state === 0 ? "harmony" : "antithesis") : feat.stance;
  const aura = eff === "antithesis" ? "#cf666a" : eff === "harmony" ? "#69d6ea" : "#e2b668";

  // Subtle ambient floor aura beneath denizen
  const floorG = ctx.createRadialGradient(0, -3 * s, 2 * s, 0, -3 * s, 30 * s);
  floorG.addColorStop(0, eff === "antithesis" ? "rgba(207,102,106,0.28)" : eff === "harmony" ? "rgba(105,214,234,0.28)" : "rgba(226,182,104,0.26)");
  floorG.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = floorG;
  ctx.beginPath(); ctx.ellipse(0, -3 * s, 30 * s, 8.5 * s, 0, 0, Math.PI * 2); ctx.fill();

  if (feat.stance === "antithesis") {
    // ── IRON CENSOR: Sinister Masked Archivist-Wizard with Chained Tome & Ember Crozier ──
    const breathe = Math.sin(t * 2.2) * 1.4 * s;
    // Tall dark iron censor's staff / crozier held in right hand
    ctx.strokeStyle = "#5b6c84";
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath();
    ctx.moveTo(21 * s, -2 * s);
    ctx.lineTo(23 * s, -85 * s + breathe);
    ctx.stroke();
    // Glowing crimson iron seal-ring & halo atop staff
    const sg = ctx.createRadialGradient(23 * s, -91 * s + breathe, 1, 23 * s, -91 * s + breathe, 16 * s);
    sg.addColorStop(0, "rgba(255, 118, 124, 0.5)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(7 * s, -107 * s + breathe, 32 * s, 32 * s);
    ctx.strokeStyle = "#d96a6e";
    ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath(); ctx.arc(23 * s, -91 * s + breathe, 6.2 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffb5b8";
    ctx.beginPath(); ctx.arc(23 * s, -91 * s + breathe, 2.4 * s, 0, Math.PI * 2); ctx.fill();
    // Falling ember sparks from staff
    ctx.fillStyle = "#f08084";
    for (let e = 0; e < 4; e++) {
      const ey = -84 * s + ((t * 18 + e * 9) % 28) * s;
      ctx.fillRect((22 + Math.sin(t * 4 + e) * 3.5) * s, ey, 1.5 * s, 1.5 * s);
    }

    // Sweeping charcoal & oxblood pleated inquisitor robes
    ctx.fillStyle = "#141928";
    ctx.beginPath();
    ctx.moveTo(-22 * s, -2 * s);
    ctx.lineTo(-17 * s, -58 * s + breathe);
    ctx.lineTo(-24 * s, -66 * s + breathe);
    ctx.lineTo(-10 * s, -75 * s + breathe);
    ctx.lineTo(10 * s, -75 * s + breathe);
    ctx.lineTo(24 * s, -66 * s + breathe);
    ctx.lineTo(17 * s, -58 * s + breathe);
    ctx.lineTo(22 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
    // Subtle moonlit edge highlights on outer shoulders & mantle folds
    ctx.strokeStyle = "rgba(126, 152, 184, 0.35)";
    ctx.lineWidth = Math.max(1, s);
    ctx.stroke();

    // Deep oxblood velvet inner stole & shadowed vertical pleats
    ctx.fillStyle = "#4c1d26";
    ctx.beginPath();
    ctx.moveTo(-8.5 * s, -68 * s + breathe);
    ctx.lineTo(8.5 * s, -68 * s + breathe);
    ctx.lineTo(12 * s, -3 * s);
    ctx.lineTo(-12 * s, -3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0a0e18";
    ctx.fillRect(-15 * s, -54 * s + breathe, 3 * s, 50 * s);
    ctx.fillRect(12 * s, -54 * s + breathe, 3 * s, 50 * s);
    ctx.fillStyle = "#7e313c";
    ctx.fillRect(-2.5 * s, -66 * s + breathe, 5 * s, 61 * s);
    ctx.fillStyle = "#a84a54";
    ctx.fillRect(-1 * s, -64 * s + breathe, 1.5 * s, 56 * s);
    // Brass hem embroidery along robe base
    ctx.fillStyle = "rgba(218, 174, 98, 0.55)";
    ctx.fillRect(-18 * s, -5 * s, 36 * s, 1.5 * s);

    // Stiffened gothic high collar behind mask
    ctx.fillStyle = "#222b40";
    ctx.beginPath();
    ctx.moveTo(-14 * s, -68 * s + breathe);
    ctx.lineTo(-17 * s, -87 * s + breathe);
    ctx.lineTo(0, -79 * s + breathe);
    ctx.lineTo(17 * s, -87 * s + breathe);
    ctx.lineTo(14 * s, -68 * s + breathe);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#944650";
    ctx.lineWidth = Math.max(1, s);
    ctx.stroke();

    // Hammered iron Censor mask & triple crown-spikes
    ctx.fillStyle = "#6c7f99";
    ctx.beginPath();
    ctx.moveTo(-7.5 * s, -85 * s + breathe);
    ctx.lineTo(7.5 * s, -85 * s + breathe);
    ctx.lineTo(6 * s, -69 * s + breathe);
    ctx.lineTo(0, -64.5 * s + breathe);
    ctx.lineTo(-6 * s, -69 * s + breathe);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#9ab2cf";
    ctx.fillRect(-6.5 * s, -84 * s + breathe, 5 * s, 13 * s);
    ctx.fillStyle = "#3c4b61";
    ctx.fillRect(1 * s, -84 * s + breathe, 5.5 * s, 13 * s);
    // Iron crown prongs
    ctx.fillStyle = "#8fa6c4";
    ctx.fillRect(-6.5 * s, -91 * s + breathe, 2 * s, 6 * s);
    ctx.fillRect(-1 * s, -94 * s + breathe, 2 * s, 9 * s);
    ctx.fillRect(4.5 * s, -91 * s + breathe, 2 * s, 6 * s);
    // Burning crimson visor slit
    ctx.fillStyle = "#16070a";
    ctx.fillRect(-5.8 * s, -78.5 * s + breathe, 11.6 * s, 3.2 * s);
    ctx.fillStyle = "#ff686e";
    ctx.fillRect(-4.6 * s, -77.8 * s + breathe, 9.2 * s, 1.8 * s);

    // Draped iron chain mantle across shoulders
    ctx.strokeStyle = "#98abc4";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(-15 * s, -64 * s + breathe);
    ctx.quadraticCurveTo(0, -53 * s + breathe, 15 * s, -64 * s + breathe);
    ctx.stroke();

    // Heavy iron-bound Chained Dogma Grimoire clutched in left armored gauntleted hand
    ctx.fillStyle = "#2b1b22";
    ctx.fillRect(-21 * s, -50 * s + breathe, 19 * s, 23 * s);
    ctx.strokeStyle = "#9eb2cc";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.strokeRect(-21 * s, -50 * s + breathe, 19 * s, 23 * s);
    ctx.strokeStyle = "#7a8ea8";
    ctx.beginPath();
    ctx.moveTo(-21 * s, -50 * s + breathe); ctx.lineTo(-2 * s, -27 * s + breathe);
    ctx.moveTo(-2 * s, -50 * s + breathe); ctx.lineTo(-21 * s, -27 * s + breathe);
    ctx.stroke();
    // Fluttering crimson censor wax-seal ribbons hanging from tome
    const rib = Math.sin(t * 3.2) * 2.5 * s;
    ctx.fillStyle = "#cf5258";
    ctx.beginPath();
    ctx.moveTo(-12 * s, -36 * s + breathe);
    ctx.lineTo(-15 * s + rib, -17 * s + breathe);
    ctx.lineTo(-11 * s + rib, -19 * s + breathe);
    ctx.lineTo(-9 * s, -36 * s + breathe);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ea6167";
    ctx.beginPath(); ctx.arc(-11.5 * s, -38.5 * s + breathe, 3.4 * s, 0, Math.PI * 2); ctx.fill();
    // Iron-gauntleted fingers gripping book & staff
    ctx.fillStyle = "#859bb8";
    ctx.fillRect(-3.5 * s, -44 * s + breathe, 4.5 * s, 6 * s);
    ctx.fillRect(18 * s, -53 * s + breathe, 6 * s, 5.5 * s);
  } else if (feat.stance === "harmony") {
    // ── WEEPING SHADE: Translucent Hooded Scholar-Specter with Glowing Ribs & Ink Ribbons ──
    const sway = Math.sin(t * 2.1) * 3 * s;

    // Swirling spectral ink-mist & tattered trailing shroud hems
    for (let r = -3; r <= 3; r++) {
      const rx = r * 4.8 * s + Math.sin(t * 2.8 + r * 0.9) * 3.5 * s;
      const rh = (26 + (3 - Math.abs(r)) * 9) * s;
      ctx.fillStyle = r % 2 === 0 ? "rgba(44, 78, 108, 0.68)" : "rgba(105, 214, 234, 0.28)";
      ctx.beginPath();
      ctx.moveTo(rx - 3.5 * s, -34 * s + hover);
      ctx.lineTo(rx + 3.5 * s, -34 * s + hover);
      ctx.lineTo(rx + sway * 0.4, -34 * s + rh + hover * 0.4);
      ctx.closePath();
      ctx.fill();
    }

    // Flowing tattered hooded scholar shroud with ragged organic hem (no flat bottom seam!)
    ctx.fillStyle = "rgba(22, 42, 66, 0.9)";
    ctx.beginPath();
    ctx.moveTo(-18 * s, -28 * s + hover);
    ctx.quadraticCurveTo(-22 * s, -58 * s + hover, -12 * s, -78 * s + hover);
    ctx.quadraticCurveTo(0, -95 * s + hover, 12 * s, -78 * s + hover);
    ctx.quadraticCurveTo(22 * s, -58 * s + hover, 18 * s, -28 * s + hover);
    ctx.lineTo(12 * s, -36 * s + hover);
    ctx.lineTo(6 * s, -22 * s + hover);
    ctx.lineTo(0, -33 * s + hover);
    ctx.lineTo(-6 * s, -21 * s + hover);
    ctx.lineTo(-12 * s, -35 * s + hover);
    ctx.closePath();
    ctx.fill();
    // Ethereal rim highlight along upper hood & shoulders only
    ctx.strokeStyle = "rgba(142, 232, 250, 0.62)";
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(-18 * s, -34 * s + hover);
    ctx.quadraticCurveTo(-22 * s, -58 * s + hover, -12 * s, -78 * s + hover);
    ctx.quadraticCurveTo(0, -95 * s + hover, 12 * s, -78 * s + hover);
    ctx.quadraticCurveTo(22 * s, -58 * s + hover, 18 * s, -34 * s + hover);
    ctx.stroke();

    // Outstretched translucent spectral arms in sorrowful supplication
    const armLift = Math.sin(t * 2.4) * 3.5 * s;
    ctx.fillStyle = "rgba(38, 68, 98, 0.88)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 12 * s, -62 * s + hover);
      ctx.lineTo(dir * 30 * s, -48 * s + hover + armLift * dir * 0.4);
      ctx.lineTo(dir * 27 * s, -41 * s + hover + armLift * dir * 0.4);
      ctx.lineTo(dir * 11 * s, -50 * s + hover);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(192, 242, 252, 0.9)";
      for (let f = 0; f < 3; f++) {
        ctx.fillRect(dir * (28 + f * 2) * s, (-48 + f * 2.5) * s + hover + armLift * dir * 0.4, 2 * s, 2 * s);
      }
      ctx.fillStyle = "rgba(38, 68, 98, 0.88)";
    }

    // Exposed luminous ghostly ribcage & glowing heart-ember inside shroud
    const heart = 0.65 + 0.35 * Math.sin(t * 3.8);
    const hg = ctx.createRadialGradient(0, -52 * s + hover, 1, 0, -52 * s + hover, 15 * s);
    hg.addColorStop(0, `rgba(154, 246, 255, ${0.82 * heart})`);
    hg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hg;
    ctx.fillRect(-15 * s, -67 * s + hover, 30 * s, 30 * s);
    ctx.strokeStyle = "rgba(196, 240, 250, 0.78)";
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let rib = 0; rib < 4; rib++) {
      const ry = (-59 + rib * 4.5) * s + hover;
      const rw = (7.5 - rib * 1) * s;
      ctx.beginPath(); ctx.moveTo(-rw, ry); ctx.quadraticCurveTo(0, ry + 2 * s, rw, ry); ctx.stroke();
    }

    // Deep shadowy cowl & sorrowful pale alabaster face with weeping cyan eyes
    ctx.fillStyle = "#070f1b";
    ctx.beginPath();
    ctx.ellipse(0, -76 * s + hover, 8.5 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(202, 228, 244, 0.88)";
    ctx.beginPath();
    ctx.ellipse(0, -75 * s + hover, 5.5 * s, 7.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#091320";
    ctx.fillRect(-4 * s, -77 * s + hover, 2.8 * s, 3.2 * s);
    ctx.fillRect(1.2 * s, -77 * s + hover, 2.8 * s, 3.2 * s);
    ctx.fillStyle = "#b0f7ff";
    ctx.fillRect(-3.4 * s, -76.5 * s + hover, 1.6 * s, 1.6 * s);
    ctx.fillRect(1.8 * s, -76.5 * s + hover, 1.6 * s, 1.6 * s);
    ctx.fillStyle = "rgba(148, 240, 255, 0.8)";
    ctx.fillRect(-3 * s, -74 * s + hover, 1.2 * s, 6.5 * s);
    ctx.fillRect(2 * s, -74 * s + hover, 1.2 * s, 6.5 * s);

    // Spiraling spectral parchment script ribbons & tiny floating manuscript leaves
    ctx.strokeStyle = "rgba(222, 238, 248, 0.52)";
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(-18 * s, -16 * s);
    ctx.bezierCurveTo(-26 * s, -36 * s, 26 * s, -48 * s + hover, 16 * s, -70 * s + hover);
    ctx.stroke();
    for (let lp = 0; lp < 3; lp++) {
      const la = t * 1.4 + lp * 2.1;
      ctx.fillStyle = "rgba(232, 224, 200, 0.65)";
      ctx.fillRect(Math.cos(la) * 24 * s, (-34 - lp * 14 + Math.sin(la) * 6) * s + hover, 4 * s, 3 * s);
    }
  } else if (feat.stance === "polarity") {
    // ── PARADOX ANOMALY: Non-Euclidean Escher Construct + Shifting Janus Mask/Eye ──
    const isHarm = feat.state === 0;
    const cy = -54 * s + hover;

    ctx.save();
    ctx.translate(0, cy);

    // Outer counter-rotating gilded brass astrolabe rings
    ctx.strokeStyle = isHarm ? "rgba(105, 214, 234, 0.8)" : "rgba(226, 182, 104, 0.85)";
    ctx.lineWidth = Math.max(1, 1.9 * s);
    ctx.beginPath();
    ctx.ellipse(0, 0, 31 * s, 12.5 * s, t * (isHarm ? 0.65 : -1.15), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = isHarm ? "rgba(196, 238, 252, 0.65)" : "rgba(207, 102, 106, 0.88)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 27 * s, 11.5 * s, -t * 0.85 + 1.1, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting fractured miniature Escher stone stair-blocks!
    for (let k = 0; k < 4; k++) {
      const a = t * (isHarm ? 0.8 : 1.45) + (k * Math.PI) / 2;
      const bx = Math.cos(a) * 23 * s;
      const by = Math.sin(a) * 25 * s;
      ctx.fillStyle = "#2f425e";
      ctx.fillRect(bx - 5.5 * s, by - 5.5 * s, 11 * s, 11 * s);
      ctx.fillStyle = "#6280a6";
      ctx.fillRect(bx - 5.5 * s, by - 5.5 * s, 11 * s, 2 * s);
      ctx.fillStyle = "#141e2e";
      ctx.fillRect(bx - 2 * s, by - 2 * s, 7.5 * s, 3 * s);
      ctx.fillRect(bx + 1 * s, by + 1 * s, 4.5 * s, 4.5 * s);
      if (!isHarm) {
        ctx.strokeStyle = "rgba(238, 112, 118, 0.82)";
        ctx.lineWidth = Math.max(1, s);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx * 0.45 + Math.sin(t * 22 + k) * 4 * s, by * 0.45);
        ctx.lineTo(0, 0);
        ctx.stroke();
      }
    }

    // Central Sculpted Split-Stone Diamond Core & Shifting Janus Mask/Eye
    ctx.fillStyle = isHarm ? "#213650" : "#2c1b26";
    ctx.beginPath();
    ctx.moveTo(0, -25 * s); ctx.lineTo(17 * s, 0); ctx.lineTo(0, 25 * s); ctx.lineTo(-17 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = aura;
    ctx.lineWidth = Math.max(1, 1.9 * s);
    ctx.stroke();

    ctx.fillStyle = isHarm ? "#c4ddf0" : "#84606a";
    ctx.beginPath();
    ctx.moveTo(0, -18 * s); ctx.lineTo(-10.5 * s, -4 * s); ctx.lineTo(-7.5 * s, 13.5 * s); ctx.lineTo(0, 18 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isHarm ? "#3c5878" : "#d4686d";
    ctx.beginPath();
    ctx.moveTo(0, -18 * s); ctx.lineTo(10.5 * s, -4 * s); ctx.lineTo(7.5 * s, 13.5 * s); ctx.lineTo(0, 18 * s);
    ctx.closePath();
    ctx.fill();

    // All-seeing central arcane eye (serene cyan iris vs crimson vertical slit)
    ctx.fillStyle = "#080d16";
    ctx.beginPath();
    ctx.ellipse(0, -1 * s, 8.8 * s, 5.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isHarm ? "#96f2ff" : "#ff6b72";
    ctx.beginPath();
    ctx.arc(0, -1 * s, 4.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#080d16";
    if (isHarm) {
      ctx.beginPath(); ctx.arc(0, -1 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(-0.9 * s, -5.2 * s, 1.8 * s, 8.4 * s);
    }
    ctx.restore();
  } else {
    // ── STONE RELIQUARY GUARDIAN: Ancient Sculpted Cathedral Stone-Golem Knight ──
    const stomp = Math.sin(t * 1.8) * 1.2 * s;
    const wg = WING_LIST[wingSources[passage(feat.anchor.x).s]] ?? WING_LIST[0];

    // Carved gothic greaves with tapered knee-bosses & heavy iron-shod sabatons
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#263448";
      ctx.beginPath();
      ctx.moveTo(dir * 5 * s, -29 * s);
      ctx.lineTo(dir * 16 * s, -29 * s);
      ctx.lineTo(dir * 18 * s, -4 * s);
      ctx.lineTo(dir * 4 * s, -4 * s);
      ctx.closePath();
      ctx.fill();
      // Carved stone knee-plate & moonlit bevel
      ctx.fillStyle = "#4d6484";
      ctx.beginPath();
      ctx.moveTo(dir * 5.5 * s, -21 * s);
      ctx.lineTo(dir * 16.5 * s, -21 * s);
      ctx.lineTo(dir * 15 * s, -14 * s);
      ctx.lineTo(dir * 6.5 * s, -14 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#141c29";
      ctx.fillRect(dir > 0 ? 4 * s : -19 * s, -5 * s, 15 * s, 4 * s);
    }

    // Tapered gothic stone torso + layered carved limestone waist tassets
    ctx.fillStyle = "#33445c";
    ctx.beginPath();
    ctx.moveTo(-25 * s, -68 * s + stomp);
    ctx.lineTo(25 * s, -68 * s + stomp);
    ctx.lineTo(17 * s, -32 * s + stomp * 0.5);
    ctx.lineTo(-17 * s, -32 * s + stomp * 0.5);
    ctx.closePath();
    ctx.fill();
    // Carved gothic stone loin-tasset & waist belt
    ctx.fillStyle = "#243144";
    ctx.fillRect(-17 * s, -33 * s + stomp * 0.5, 34 * s, 5 * s);
    ctx.fillStyle = "#a8844c";
    ctx.fillRect(-4 * s, -33 * s + stomp * 0.5, 8 * s, 5 * s);
    ctx.fillStyle = "#3e526e";
    ctx.beginPath();
    ctx.moveTo(-16 * s, -28 * s + stomp * 0.5);
    ctx.lineTo(-5 * s, -28 * s + stomp * 0.5);
    ctx.lineTo(-8 * s, -19 * s + stomp * 0.5);
    ctx.lineTo(-17 * s, -21 * s + stomp * 0.5);
    ctx.closePath();
    ctx.moveTo(16 * s, -28 * s + stomp * 0.5);
    ctx.lineTo(5 * s, -28 * s + stomp * 0.5);
    ctx.lineTo(8 * s, -19 * s + stomp * 0.5);
    ctx.lineTo(17 * s, -21 * s + stomp * 0.5);
    ctx.closePath();
    ctx.fill();

    // Arched cathedral flying-buttress pauldrons & articulated heavy stone gauntlets
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#485f7e";
      ctx.beginPath();
      ctx.moveTo(dir * 13 * s, -77 * s + stomp);
      ctx.quadraticCurveTo(dir * 29 * s, -74 * s + stomp, dir * 32 * s, -59 * s + stomp);
      ctx.lineTo(dir * 25 * s, -48 * s + stomp);
      ctx.lineTo(dir * 16 * s, -54 * s + stomp);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#819cbd";
      ctx.lineWidth = Math.max(1, s);
      ctx.stroke();

      // Articulated stone upper-arm, elbow ridge & tapered clenched stone gauntlet
      ctx.fillStyle = "#2d3d54";
      ctx.beginPath();
      ctx.moveTo(dir * 19 * s, -53 * s + stomp);
      ctx.lineTo(dir * 29 * s, -50 * s + stomp);
      ctx.lineTo(dir * 27 * s, -27 * s + stomp);
      ctx.lineTo(dir * 18 * s, -29 * s + stomp);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#566f92";
      ctx.fillRect(dir > 0 ? 19 * s : -29 * s, -51 * s + stomp, 2.5 * s, 21 * s);
      // Heavy spiked stone knuckle-plate & glowing gold rune band
      ctx.fillStyle = "#425775";
      ctx.fillRect(dir > 0 ? 18 * s : -28 * s, -34 * s + stomp, 10 * s, 8 * s);
      ctx.fillStyle = "#e2b668";
      ctx.fillRect(dir > 0 ? 20 * s : -26 * s, -32 * s + stomp, 6 * s, 2 * s);
    }

    // Weathered gothic masonry cracks glowing with ancient golden-amber mortar
    ctx.strokeStyle = "rgba(226, 182, 104, 0.55)";
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(-20 * s, -60 * s + stomp); ctx.lineTo(-14 * s, -53 * s + stomp); ctx.lineTo(-11 * s, -46 * s + stomp);
    ctx.moveTo(20 * s, -59 * s + stomp); ctx.lineTo(13 * s, -51 * s + stomp);
    ctx.stroke();

    // Hollowed Gothic Arch Chest-Reliquary housing levitating mini-tome & Wing gem
    ctx.fillStyle = "#0b1220";
    ctx.beginPath();
    ctx.moveTo(-10 * s, -36 * s + stomp);
    ctx.lineTo(-10 * s, -55 * s + stomp);
    ctx.quadraticCurveTo(0, -65 * s + stomp, 10 * s, -55 * s + stomp);
    ctx.lineTo(10 * s, -36 * s + stomp);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#7a95b6";
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.stroke();
    const cg = ctx.createRadialGradient(0, -48 * s + stomp, 1, 0, -48 * s + stomp, 14 * s);
    cg.addColorStop(0, wg.color);
    cg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cg;
    ctx.fillRect(-11 * s, -61 * s + stomp, 22 * s, 26 * s);
    const tbob = Math.sin(t * 3.4) * 2 * s;
    ctx.fillStyle = "#f4e1b8";
    ctx.fillRect(-5 * s, -52 * s + stomp + tbob, 10 * s, 8 * s);
    ctx.fillStyle = wg.color;
    ctx.fillRect(-2 * s, -50 * s + stomp + tbob, 4 * s, 4 * s);
    ctx.strokeStyle = "#92abc9";
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(-4 * s, -59 * s + stomp); ctx.lineTo(-4 * s, -36 * s + stomp);
    ctx.moveTo(4 * s, -59 * s + stomp); ctx.lineTo(4 * s, -36 * s + stomp);
    ctx.stroke();

    // Horned cathedral knight stone helm with beveled nasal ridge & furnace eyes
    ctx.fillStyle = "#485e7c";
    ctx.beginPath();
    ctx.moveTo(-9.5 * s, -68 * s + stomp);
    ctx.lineTo(-11 * s, -84 * s + stomp);
    ctx.lineTo(0, -91 * s + stomp);
    ctx.lineTo(11 * s, -84 * s + stomp);
    ctx.lineTo(9.5 * s, -68 * s + stomp);
    ctx.lineTo(0, -64 * s + stomp);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6c87ab";
    ctx.beginPath();
    ctx.moveTo(-9 * s, -82 * s + stomp); ctx.lineTo(-17 * s, -94 * s + stomp); ctx.lineTo(-5 * s, -86 * s + stomp);
    ctx.moveTo(9 * s, -82 * s + stomp); ctx.lineTo(17 * s, -94 * s + stomp); ctx.lineTo(5 * s, -86 * s + stomp);
    ctx.fill();
    ctx.fillStyle = "#090e17";
    ctx.fillRect(-7.5 * s, -80 * s + stomp, 15 * s, 4 * s);
    ctx.fillStyle = "#ffcb70";
    ctx.fillRect(-6 * s, -79 * s + stomp, 4.2 * s, 2.2 * s);
    ctx.fillRect(1.8 * s, -79 * s + stomp, 4.2 * s, 2.2 * s);
    // Vertical stone helm crest ridge
    ctx.fillStyle = "#7a95b8";
    ctx.fillRect(-1 * s, -89 * s + stomp, 2 * s, 22 * s);
  }
}

// ── Role-Communicating Interactive Objects (All 10 Fixtures) ─────────────────
function drawFeatureSprite(ctx, feat, cx, baseY, scale, depth, t) {
  const s = scale;
  const ftype = feat.ftype;
  const solved = feat.state >= 2;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(baseY));

  // Grounded contact shadow on wet flagstones
  ctx.fillStyle = "rgba(4, 7, 13, 0.68)";
  ctx.beginPath();
  ctx.ellipse(0, -1 * s, 26 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (ftype === "guardian") {
    drawGuardian(ctx, feat, s, depth, t);
  } else if (ftype === "wayshrine") {
    // ── WAYSHRINE: Step-Through Swirling Dimensional Portal Archway ──
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.8);

    // Stepped circular compass-rose threshold dais on the cobbles
    ctx.fillStyle = "#24344c";
    ctx.beginPath(); ctx.ellipse(0, -2 * s, 30 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(105, 214, 234, ${0.45 * pulse})`;
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath(); ctx.ellipse(0, -3 * s, 24 * s, 5.5 * s, 0, 0, Math.PI * 2); ctx.stroke();

    // Swirling glowing cyan-indigo teleportation vortex inside the twin-pillar archway!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-16 * s, -4 * s);
    ctx.lineTo(-16 * s, -62 * s);
    ctx.quadraticCurveTo(0, -90 * s, 16 * s, -62 * s);
    ctx.lineTo(16 * s, -4 * s);
    ctx.closePath();
    const pg = ctx.createRadialGradient(0, -44 * s, 2 * s, 0, -44 * s, 36 * s);
    pg.addColorStop(0, "#d4fbff");
    pg.addColorStop(0.28, "#4ecde6");
    pg.addColorStop(0.65, "#19436b");
    pg.addColorStop(1, "#0a172c");
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.clip();

    // Rotating dimensional vortex spirals + distant glimpsed Escher arch silhouette inside portal
    for (let ring = 0; ring < 4; ring++) {
      const rr = (6 + ring * 6.5) * s;
      ctx.strokeStyle = ring % 2 === 0 ? `rgba(180, 248, 255, ${0.62 - ring * 0.12})` : "rgba(105, 214, 234, 0.45)";
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      ctx.ellipse(0, -45 * s, rr * 0.8, rr * 1.35, Math.sin(t * 1.3 + ring) * 0.3, t * 2 + ring, t * 2 + ring + Math.PI * 1.4);
      ctx.stroke();
    }
    // Distant silhouetted inverted staircase glimpsed through the portal!
    ctx.fillStyle = "rgba(8, 18, 36, 0.45)";
    for (let st = 0; st < 4; st++) ctx.fillRect((-10 + st * 5) * s, (-24 - st * 4) * s, 6 * s, 22 * s);
    ctx.restore();

    // Twin carved gothic stone portal pillars & pointed rune arch
    ctx.fillStyle = "#364b69";
    ctx.fillRect(-23 * s, -64 * s, 8 * s, 60 * s);
    ctx.fillRect(15 * s, -64 * s, 8 * s, 60 * s);
    ctx.fillStyle = "#5f7ca3";
    ctx.fillRect(-23 * s, -64 * s, 2.5 * s, 60 * s);
    ctx.fillRect(15 * s, -64 * s, 2.5 * s, 60 * s);
    // Pointed carved arch capstone
    ctx.strokeStyle = "#4d678c";
    ctx.lineWidth = Math.max(2, 6 * s);
    ctx.beginPath();
    ctx.moveTo(-19 * s, -62 * s);
    ctx.quadraticCurveTo(0, -96 * s, 19 * s, -62 * s);
    ctx.stroke();
    ctx.strokeStyle = "#89a8ce";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(-17 * s, -62 * s);
    ctx.quadraticCurveTo(0, -92 * s, 17 * s, -62 * s);
    ctx.stroke();

    // Glowing cyan rune strips inlaid in the pillars & rising teleport sparks!
    ctx.fillStyle = `rgba(135, 238, 255, ${pulse})`;
    for (let ry = 0; ry < 4; ry++) {
      ctx.fillRect(-20 * s, (-54 + ry * 12) * s, 2 * s, 5 * s);
      ctx.fillRect(18 * s, (-54 + ry * 12) * s, 2 * s, 5 * s);
    }
    // Keystone crystal at apex
    ctx.beginPath();
    ctx.moveTo(0, -90 * s); ctx.lineTo(4 * s, -83 * s); ctx.lineTo(0, -76 * s); ctx.lineTo(-4 * s, -83 * s);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const spx = Math.sin(t * 2.2 + i * 1.4) * 14 * s;
      const spy = -8 * s - ((t * 22 + i * 13) % 68) * s;
      ctx.fillStyle = "rgba(182, 248, 255, 0.78)";
      ctx.fillRect(spx, spy, 1.8 * s, 1.8 * s);
    }
  } else if (ftype === "relic") {
    // ── RELIC ALTAR: Fluted Offering Pedestal Cradling a Levitating Illuminated Card ──
    if (solved) {
      // Quiet empty altar after claiming the card
      ctx.fillStyle = "#2b3b52";
      ctx.fillRect(-16 * s, -24 * s, 32 * s, 24 * s);
      ctx.fillStyle = "#485f7e";
      ctx.fillRect(-20 * s, -28 * s, 40 * s, 5 * s);
      ctx.restore();
      return;
    }
    const isGold = feat.rewardTier >= 3;
    const col = isGold ? "#e2b668" : "#69d6ea";
    const glowRgb = isGold ? "226, 182, 104" : "105, 214, 234";
    const bob = Math.sin(t * 2.8) * 4.5 * s;

    // Ascending light pillar signaling an unclaimed offering!
    const beam = ctx.createLinearGradient(0, -90 * s, 0, -28 * s);
    beam.addColorStop(0, `rgba(${glowRgb}, 0)`);
    beam.addColorStop(0.55, `rgba(${glowRgb}, 0.18)`);
    beam.addColorStop(1, `rgba(${glowRgb}, 0.34)`);
    ctx.fillStyle = beam;
    ctx.fillRect(-16 * s, -90 * s, 32 * s, 62 * s);

    // Stepped fluted stone offering altar
    ctx.fillStyle = "#26354c";
    ctx.fillRect(-22 * s, -6 * s, 44 * s, 6 * s);
    ctx.fillStyle = "#344864";
    ctx.fillRect(-16 * s, -30 * s, 32 * s, 24 * s);
    ctx.fillStyle = "#536d90";
    ctx.fillRect(-16 * s, -30 * s, 3 * s, 24 * s);
    ctx.fillRect(-6 * s, -28 * s, 2 * s, 22 * s);
    ctx.fillRect(4 * s, -28 * s, 2 * s, 22 * s);
    // Molded altar table lip
    ctx.fillStyle = "#5a7598";
    ctx.fillRect(-21 * s, -34 * s, 42 * s, 5 * s);

    // Draped velvet altar-cloth runner with gold trim hanging over front
    ctx.fillStyle = isGold ? "#5d242d" : "#1c3650";
    ctx.fillRect(-8 * s, -33 * s, 16 * s, 24 * s);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(-7 * s, -32 * s, 14 * s, 21 * s);

    // Twin flickering votive candles flanking the altar top
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#d9d2be";
      ctx.fillRect((side * 16 - 1.5) * s, -41 * s, 3 * s, 7 * s);
      ctx.fillStyle = "#ffda85";
      ctx.fillRect((side * 16 - 1) * s, (-44 + Math.sin(t * 10 + side)) * s, 2 * s, 3 * s);
    }

    // Levitating Illuminated Grimoire Card Tablet echoing the player's hand cards!
    ctx.save();
    ctx.translate(0, -60 * s + bob);
    ctx.rotate(Math.sin(t * 1.6) * 0.08);
    ctx.fillStyle = isGold ? "#222b42" : "#14263d";
    ctx.fillRect(-11 * s, -15 * s, 22 * s, 30 * s);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.2, 2 * s);
    ctx.strokeRect(-11 * s, -15 * s, 22 * s, 30 * s);
    // Inner illuminated sigil & charge dots on floating card
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -8 * s); ctx.lineTo(5 * s, 0); ctx.lineTo(0, 8 * s); ctx.lineTo(-5 * s, 0);
    ctx.closePath();
    ctx.fill();
    for (let p = 0; p < feat.rewardTier; p++) {
      ctx.fillRect((-4 + p * 3.5) * s, -12 * s, 2 * s, 2 * s);
    }
    ctx.restore();

    // Rising gift sparkles
    ctx.fillStyle = isGold ? "#fff0c2" : "#bff7ff";
    for (let i = 0; i < 5; i++) {
      const sx = Math.sin(t * 2.5 + i * 1.8) * 13 * s;
      const sy = -36 * s - ((t * 18 + i * 11) % 44) * s;
      ctx.fillRect(sx, sy, 1.8 * s, 1.8 * s);
    }
  } else if (ftype === "brazier") {
    // ── BRAZIER: Sculpted Gothic Alchemical Forge Crucible & Sanctuary Hearth ──
    const fl = Math.sin(t * 10) * 3.5 * s;
    const fl2 = Math.cos(t * 13) * 2.5 * s;

    // Warm sanctuary hearth halo on floor and air
    const fg = ctx.createRadialGradient(0, -3 * s, 2 * s, 0, -3 * s, 44 * s);
    fg.addColorStop(0, "rgba(242, 186, 94, 0.34)");
    fg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(0, -3 * s, 44 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();

    const hg = ctx.createRadialGradient(0, -52 * s, 4 * s, 0, -48 * s, 52 * s);
    hg.addColorStop(0, "rgba(246, 202, 114, 0.42)");
    hg.addColorStop(0.5, "rgba(105, 214, 234, 0.16)");
    hg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hg;
    ctx.fillRect(-52 * s, -100 * s, 104 * s, 100 * s);

    // Carved circular stone hearth ring inlaid with healing runes
    ctx.fillStyle = "#223044";
    ctx.beginPath(); ctx.ellipse(0, -2 * s, 26 * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(226, 182, 104, 0.52)";
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath(); ctx.ellipse(0, -2 * s, 21 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.stroke();

    // Heavy fluted stone-and-iron Gothic pedestal & flared claw buttresses
    ctx.fillStyle = "#29374c";
    ctx.beginPath();
    ctx.moveTo(-16 * s, -2 * s);
    ctx.lineTo(-9 * s, -14 * s);
    ctx.lineTo(-7 * s, -30 * s);
    ctx.lineTo(7 * s, -30 * s);
    ctx.lineTo(9 * s, -14 * s);
    ctx.lineTo(16 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#4d6382";
    ctx.fillRect(-6 * s, -29 * s, 2.5 * s, 24 * s);
    ctx.fillStyle = "#8a6b3d";
    ctx.fillRect(-10 * s, -15 * s, 20 * s, 2.5 * s);
    ctx.fillRect(-12 * s, -31 * s, 24 * s, 3 * s);

    // Hammered-bronze crucible basin with glowing coal rim & wrought-iron relief
    ctx.fillStyle = "#242e3d";
    ctx.beginPath();
    ctx.moveTo(-24 * s, -46 * s);
    ctx.lineTo(24 * s, -46 * s);
    ctx.quadraticCurveTo(20 * s, -31 * s, 11 * s, -29 * s);
    ctx.lineTo(-11 * s, -29 * s);
    ctx.quadraticCurveTo(-20 * s, -31 * s, -24 * s, -46 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#b58d50";
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.stroke();
    ctx.fillStyle = "#d4a359";
    ctx.fillRect(-25 * s, -48 * s, 50 * s, 3 * s);
    // Glowing ember coal bed peeking above rim
    ctx.fillStyle = "#d96c3e";
    ctx.beginPath(); ctx.ellipse(0, -47 * s, 18 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();

    // Dynamic multi-tongue alchemical flame (arcane cyan outer mantle + warm golden core!)
    ctx.fillStyle = "rgba(98, 212, 234, 0.88)";
    ctx.beginPath();
    ctx.moveTo(-17 * s, -47 * s);
    ctx.quadraticCurveTo(-18 * s, -64 * s, -10 * s, -72 * s - fl * 0.5);
    ctx.quadraticCurveTo(-6 * s, -62 * s, -2 * s, -87 * s + fl2);
    ctx.quadraticCurveTo(5 * s, -72 * s, 9 * s, -76 * s - fl);
    ctx.quadraticCurveTo(17 * s, -64 * s, 17 * s, -47 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ebb75d";
    ctx.beginPath();
    ctx.moveTo(-12 * s, -47 * s);
    ctx.quadraticCurveTo(-8 * s, -63 * s, 0, -76 * s + fl * 0.6);
    ctx.quadraticCurveTo(9 * s, -62 * s, 12 * s, -47 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#fff6d6";
    ctx.beginPath();
    ctx.moveTo(-6 * s, -47 * s);
    ctx.quadraticCurveTo(-2 * s, -58 * s, 0, -64 * s - fl * 0.35);
    ctx.quadraticCurveTo(3 * s, -57 * s, 6 * s, -47 * s);
    ctx.closePath();
    ctx.fill();

    // Rising golden embers & healing motes
    for (let i = 0; i < 7; i++) {
      const ex = Math.sin(t * 3.1 + i * 1.5) * 15 * s;
      const ey = -50 * s - ((t * 24 + i * 10) % 48) * s;
      ctx.fillStyle = i % 2 === 0 ? "#ffdc85" : "#9af2ff";
      ctx.fillRect(ex, ey, 1.8 * s, 1.8 * s);
    }
  } else if (ftype === "mirror") {
    // ── MIRROR: Ornate Standing Quicksilver Looking-Glass with Dual Reflection ──
    // Scrolled iron-claw feet & ornate pointed gothic silver frame
    ctx.fillStyle = "#364963";
    ctx.fillRect(-23 * s, -5 * s, 9 * s, 5 * s);
    ctx.fillRect(14 * s, -5 * s, 9 * s, 5 * s);
    ctx.fillStyle = "#485f7d";
    ctx.beginPath();
    ctx.moveTo(-21 * s, -3 * s);
    ctx.lineTo(-21 * s, -66 * s);
    ctx.quadraticCurveTo(0, -96 * s, 21 * s, -66 * s);
    ctx.lineTo(21 * s, -3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9ab4d2";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.stroke();

    // Twin opposing crescent moons (waxing silver / waning shadow) crowning the frame!
    ctx.fillStyle = "#d4e8fa";
    ctx.beginPath(); ctx.arc(-6 * s, -88 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#202d42";
    ctx.beginPath(); ctx.arc(-4.2 * s, -88 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cf666a";
    ctx.beginPath(); ctx.arc(6 * s, -88 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#202d42";
    ctx.beginPath(); ctx.arc(4.2 * s, -88 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();

    // Quicksilver glass pane with inverted reflection & split-tone gleam
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-15 * s, -7 * s);
    ctx.lineTo(-15 * s, -63 * s);
    ctx.quadraticCurveTo(0, -86 * s, 15 * s, -63 * s);
    ctx.lineTo(15 * s, -7 * s);
    ctx.closePath();
    const mg = ctx.createLinearGradient(-15 * s, -80 * s, 15 * s, -7 * s);
    mg.addColorStop(0, "#7ea7c8");
    mg.addColorStop(0.42, "#1f3550");
    mg.addColorStop(0.58, "#16243a");
    mg.addColorStop(1, "#6b88ab");
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.clip();

    // Faint upside-down arch & inverted card silhouette reflected in the mercury!
    ctx.strokeStyle = "rgba(194, 232, 252, 0.34)";
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(-11 * s, -76 * s);
    ctx.lineTo(-11 * s, -34 * s);
    ctx.quadraticCurveTo(0, -14 * s, 11 * s, -34 * s);
    ctx.lineTo(11 * s, -76 * s);
    ctx.stroke();

    // Diagonal rolling liquid-mercury gleam
    const sy = -84 * s + ((t * 24) % 82) * s;
    ctx.fillStyle = "rgba(226, 244, 255, 0.34)";
    ctx.beginPath();
    ctx.moveTo(-16 * s, sy); ctx.lineTo(16 * s, sy - 10 * s);
    ctx.lineTo(16 * s, sy - 4 * s); ctx.lineTo(-16 * s, sy + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (ftype === "scales") {
    // ── SCALES: Monumental Judicial Brass Scales (Loaded Pan vs Beckoning Empty Pan!) ──
    const inv = feat.stance === "antithesis";
    const tilt = solved ? 0 : (inv ? -0.26 : 0.22) + Math.sin(t * 2.1) * 0.06;
    const accent = solved ? "#74bd95" : inv ? "#cf666a" : "#e2b668";

    // Tiered stone & brass pedestal
    ctx.fillStyle = "#2b3b52";
    ctx.fillRect(-17 * s, -12 * s, 34 * s, 12 * s);
    ctx.fillStyle = "#485f7f";
    ctx.fillRect(-12 * s, -20 * s, 24 * s, 8 * s);
    // Fluted brass central column & apex fulcrum ring
    ctx.fillStyle = "#9e7c44";
    ctx.fillRect(-3.5 * s, -78 * s, 7 * s, 58 * s);
    ctx.fillStyle = "#d9b066";
    ctx.fillRect(-2.5 * s, -78 * s, 2 * s, 58 * s);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath(); ctx.arc(0, -83 * s, 5 * s, 0, Math.PI * 2); ctx.stroke();

    // Pivoting wrought-brass crossbeam & hanging twin weighing pans
    ctx.save();
    ctx.translate(0, -76 * s);
    ctx.rotate(tilt);
    ctx.fillStyle = inv && !solved ? "#b3585e" : "#cfa55c";
    ctx.fillRect(-28 * s, -2.5 * s, 56 * s, 4.5 * s);
    ctx.fillStyle = "#f2d699";
    ctx.fillRect(-26 * s, -2 * s, 52 * s, 1.2 * s);

    // Left pan (holds glowing anchor stone tome!) & Right pan (empty, glowing expectantly!)
    for (const side of [-1, 1]) {
      const px = side * 24 * s;
      const py = 24 * s;
      ctx.strokeStyle = "#9eb2c9";
      ctx.lineWidth = Math.max(1, s);
      ctx.beginPath();
      ctx.moveTo(px, 2 * s); ctx.lineTo(px - 8 * s, py);
      ctx.moveTo(px, 2 * s); ctx.lineTo(px + 8 * s, py);
      ctx.stroke();
      // Deep curved brass bowl
      ctx.fillStyle = solved ? "#74bd95" : "#c79d52";
      ctx.beginPath();
      ctx.arc(px, py, 10 * s, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      if (side < 0) {
        // Left pan carries the heavy sculpted glowing word-weight!
        ctx.fillStyle = inv ? "#d46c70" : "#69d6ea";
        ctx.fillRect(px - 5 * s, py - 8 * s, 10 * s, 8 * s);
        ctx.strokeStyle = "#f4f9ff";
        ctx.strokeRect(px - 5 * s, py - 8 * s, 10 * s, 8 * s);
      } else if (!solved) {
        // Right pan shimmers gently waiting for your spoken counterweight!
        const pg = ctx.createRadialGradient(px, py - 5 * s, 1, px, py - 5 * s, 11 * s);
        pg.addColorStop(0, `rgba(${inv ? "207,102,106" : "226,182,104"}, ${0.42 + 0.2 * Math.sin(t * 3.5)})`);
        pg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = pg;
        ctx.fillRect(px - 11 * s, py - 16 * s, 22 * s, 18 * s);
      } else {
        ctx.fillStyle = "#74bd95";
        ctx.fillRect(px - 5 * s, py - 7 * s, 10 * s, 7 * s);
      }
    }
    ctx.restore();
  } else if (ftype === "lectern") {
    // ── LECTERN: Winged Cathedral Dual-Folio Stand with Converging Light Arcs ──
    const half = feat.state === 1;
    // Stepped stone dais & carved pedestal
    ctx.fillStyle = "#25344b";
    ctx.fillRect(-20 * s, -8 * s, 40 * s, 8 * s);
    ctx.fillStyle = "#334763";
    ctx.fillRect(-8 * s, -44 * s, 16 * s, 36 * s);
    ctx.fillStyle = "#567093";
    ctx.fillRect(-8 * s, -44 * s, 3 * s, 36 * s);
    // Spread brass eagle/arch support wings beneath the dual reading desks
    ctx.fillStyle = "#a38047";
    ctx.beginPath();
    ctx.moveTo(0, -40 * s); ctx.lineTo(-28 * s, -52 * s); ctx.lineTo(-24 * s, -44 * s);
    ctx.lineTo(0, -34 * s); ctx.lineTo(24 * s, -44 * s); ctx.lineTo(28 * s, -52 * s);
    ctx.closePath();
    ctx.fill();

    // Two distinct angled open illuminated manuscripts (Left & Right!)
    const drawFolio = (ox, glowCol) => {
      ctx.fillStyle = "#4d312a";
      ctx.fillRect((ox - 11) * s, -56 * s, 22 * s, 14 * s);
      ctx.fillStyle = "#e8dfc8";
      ctx.fillRect((ox - 9.5) * s, -59 * s, 9 * s, 13 * s);
      ctx.fillRect((ox + 0.5) * s, -59 * s, 9 * s, 13 * s);
      // Tiny illuminated text lines
      ctx.fillStyle = glowCol;
      ctx.fillRect((ox - 8) * s, -56 * s, 6 * s, 1.5 * s);
      ctx.fillRect((ox + 2) * s, -56 * s, 6 * s, 1.5 * s);
      ctx.fillStyle = "rgba(42, 56, 78, 0.55)";
      ctx.fillRect((ox - 8) * s, -52 * s, 6 * s, 1 * s);
      ctx.fillRect((ox + 2) * s, -52 * s, 6 * s, 1 * s);
    };
    drawFolio(-16, solved ? "#74bd95" : "#69d6ea");
    drawFolio(16, solved ? "#74bd95" : "#e2b668");

    // Converging arcs of light rising from BOTH open books toward the central empty bridge!
    const pulse = 0.55 + 0.35 * Math.sin(t * 3.2);
    ctx.strokeStyle = solved ? "rgba(116, 189, 149, 0.85)" : `rgba(105, 214, 234, ${pulse})`;
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(-16 * s, -60 * s);
    ctx.quadraticCurveTo(-12 * s, -78 * s, 0, -76 * s);
    ctx.stroke();

    ctx.strokeStyle = solved ? "rgba(116, 189, 149, 0.85)" : `rgba(226, 182, 104, ${half ? 0.9 : pulse})`;
    ctx.beginPath();
    ctx.moveTo(16 * s, -60 * s);
    ctx.quadraticCurveTo(12 * s, -78 * s, 0, -76 * s);
    ctx.stroke();

    // Central synthesis focal sigil waiting between the two verses
    ctx.fillStyle = solved ? "#74bd95" : "#eef6ff";
    ctx.beginPath();
    ctx.arc(0, -76 * s, (solved ? 5 : 3.2) * s, 0, Math.PI * 2);
    ctx.fill();
    if (!solved) {
      ctx.strokeStyle = `rgba(226, 182, 104, ${pulse})`;
      ctx.beginPath();
      ctx.arc(0, -76 * s, (7 + Math.sin(t * 4) * 1.5) * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (ftype === "gargoyle") {
    // ── GARGOYLE: Sculpted Brooding Limestone Street-Spirit Perched on Plinth ──
    // Carved gothic plinth with faint inset runes
    ctx.fillStyle = "#2b3a50";
    ctx.fillRect(-16 * s, -32 * s, 32 * s, 32 * s);
    ctx.fillStyle = "#485f7e";
    ctx.fillRect(-19 * s, -36 * s, 38 * s, 5 * s);
    ctx.fillRect(-19 * s, -5 * s, 38 * s, 5 * s);
    ctx.fillStyle = "#5c7699";
    ctx.fillRect(-16 * s, -32 * s, 3 * s, 27 * s);

    // Articulated ribbed stone bat-wings folded high behind crouched shoulders
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#3b4f6b";
      ctx.beginPath();
      ctx.moveTo(dir * 7 * s, -54 * s);
      ctx.lineTo(dir * 29 * s, -82 * s);
      ctx.lineTo(dir * 25 * s, -48 * s);
      ctx.lineTo(dir * 17 * s, -52 * s);
      ctx.lineTo(dir * 12 * s, -39 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#6c87aa";
      ctx.lineWidth = Math.max(1, s);
      ctx.stroke();
    }

    // Hunched muscular limestone torso & clawed talons gripping the plinth ledge
    ctx.fillStyle = "#4c6382";
    ctx.beginPath();
    ctx.ellipse(0, -50 * s, 12 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#647ea1";
    ctx.fillRect(-11 * s, -40 * s, 5 * s, 7 * s);
    ctx.fillRect(6 * s, -40 * s, 5 * s, 7 * s);

    // Horned sculpted draconic/feline stone head
    ctx.fillStyle = "#587194";
    ctx.beginPath();
    ctx.moveTo(-9 * s, -62 * s);
    ctx.lineTo(-10 * s, -75 * s);
    ctx.lineTo(0, -78 * s);
    ctx.lineTo(10 * s, -75 * s);
    ctx.lineTo(9 * s, -62 * s);
    ctx.lineTo(4 * s, -56 * s);
    ctx.lineTo(-4 * s, -56 * s);
    ctx.closePath();
    ctx.fill();
    // Swept stone horns
    ctx.fillStyle = "#7793b8";
    ctx.beginPath();
    ctx.moveTo(-8 * s, -74 * s); ctx.lineTo(-15 * s, -86 * s); ctx.lineTo(-4 * s, -77 * s);
    ctx.moveTo(8 * s, -74 * s); ctx.lineTo(15 * s, -86 * s); ctx.lineTo(4 * s, -77 * s);
    ctx.fill();

    // Expressive blinking luminous eyes + pale whisper-mist curling from its stone jaws!
    const blink = Math.sin(t * 0.9 + feat.gx) > -0.94;
    if (blink) {
      ctx.fillStyle = solved ? "#e2b668" : "#69d6ea";
      ctx.fillRect(-6 * s, -70 * s, 3.8 * s, 2.6 * s);
      ctx.fillRect(2.2 * s, -70 * s, 3.8 * s, 2.6 * s);
    }
    if (!solved) {
      ctx.fillStyle = "rgba(182, 224, 242, 0.35)";
      for (let w = 0; w < 3; w++) {
        const wy = -60 * s - ((t * 10 + w * 7) % 16) * s;
        const wx = Math.sin(t * 2.5 + w) * 6 * s;
        ctx.fillRect(wx, wy, 3 * s, 1.5 * s);
      }
    }
  } else if (ftype === "bookshelf") {
    // ── BOOKSHELF: Towering Arched Gothic Bookcase with Candles, Ladder & Glowing Clue Tome ──
    ctx.fillStyle = "#1b2535";
    ctx.beginPath();
    ctx.moveTo(-25 * s, 0);
    ctx.lineTo(-25 * s, -72 * s);
    ctx.quadraticCurveTo(0, -90 * s, 25 * s, -72 * s);
    ctx.lineTo(25 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#5c7394";
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.stroke();

    // Four crowded dark-oak library shelves packed with varied bindings & scrolls
    const spines = ["#6f3f42", "#3f6356", "#584f73", "#82693e", "#3a5a75", "#7a513e"];
    for (let row = 0; row < 4; row++) {
      const ry = (-68 + row * 16) * s;
      ctx.fillStyle = "#0e1522";
      ctx.fillRect(-20 * s, ry, 40 * s, 13 * s);
      ctx.fillStyle = "#4d3d2f";
      ctx.fillRect(-21 * s, ry + 13 * s, 42 * s, 2.2 * s);
      for (let b = 0; b < 8; b++) {
        const isClueBook = !solved && row === 1 && b === 4;
        const bh = (8.5 + ((b * 3 + row) % 4)) * s;
        const bx = (-19 + b * 4.8) * s;
        if (isClueBook) {
          // Protruding luminous Clue Tome with glowing cyan ribbon bookmark!
          ctx.fillStyle = "#55cae2";
          ctx.fillRect(bx, ry + (13 * s - bh) - 1.5 * s, 4.4 * s, bh + 1.5 * s);
          ctx.fillStyle = "#cff8ff";
          ctx.fillRect(bx + 1.2 * s, ry + 11 * s, 2 * s, 8 * s);
        } else {
          ctx.fillStyle = spines[(row * 5 + b * 3) % spines.length];
          ctx.fillRect(bx, ry + (13 * s - bh), 4 * s, bh);
          ctx.fillStyle = "rgba(226, 182, 104, 0.35)";
          ctx.fillRect(bx, ry + (14.5 * s - bh), 4 * s, 1 * s);
        }
      }
    }

    // Flickering tallow candle perched on top cornice
    const cf = 0.78 + 0.22 * Math.sin(t * 9);
    const cg = ctx.createRadialGradient(-12 * s, -77 * s, 1, -12 * s, -77 * s, 16 * s);
    cg.addColorStop(0, `rgba(242, 198, 108, ${0.42 * cf})`);
    cg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cg;
    ctx.fillRect(-28 * s, -93 * s, 32 * s, 32 * s);
    ctx.fillStyle = "#ddd4be";
    ctx.fillRect(-13.5 * s, -75 * s, 3 * s, 7 * s);
    ctx.fillStyle = "#ffdf8c";
    ctx.fillRect(-13 * s, -79 * s, 2 * s, 4 * s);

    // Leaning wooden library ladder along right flank
    ctx.strokeStyle = "#6e553d";
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(15 * s, -68 * s); ctx.lineTo(22 * s, 0);
    ctx.moveTo(21 * s, -68 * s); ctx.lineTo(28 * s, 0);
    ctx.stroke();
    for (let r = 1; r <= 5; r++) {
      const f = r / 6;
      const rx1 = (15 + 7 * f) * s;
      const ry1 = (-68 + 68 * f) * s;
      ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx1 + 6 * s, ry1); ctx.stroke();
    }

    if (!solved) {
      // Gentle beckoning glint over the clue tome
      const gp = 0.5 + 0.5 * Math.sin(t * 3.5);
      ctx.fillStyle = `rgba(154, 242, 255, ${gp})`;
      ctx.fillRect(1 * s, -48 * s, 2.5 * s, 2.5 * s);
    }
  } else if (ftype === "index_gate") {
    // ── ALTAR OF THE INDEX: Grand Celestial Orrery & Illuminated Master Codex ──
    const bob = Math.sin(t * 2.1) * 4 * s;
    // Vertical alabaster-gold beam from cathedral oculus
    const bm = ctx.createLinearGradient(0, -110 * s, 0, -18 * s);
    bm.addColorStop(0, "rgba(244, 214, 146, 0.34)");
    bm.addColorStop(1, "rgba(244, 214, 146, 0.04)");
    ctx.fillStyle = bm;
    ctx.fillRect(-26 * s, -110 * s, 52 * s, 92 * s);

    // Stepped marble-and-gilded-bronze cathedral dais
    ctx.fillStyle = "#2b3d56";
    ctx.fillRect(-26 * s, -10 * s, 52 * s, 10 * s);
    ctx.fillStyle = "#3f5675";
    ctx.fillRect(-20 * s, -28 * s, 40 * s, 18 * s);
    ctx.fillStyle = "#d9b066";
    ctx.fillRect(-22 * s, -31 * s, 44 * s, 3.5 * s);

    // Colossal counter-rotating gilded celestial armillary sphere
    const cy = -64 * s + bob;
    ctx.strokeStyle = "#e2b668";
    ctx.lineWidth = Math.max(1.2, 2 * s);
    ctx.beginPath(); ctx.arc(0, cy, 27 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#69d6ea";
    ctx.beginPath(); ctx.ellipse(0, cy, 32 * s, 11 * s, t * 0.7, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#f4dfae";
    ctx.beginPath(); ctx.ellipse(0, cy, 32 * s, 11 * s, -t * 0.55 + 0.9, 0, Math.PI * 2); ctx.stroke();

    // Open radiant Master Index Codex hovering at the sphere's heart
    ctx.fillStyle = "#7a5328";
    ctx.fillRect(-16 * s, cy - 8 * s, 32 * s, 18 * s);
    ctx.fillStyle = "#fff1c7";
    ctx.fillRect(-14 * s, cy - 11 * s, 13 * s, 17 * s);
    ctx.fillRect(1 * s, cy - 11 * s, 13 * s, 17 * s);
    ctx.fillStyle = "#69d6ea";
    ctx.fillRect(-11 * s, cy - 6 * s, 7 * s, 2 * s);
    ctx.fillRect(4 * s, cy - 6 * s, 7 * s, 2 * s);
  }

  // Distance fog tint over distant sprites
  if (depth >= 2) {
    ctx.fillStyle = `rgba(7, 11, 18, ${depth === 2 ? 0.22 : depth === 3 ? 0.42 : 0.6})`;
    ctx.fillRect(-38 * s, -108 * s, 76 * s, 112 * s);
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

  // Smoothly decay kinetic & shift transitions
  anim.bob *= 0.78;
  anim.turn *= 0.74;
  anim.shake *= 0.82;
  anim.flash *= 0.86;
  anim.shiftSlide *= 0.88;
  if (anim.bob < 0.02) anim.bob = 0;
  if (Math.abs(anim.turn) < 0.02) anim.turn = 0;
  if (anim.shake < 0.2) anim.shake = 0;
  if (anim.shiftSlide < 0.01) anim.shiftSlide = 0;

  const ctx = vctx;
  ctx.save();
  const sx = (anim.shake ? (Math.random() - 0.5) * anim.shake : 0) + anim.turn * 20;
  const sy = (anim.shake ? (Math.random() - 0.5) * anim.shake * 0.6 : 0) + Math.sin(anim.bob * Math.PI) * 6;
  ctx.translate(Math.round(sx), Math.round(sy));

  drawPiranesiBackdrop(ctx, room, g.facing, t);
  drawCobbleFloor(ctx, room, t);

  const fx = DX[g.facing], fy = DY[g.facing];
  const rx = DX[(g.facing + 1) % 4], ry = DY[(g.facing + 1) % 4];
  const cellAtRel = (lat, dep) => {
    const cx = g.px + fx * dep + rx * lat;
    const cy = g.py + fy * dep + ry * lat;
    const tile = tileAt(room, cx, cy);
    const open = isTileOpen(room, cx, cy);
    const destIdx = exitTarget(room, tile);
    const sealed = destIdx >= 0 && isGateSealed(g, allRooms[destIdx]);
    const feat = feats.find((f) => f.gx === cx && f.gy === cy) ?? null;
    return { cx, cy, tile, open, destIdx, sealed, feat };
  };

  // Back-to-front Eye of the Beholder corridor & courtyard traversal
  for (let d = 5; d >= 0; d--) {
    const box = DEPTH_BOX[d];
    const nextBox = DEPTH_BOX[Math.min(6, d + 1)];
    const w = box[2] - box[0];
    const spriteBaseY = Math.round(box[3] * 0.68 + nextBox[3] * 0.32);

    if (d <= 4) {
      const left = cellAtRel(-1, d);
      const right = cellAtRel(1, d);
      if (!left.open || left.tile >= 5) drawSideWall(ctx, -1, d, left.tile, room, t);
      if (!right.open || right.tile >= 5) drawSideWall(ctx, 1, d, right.tile, room, t);
    }

    if (d >= 1) {
      if (d >= 2) {
        const farL = cellAtRel(-2, d);
        const farR = cellAtRel(2, d);
        if (!farL.open || farL.tile >= 5) {
          drawFrontWall(ctx, box[0] - w * 2, box[1], box[0] - w, box[3], d, farL.tile, room, farL.sealed, g.cluesFound.length, t, farL.cx * 13 + farL.cy * 29);
        }
        if (!farR.open || farR.tile >= 5) {
          drawFrontWall(ctx, box[2] + w, box[1], box[2] + w * 2, box[3], d, farR.tile, room, farR.sealed, g.cluesFound.length, t, farR.cx * 13 + farR.cy * 29);
        }
      }

      const left = cellAtRel(-1, d);
      const right = cellAtRel(1, d);
      const mid = cellAtRel(0, d);
      const sideScale = [1, 1.24, 0.84, 0.56, 0.36, 0.23][d];
      const midScale = [1, 1.44, 0.94, 0.62, 0.4, 0.25][d];
      // True perspective horizontal offset for lat = ±1 tile centers inside the 16:9 viewport
      const latOff = [0, 166, 108, 74, 52, 36][d];

      if (!left.open || left.tile >= 5) {
        drawFrontWall(ctx, box[0] - w, box[1], box[0], box[3], d, left.tile, room, left.sealed, g.cluesFound.length, t, left.cx * 13 + left.cy * 29);
      } else if (left.feat) {
        drawFeatureSprite(ctx, left.feat, VW / 2 - latOff, spriteBaseY, sideScale, d, t);
      }

      if (!right.open || right.tile >= 5) {
        drawFrontWall(ctx, box[2], box[1], box[2] + w, box[3], d, right.tile, room, right.sealed, g.cluesFound.length, t, right.cx * 13 + right.cy * 29);
      } else if (right.feat) {
        drawFeatureSprite(ctx, right.feat, VW / 2 + latOff, spriteBaseY, sideScale, d, t);
      }

      if (!mid.open || mid.tile >= 5) {
        drawFrontWall(ctx, box[0], box[1], box[2], box[3], d, mid.tile, room, mid.sealed, g.cluesFound.length, t, mid.cx * 13 + mid.cy * 29);
      } else if (mid.feat) {
        drawFeatureSprite(ctx, mid.feat, VW / 2, spriteBaseY, midScale, d, t);
      }
    }
  }

  // Living ambient dust motes & warm lantern fireflies drifting gently across the street
  for (const m of MOTES) {
    const mx = (m.x + Math.sin(t * 0.7 + m.ph) * 14 + VW) % VW;
    const my = ((m.y - t * m.vy * 14) % VH + VH) % VH;
    const a = 0.22 + 0.26 * Math.sin(t * 2.4 + m.ph);
    ctx.fillStyle = m.warm ? `rgba(236, 198, 128, ${a})` : `rgba(138, 224, 242, ${a})`;
    ctx.fillRect(Math.round(mx), Math.round(my), 1.5, 1.5);
  }

  // Falling limestone dust during Escher Shifts
  for (let i = anim.dust.length - 1; i >= 0; i--) {
    const p = anim.dust[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.022;
    if (p.life <= 0) { anim.dust.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(182, 204, 228, ${p.life * 0.75})`;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }

  // Cast Word Sigil Burst Animation
  if (anim.cast) {
    anim.cast.t += 0.045;
    const p = anim.cast.t;
    if (p >= 1) {
      anim.cast = null;
    } else {
      const cy = VH - 26 - p * (VH * 0.54);
      const alpha = p < 0.7 ? 1 : (1 - p) / 0.3;
      const col = anim.cast.kind === "anti" ? "#cf666a" : anim.cast.kind === "paradox" ? "#f4dfae" : "#69d6ea";
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      if (anim.cast.kind === "anti" || anim.cast.kind === "paradox") {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + p * 0.6;
          ctx.beginPath();
          ctx.moveTo(VW / 2 + Math.cos(a) * (12 + p * 22), cy + Math.sin(a) * (12 + p * 22));
          ctx.lineTo(VW / 2 + Math.cos(a) * (28 + p * 60), cy + Math.sin(a) * (28 + p * 60));
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(VW / 2, cy, 16 + p * 54, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = "bold 17px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#060a12";
      ctx.fillText(anim.cast.word, VW / 2 + 1, cy + 6);
      ctx.fillStyle = col;
      ctx.fillText(anim.cast.word, VW / 2, cy + 5);
      ctx.restore();
    }
  }

  // Chromatic pulse on spell impact
  if (anim.flash > 0.03) {
    ctx.fillStyle = anim.flashColor;
    ctx.globalAlpha = anim.flash * 0.2;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
  }

  // Atmospheric gothic vignette
  const vg = ctx.createRadialGradient(VW / 2, VH / 2, VW * 0.34, VW / 2, VH / 2, VW * 0.66);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(3, 6, 12, 0.48)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VW, VH);

  ctx.restore();
  requestAnimationFrame(renderViewport);
}

// ── Local 7x7 Sight-Map ──────────────────────────────────────────────────────
function renderMiniMap(st) {
  const canvas = $("mini");
  const ctx = canvas.getContext("2d");
  const room = getRoom(st);
  const feats = getRoomFeatures(st);
  const allRooms = getRooms(st);
  const g = st.game;
  const cell = 23;
  const off = 3;

  ctx.fillStyle = "#070b12";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      const t = tileAt(room, x, y);
      const open = isTileOpen(room, x, y);
      const px = off + x * cell;
      const py = off + y * cell;
      if (t >= 5) {
        const dest = exitTarget(room, t);
        const sealed = dest >= 0 && isGateSealed(g, allRooms[dest]);
        ctx.fillStyle = sealed ? "#534120" : "#1f3c59";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        ctx.strokeStyle = sealed ? "#e2b668" : "#69d6ea";
        ctx.strokeRect(px + 2.5, py + 2.5, cell - 5, cell - 5);
      } else if (!open) {
        ctx.fillStyle = isEscherTile(t) ? "#192a41" : "#121a28";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        if (isEscherTile(t)) {
          ctx.strokeStyle = "rgba(105, 214, 234, 0.42)";
          ctx.strokeRect(px + 3.5, py + 3.5, cell - 7, cell - 7);
        }
      } else {
        ctx.fillStyle = isEscherTile(t) ? "#213650" : "#223045";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      }
    }
  }

  const icons = {
    wayshrine: { c: "#69d6ea", ch: "◇" },
    guardian: { c: "#cf666a", ch: "⚔" },
    scales: { c: "#e2b668", ch: "⚖" },
    lectern: { c: "#9db0dd", ch: "▤" },
    gargoyle: { c: "#74bd95", ch: "◈" },
    brazier: { c: "#e8a85a", ch: "✦" },
    mirror: { c: "#b8d6f0", ch: "◎" },
    bookshelf: { c: "#bfa172", ch: "≡" },
    relic: { c: "#f4dfae", ch: "★" },
    index_gate: { c: "#f4dfae", ch: "☼" },
  };
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of feats) {
    if ((f.ftype === "relic" || f.ftype === "guardian") && f.state >= 2) continue;
    const ic = icons[f.ftype] ?? { c: "#fff", ch: "·" };
    ctx.fillStyle = f.state >= 2 ? "#546782" : ic.c;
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

// ── Decluttered UI Rendering ─────────────────────────────────────────────────
function renderUI() {
  const st = getState();
  const g = st.game;
  const room = getRoom(st);
  const cards = getCards(st);
  const ahead = featureAhead(st);
  const wing = WING_LIST[room.wing] ?? WING_LIST[0];

  // Top bar (district appears ONLY here)
  $("roomName").textContent = roomName(room);
  $("wingDot").style.background = wing.color;
  $("wingDot").style.color = wing.color;
  $("phaseTag").textContent = ROMAN[room.phase];

  // Lucidity
  const pct = Math.max(0, Math.min(100, (100 * g.lucidity) / g.lucidityMax));
  $("lucFill").style.width = `${pct}%`;
  $("lucFill").classList.toggle("low", g.lucidity <= 7);
  $("lucVal").textContent = String(g.lucidity);

  // Shift tension pips
  const pips = $("shiftPips");
  pips.replaceChildren();
  for (let i = 0; i < shiftThreshold; i++) {
    const cls = i < g.shiftTension ? (g.shiftTension >= shiftThreshold - 1 ? "spip hot" : "spip lit") : "spip";
    pips.append(el("i", cls));
  }

  // Echo Chain pill (hidden when 0 to avoid dead clutter)
  const cp = $("chainPill");
  if (g.chain > 0) {
    cp.hidden = false;
    cp.textContent = g.chain >= 2 ? `Echo ×${g.chain}` : "Echo ×1";
    cp.className = "chain-pill" + (g.chain >= 2 ? " paradox" : "");
  } else {
    cp.hidden = true;
  }

  // Minimap cardinal highlights & silent diegetic Astrolabe pull rim
  ["cN", "cE", "cS", "cW"].forEach((cid, i) => $(cid).classList.toggle("facing", g.facing === i));
  const mapBtn = $("btnMap");
  const seal = $("astroSeal");
  mapBtn.classList.remove("warm", "hot", "revealed");
  if (g.indexFound) {
    mapBtn.classList.add("revealed");
    seal.hidden = false;
    seal.className = "mini-seal";
    seal.textContent = INDEX_NAME;
  } else if (g.cluesFound.length > 0) {
    const pull = simBetween(room.anchor.x, g.indexThesis.x);
    if (pull >= 180) {
      mapBtn.classList.add("hot");
      seal.hidden = false;
      seal.className = "mini-seal hot";
      seal.textContent = "Near";
    } else if (pull >= 60) {
      mapBtn.classList.add("warm");
      seal.hidden = false;
      seal.className = "mini-seal";
      seal.textContent = "Warm";
    } else {
      seal.hidden = true;
    }
  } else {
    seal.hidden = true;
  }

  // Compact Clues wax-seal strip
  const seals = $("clueSeals");
  seals.replaceChildren();
  for (let i = 0; i < 3; i++) {
    seals.append(el("i", i < g.cluesFound.length ? "cseal lit" : "cseal"));
  }
  const cCount = $("clueCount");
  cCount.textContent = g.cluesFound.length === 1 ? "1 Clue" : `${g.cluesFound.length} Clues`;
  cCount.classList.toggle("lit", g.cluesFound.length > 0);

  const cStrip = $("clueStrip");
  cStrip.replaceChildren();
  if (g.cluesFound.length > 0) {
    g.cluesFound.slice(-2).reverse().forEach((c) => {
      cStrip.append(el("div", "clue-mini", `“${passage(c.x).t}”`));
    });
  }

  // Unified Inscription Plaque (zero duplicate district name, zero hint/tutorial spam)
  const pHead = $("pHead");
  const pName = $("pName");
  const pHp = $("pHp");
  const pQuote = $("pQuote");
  const tx = g.px + DX[g.facing], ty = g.py + DY[g.facing];
  const tileAhead = tileAt(room, tx, ty);
  const archDest = exitTarget(room, tileAhead);
  const allRooms = getRooms(st);

  pHp.hidden = true;
  pHp.replaceChildren();
  pName.className = "plaque-name";

  const activeFeature = ahead && !((ahead.ftype === "relic" || ahead.ftype === "guardian") && ahead.state >= 2);
  if (activeFeature) {
    pHead.hidden = false;
    const aIdx = ahead.anchor.x;
    if (ahead.ftype === "guardian") {
      pName.textContent = guardianTitle(ahead);
      pName.classList.add("hostile");
      pHp.hidden = false;
      const eff = ahead.stance === "polarity" ? (ahead.state === 0 ? "harmony" : "antithesis") : ahead.stance;
      for (let i = 0; i < ahead.hpMax; i++) {
        pHp.append(el("i", i < ahead.hp ? `hp-pip on ${eff}` : "hp-pip"));
      }
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "wayshrine") {
      pName.textContent = "Wayshrine";
      pName.classList.add("arcane");
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "scales") {
      pName.textContent = ahead.stance === "antithesis" ? "Inverted Scales" : "Scales";
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "lectern") {
      pName.textContent = "Dual Lectern";
      pQuote.textContent = `“${passage(aIdx).t}”  ·  “${passage(ahead.anchor2.x).t}”`;
    } else if (ahead.ftype === "gargoyle") {
      pName.textContent = "Stone Gargoyle";
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "brazier") {
      pName.textContent = ahead.state >= 1 ? "Crucible Brazier (Lit)" : "Crucible Brazier";
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "mirror") {
      pName.textContent = "Quicksilver Mirror";
      pName.classList.add("arcane");
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "bookshelf") {
      pName.textContent = "Stacks";
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "relic") {
      pName.textContent = `Offering Altar · ${tokenOf(aIdx)}`;
      pQuote.textContent = `“${passage(aIdx).t}”`;
    } else if (ahead.ftype === "index_gate") {
      pName.textContent = INDEX_NAME;
      pQuote.textContent = `“${passage(g.indexThesis.x).t}”`;
    }
  } else if (archDest >= 0) {
    const dest = allRooms[archDest];
    const locked = isGateSealed(g, dest);
    const trials = g.guardiansCleared + g.puzzlesSolved;
    pHead.hidden = false;
    pName.textContent = locked ? `Sealed Gate (${g.cluesFound.length}/3 Clues · ${trials}/2 Trials)` : (dest.visited ? `Archway → ${roomName(dest)}` : "Shifting Archway");
    pQuote.textContent = locked ? "Three clues and two mastered trials unbind the iron portcullis." : `“${passage(room.anchor.x).t}”`;
  } else {
    // Open street: show ONLY the street's passage without repeating the room name
    pHead.hidden = true;
    pQuote.textContent = `“${passage(room.anchor.x).t}”`;
  }

  // Terse Chronicle Log (latest 2 lines)
  const chron = $("chronicle");
  chron.replaceChildren();
  logFeed.slice(0, 2).forEach((entry, i) => {
    chron.append(el("p", `log-line ${entry.cls}${i > 0 ? " old" : ""}`, entry.text));
  });

  // Render clean 7-Card Grimoire Hand
  const handEl = $("hand");
  handEl.replaceChildren();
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
    const wingBar = el("i", "c-wing");
    wingBar.style.background = grp.color;
    btn.append(
      head,
      el("div", "c-token", tokenOf(pIdx)),
      el("div", "c-quote", `“${passage(pIdx).t}”`),
      wingBar,
    );
    btn.addEventListener("click", () => {
      btn.classList.add("flash");
      dispatch("speak", { slot: c.slot });
    });
    handEl.append(btn);
  });

  renderMiniMap(st);
}

// ── Modals: Astrolabe / Index Map, Clue Grimoire, Run End ────────────────────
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
    unlocked ? INDEX_NAME : "Astrolabe",
    (body) => {
      if (isReveal) {
        const stats = el("div", "stat-row");
        stats.append(
          el("span", "stat-chip", `Steps ${g.steps}`),
          el("span", "stat-chip", `Words ${g.wordsSpoken}`),
          el("span", "stat-chip", `Shifts ${g.shiftCount}`),
          el("span", "stat-chip", `Clues ${g.cluesFound.length}`),
        );
        body.append(stats);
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

        c.fillStyle = "#060a12";
        c.fillRect(0, 0, W, H);

        c.globalAlpha = unlocked ? 0.55 : 0.16;
        for (let i = 0; i < packed.passages.length; i++) {
          const [x, y] = pt(i);
          c.fillStyle = groupOf(i).color;
          c.fillRect(x - 1, y - 1, 2, 2);
        }
        c.globalAlpha = 1;

        if (unlocked) {
          for (const r of rooms) {
            const [x1, y1] = pt(r.anchor.x);
            for (const nxt of [r.nExit, r.eExit]) {
              if (nxt < 0) continue;
              const target = rooms[nxt];
              const [x2, y2] = pt(target.anchor.x);
              c.save();
              if (nxt === r.eExit) {
                c.strokeStyle = "rgba(105, 214, 234, 0.34)";
                c.setLineDash([4, 4]);
              } else {
                c.strokeStyle = "rgba(135, 161, 190, 0.34)";
              }
              c.lineWidth = 1.2;
              c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
              c.restore();
            }
          }
          const [ix, iy] = pt(g.indexThesis.x);
          c.strokeStyle = "rgba(226, 182, 104, 0.42)";
          c.lineWidth = 1;
          for (const cl of g.cluesFound) {
            const [cx, cy] = pt(cl.x);
            c.beginPath(); c.moveTo(cx, cy); c.lineTo(ix, iy); c.stroke();
            c.fillStyle = "#e2b668";
            c.fillRect(cx - 2, cy - 2, 4, 4);
          }
        }

        if (g.roomTrail.length > 1) {
          c.strokeStyle = "#e2b668";
          c.lineWidth = 2;
          c.beginPath();
          g.roomTrail.forEach((ri, idx) => {
            const [x, y] = pt(rooms[ri].anchor.x);
            if (idx === 0) c.moveTo(x, y); else c.lineTo(x, y);
          });
          c.stroke();
        }

        const nodes = [];
        for (const r of rooms) {
          if (!unlocked && !r.visited) continue;
          const [x, y] = pt(r.anchor.x);
          nodes.push({ r, x, y });
          const col = r.indexRoom ? "#f4dfae" : WING_LIST[r.wing].color;
          c.fillStyle = "#080d16";
          c.strokeStyle = r.idx === modalRoomSelected ? "#ffffff" : col;
          c.lineWidth = r.indexRoom ? 2.5 : 1.6;
          c.beginPath();
          c.arc(x, y, r.indexRoom ? 9 : 6, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (r.idx === g.roomIdx) {
            c.strokeStyle = "#69d6ea";
            c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.stroke();
          }
          c.fillStyle = r.indexRoom ? "#f4dfae" : "#d8e3ef";
          c.font = `${r.indexRoom ? "bold 11px" : "10px"} monospace`;
          c.textAlign = "center";
          c.fillText(r.indexRoom ? INDEX_NAME : `R${r.idx}`, x, y - 10);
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
        const left = el("div");
        left.append(el("strong", "", roomName(r)), ` (${w.label}) — “${passage(r.anchor.x).t}”`);
        info.replaceChildren(left, el("div", "", sourceOf(r.anchor.x).title));
      };
      requestAnimationFrame(() => { drawMap(); updateInfo(); });
    },
    unlocked
      ? [
          { label: "Continue", onClick: closeModal },
          { label: "New Run", glow: true, onClick: () => { closeModal(); startNewSeed(); } },
        ]
      : [],
  );
}

function openCluesModal() {
  const st = getState();
  const g = st.game;
  openModal(`Clues (${g.cluesFound.length})`, (body) => {
    if (g.cluesFound.length === 0) {
      body.append(el("p", "", "No clues recorded yet."));
      return;
    }
    const ul = el("ul", "clue-list");
    for (const c of g.cluesFound) {
      const li = el("li");
      li.append(el("span", "qt", `“${passage(c.x).t}”`), el("span", "bk", `${tokenOf(c.x)} · ${sourceOf(c.x).title}`));
      ul.append(li);
    }
    body.append(ul);
  }, []);
}

function openEndModal(outcome) {
  openModal(
    outcome.result === "win" ? "Expedition Complete" : "Lost in the Stacks",
    (body) => {
      body.append(el("p", "", outcome.result === "win"
        ? "The Escher veil parted and The Index lay open."
        : "Lucidity dissolved into the whispering stone."));
      const stats = el("div", "stat-row");
      stats.append(
        el("span", "stat-chip", `Steps ${outcome.steps ?? 0}`),
        el("span", "stat-chip", `Words ${outcome.words ?? 0}`),
        el("span", "stat-chip", `Clues ${outcome.clues ?? 0}`),
      );
      body.append(stats);
    },
    [
      { label: "Retry", onClick: () => { closeModal(); startSeed(seedName); } },
      { label: "New Run", glow: true, onClick: () => { closeModal(); startNewSeed(); } },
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
  $("btnNew").addEventListener("click", startNewSeed);
  $("vpFrame").addEventListener("click", () => dispatch("examine"));
  $("btnSound").addEventListener("click", () => {
    const on = audio.toggle();
    $("btnSound").classList.toggle("muted", !on);
    $("sndWaves").hidden = !on;
    $("sndSlash").hidden = on;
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
    else if (k >= "1" && k <= "7") { e.preventDefault(); dispatch("speak", { slot: Number(k) - 1 }); }
  });

  const hashSeed = (/^#seed-([a-z0-9-]{1,24})$/i.exec(location.hash) || [])[1];
  startSeed(hashSeed ? hashSeed.toUpperCase() : "ARCH1");
  requestAnimationFrame(renderViewport);
}

boot();
