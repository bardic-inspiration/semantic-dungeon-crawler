// Corpus: fetches a project's source texts and cuts them into passages.
//
// A source is `{ gutenberg: <id> }` (downloaded once and cached) or
// `{ file: <path> }`, plus whatever the project wants to show about it
// (`title`, `author`, `group`). A passage is a clause-sized run of words.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { mulberry32 } from "./random.mjs";

export const PASSAGE_DEFAULTS = {
  minWords: 5,
  maxWords: 12,
  // Words that carry meaning, at least this many different ones per passage.
  minContentWords: 3,
  // Passages kept per source, chosen at random with `seed`.
  perSource: 340,
  seed: 1,
  // Proper names make matching passages a spelling exercise, so by default a
  // passage that contains one is left out.
  allowNames: false,
};

const STOP = new Set(
  `a about above after again against all am an and any are as at be because been before being below
  between both but by can could did do does doing down during each few for from further had has have
  having he her here hers herself him himself his how i if in into is it its itself just me more most
  my myself no nor not now of off on once only or other our ours ourselves out over own same she should
  so some such than that the their theirs them themselves then there these they this those through to
  too under until up upon very was we were what when where which while who whom why will with would you
  your yours yourself yourselves said say says one two much many may might must shall yet also ever
  never thus still even well quite rather though although indeed however therefore came come went go
  made make know knew thought think seemed seem like little great good long time way thing things
  nothing something anything everything`.split(/\s+/),
);

/** The text of each source, in order. Downloads are cached under `cacheDir`. */
export async function readSources(sources, { cacheDir, baseDir = "." }) {
  const texts = [];
  for (const source of sources) {
    if (source.gutenberg !== undefined) {
      texts.push(stripGutenberg(await fetchGutenberg(source.gutenberg, cacheDir)));
    } else if (source.file !== undefined) {
      texts.push(await readFile(resolve(baseDir, source.file), "utf8"));
    } else {
      throw new Error(`corpus: a source needs "gutenberg" or "file": ${JSON.stringify(source)}`);
    }
  }
  return texts;
}

async function fetchGutenberg(id, cacheDir) {
  const path = join(cacheDir, "books", `pg${id}.txt`);
  if (existsSync(path)) return readFile(path, "utf8");
  const res = await fetch(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`);
  if (!res.ok) throw new Error(`corpus: Project Gutenberg book ${id}: HTTP ${res.status}`);
  const text = await res.text();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  return text;
}

/** The body of a Project Gutenberg text, without its header and licence. */
export function stripGutenberg(text) {
  const start = text.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/);
  const end = text.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/);
  if (start < 0 || end < 0) throw new Error("corpus: Project Gutenberg markers not found");
  return text.slice(text.indexOf("\n", start) + 1, end);
}

function fragments(text) {
  const flat = text
    .replace(/\r/g, "")
    .replace(/[“”"_*\[\]()]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ");
  return flat
    .split(/(?<=[.!?])\s+|\s*[;:]\s*|\s*—+\s*|\s*--+\s*/)
    .map((f) => f.replace(/^[\s,'-]+|[\s,.!?'-]+$/g, ""))
    .filter(Boolean);
}

function toPassage(fragment, lowerVocab, options) {
  if (!/^[A-Za-z][A-Za-z ,'-]*$/.test(fragment)) return null;
  const words = fragment.split(" ");
  if (words.length < options.minWords || words.length > options.maxWords) return null;
  const first = words[0];
  if (/^[A-Z]{2,}/.test(first)) return null;
  if (!options.allowNames) {
    for (let i = 1; i < words.length; i++) {
      if (/^[A-Z]/.test(words[i]) && !/^I('|$)/.test(words[i])) return null;
    }
    // A capitalised first word is a name unless the corpus also uses it in lower case.
    if (/^[A-Z]/.test(first) && !/^I('|$)/.test(first)) {
      if (!lowerVocab.has(first.toLowerCase().replace(/[^a-z]/g, ""))) return null;
      words[0] = first[0].toLowerCase() + first.slice(1);
    }
  }
  const content = words
    .map((w) => w.toLowerCase().replace(/[^a-z]/g, ""))
    .filter((w) => w.length > 3 && !STOP.has(w));
  if (new Set(content).size < options.minContentWords) return null;
  return words.join(" ");
}

/**
 * Cuts each text into passages and keeps up to `perSource` of each, chosen
 * with a seeded shuffle. Returns `[{ t: text, s: source index }]`. The same
 * texts and options always give the same passages.
 */
export function cutPassages(texts, options = {}) {
  const opts = { ...PASSAGE_DEFAULTS, ...options };
  const lowerVocab = new Set();
  for (const text of texts) for (const w of text.match(/\b[a-z]+\b/g) ?? []) lowerVocab.add(w);
  const rand = mulberry32(opts.seed);
  const seen = new Set();
  const passages = [];
  const counts = [];
  const boost = opts.boost ? new Set(opts.boost.map((w) => w.toLowerCase())) : null;
  const avoid = opts.avoid ? new Set(opts.avoid.map((w) => w.toLowerCase())) : null;
  texts.forEach((text, s) => {
    const pool = [];
    for (const fragment of fragments(text)) {
      const t = toPassage(fragment, lowerVocab, opts);
      if (t && !seen.has(t.toLowerCase())) {
        if (avoid) {
          const words = t.toLowerCase().match(/[a-z']+/g) ?? [];
          if (words.some((w) => avoid.has(w))) continue;
        }
        seen.add(t.toLowerCase());
        pool.push(t);
      }
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    if (boost) {
      pool.sort((a, b) => {
        const score = (line) => {
          let hits = 0;
          for (const w of line.toLowerCase().match(/[a-z]+/g) ?? []) if (boost.has(w)) hits++;
          return hits;
        };
        return score(b) - score(a);
      });
    }
    const kept = pool.slice(0, opts.perSource);
    counts.push({ candidates: pool.length, kept: kept.length });
    for (const t of kept) passages.push({ t, s });
  });
  if (opts.tokens) attachTokens(passages, boost);
  return { passages, counts };
}

const TOKEN_SKIP = new Set(
  `cannot without within wherein whereby whereof thereof thereon therein hitherto nevertheless
  notwithstanding whatsoever whosoever themselves ourselves yourselves another others certain
  different several various particular general ordinary common simple single double triple
  first second third fourth fifth hundred thousand million almost already always sometimes
  often seldom perhaps surely truly indeed really merely simply scarcely hardly barely
  nearly wholly partly fully utterly entirely altogether somewhat rather enough quite
  little small large great huge vast wide broad narrow short tall high deep near close
  farther further beyond behind beside beneath below above across along around among
  toward towards through throughout against between before after since until while
  during although though because unless whether either neither every everyone someone
  anyone noone nobody somebody anybody everything something anything nothing being
  become became becoming seem seemed seems appear appeared appears look looked looks
  looking seen saw seeing hear heard hearing feel felt feeling find found finding
  give gave given giving take took taken taking tell told telling speak spoke spoken
  called calling bring brought keep kept hold held leave left stand stood stood
  turn turned turned move moved begin began begun start started stop stopped
  bring brought carry carried follow followed remain remained stay stayed
  shall should would could might must need dare ought used having doing going
  coming making saying knowing thinking wanting trying getting putting letting
  seeing hearing feeling seem mean meant means means meant believe believed
  suppose supposed understand understood remember remembered forget forgot
  answer answered asked question replied cried exclaimed whispered murmured
  present past future moment instant minute hour morning evening afternoon
  today tomorrow yesterday year years month months week weeks day days
  place places part parts side sides kind kinds sort sorts form forms
  manner matter case fact point order state condition nature reason cause
  effect sense course power force means right left front back middle center
  whole half rest piece number amount measure degree extent level scale
  people person human creature being beings woman women man men child children
  father mother brother sister friend friends fellow master servant lady lord
  world earth life death mind soul spirit heart head hand hands eyes face voice
  word words name names book books page pages line lines story tale chapter
  shalt wilt doth hath thee thou thine hast wert proved aimed dirty saying
  taking making coming going having knowing thinking feeling looking seeming
  tried kept held left stood turned moved began started stopped brought carried
  followed remained stayed wished hoped feared loved hated liked wanted needed
  spoke heard felt found gave took told asked answered cried replied called
  used able true false good evil best worst better worse full empty open shut
  near distant strange standing difference hasty covered agreed lost fetched
  support thanked nicknames organisms phenomena principle produced relating`.split(/\s+/),
);

function attachTokens(passages, boost = null) {
  // Document frequency across all kept passages.
  const df = new Map();
  const wordsPer = passages.map((p) => {
    const raw = p.t.toLowerCase().match(/[a-z']+/g) ?? [];
    const seen = new Set();
    const list = [];
    for (const w of raw) {
      const clean = w.replace(/^'+|'+$/g, "");
      if (clean.length < 4 || STOP.has(clean) || clean.includes("'")) continue;
      list.push(clean);
      if (!seen.has(clean)) {
        seen.add(clean);
        df.set(clean, (df.get(clean) ?? 0) + 1);
      }
    }
    return list;
  });
  const total = Math.max(1, passages.length);
  const used = new Map();
  passages.forEach((p, idx) => {
    const candidates = [...new Set(wordsPer[idx])];
    // Score by IDF, mild preference for vivid non-generic words & medium length (5-11 chars).
    const scored = candidates.map((w) => {
      const idf = Math.log((total + 1) / ((df.get(w) ?? 1) + 1));
      const skipPenalty = TOKEN_SKIP.has(w) ? -2.2 : 0;
      const repeatPenalty = (used.get(w) ?? 0) * -0.9;
      const lenBonus = w.length >= 5 && w.length <= 10 ? 0.35 : 0;
      const boostBonus = boost && boost.has(w) ? 1.25 : 0;
      // Avoid raw -ly adverbs or -ing gerunds when stronger nouns exist
      const suffixPenalty = /(?:ingly|ness|ment|tion|able|ible|less)$/.test(w) ? -0.35 : /ly$/.test(w) ? -0.8 : 0;
      return { w, score: idf + skipPenalty + repeatPenalty + lenBonus + boostBonus + suffixPenalty };
    });
    scored.sort((a, b) => b.score - a.score);
    let token = scored[0]?.w ?? "cipher";
    // If primary token is already used once, combine with a distinct second word into a crisp 2-word sigil.
    if ((used.get(token) ?? 0) > 0 && scored[1] && scored[1].w !== token) {
      // Preserve passage word order for natural phrasing (e.g. "iron bridge", "glass tower").
      const i0 = wordsPer[idx].indexOf(token);
      const i1 = wordsPer[idx].indexOf(scored[1].w);
      token = i0 < i1 ? `${token} ${scored[1].w}` : `${scored[1].w} ${token}`;
    }
    used.set(token, (used.get(token) ?? 0) + 1);
    p.k = token;
  });
}
