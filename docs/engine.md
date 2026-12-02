# Engine Reference

The `engine/` directory implements the generic embedding-surface engine. It
contains no game-specific code: every included game (`projects/throughline/`
and `projects/library-district/`) is a configuration and ruleset extension
plugged into these modules.

## Pipeline: Corpus → Embeddings → Surface

### Corpus ([`engine/corpus.mjs`](../engine/corpus.mjs))

`readSources(sources, { cacheDir, baseDir })` reads a project's `corpus.sources`
in order:

- `{ gutenberg: <id>, ... }` — downloads from Project Gutenberg once, caches
  under `.cache/books/pg<id>.txt`, and strips the Project Gutenberg header and
  license boilerplate (`stripGutenberg`).
- `{ file: <path>, ... }` — reads a UTF-8 file relative to the project
  directory.

Additional keys on each source entry (such as `title`, `author`, `group`) are
preserved in `surface.json` for display and ruleset grouping.

`cutPassages(texts, options)` splits texts into clause-sized passages and
selects up to `perSource` passages per source with a deterministic seeded
shuffle (`mulberry32`):

| Option | Default | Meaning |
|---|---|---|
| `minWords`, `maxWords` | `5`, `12` | Word-count bounds per passage. |
| `minContentWords` | `3` | Minimum distinct non-stop words (`> 3` chars). |
| `perSource` | `340` | Maximum passages kept from each source. |
| `seed` | `1` | Deterministic PRNG seed for shuffling candidates. |
| `allowNames` | `false` | Drops passages containing proper names unless `true`. |
| `tokens` | `false` | When `true`, attaches a short IDF-scored sigil token (`p.k`) to every passage (used by `crawler` cards and clues). |
| `boost` | `null` | Optional word list that prioritizes matching candidates before slicing `perSource` and favors those words as sigil tokens. |
| `avoid` | `null` | Optional word list; any candidate containing an avoided word is dropped. |

### Embeddings ([`engine/embed.mjs`](../engine/embed.mjs))

`embedder(config)` returns `{ id, embed(texts) }` for one of two providers:

- **`minilm`** (default) — runs `Xenova/all-MiniLM-L6-v2` locally via
  `@xenova/transformers` with mean pooling and normalization. Accepts optional
  `model`, `batch` (default `64`), and `dim` (default `0`). When `dim > 0` and
  smaller than the raw vector size, projects onto the top `dim` mean-centered
  principal components (`reducePca`) and re-normalizes (for example, The Library
  District uses `dim: 72` to keep its embedded surface compact).
- **`hashing`** — deterministic word hashing (`dim` default `64`). Requires no
  model download or network; used by `test/engine/` and offline pipeline checks.

### Surface ([`engine/surface.mjs`](../engine/surface.mjs))

`packSurface({ sources, passages, vectors, embeddings })` writes `surface.json`
(`SURFACE_FORMAT = 1`):

```json
{
  "format": 1,
  "embeddings": "minilm:Xenova/all-MiniLM-L6-v2:72",
  "sources": [{ "title": "...", "author": "...", "group": "..." }],
  "passages": [{ "t": "passage text", "s": 0, "k": "optional token" }],
  "dim": 72,
  "vectors": "<base64 of n * dim Int8 bytes>",
  "xy": [512, 418, "..."]
}
```

- `vectors` are peak-normalized and quantized to signed 8-bit integers.
- `xy` is a 2D PCA projection scaled to `0..1000` per axis for interface maps.
- `openSurface(packed)` decodes `vectors` into an `Int8Array` and precomputes
  per-passage `norms` (`Float32Array`) and passage count `n`.

## Core Integration

### Space host ([`engine/host.mjs`](../engine/host.mjs))

`surfaceMap(surface, ruleset, id)` creates a `format: 2` `core` map document of
dimensions `surface.n × 1`, where cell `(i, 0)` carries `{ source: passages[i].s }`.

`surfaceHost(surface)` returns a `core` host factory implementing the six
spatial queries from cosine similarity:

- `distance(a, b)` — `Math.round((1 - clamp(cosine, -1, 1)) * 1000)`, ranging
  from `0` (identical) through `1000` (orthogonal) to `2000` (`MAX_DISTANCE`,
  opposite). Rulesets compute signed similarity as `1000 - distance(a, b)`.
- `cellsWithin(c, r)` — every unblocked cell within distance `r` of `c`, in row
  order.
- `neighbors(c)` — the nearest unblocked cells to `c` (up to `map.adjacency`),
  sorted in row order.
- `inBounds(c)` — `true` when `c` is on the `n × 1` strip and not in
  `map.blocksMove`.
- `lineOfSight(a, b)` — always `true`.
- `cellAt(c)` — returns the cell's layer values (such as `source`).

### Runtime ([`engine/game.mjs`](../engine/game.mjs))

`openGame({ kit, base, extensions, scenario, scenarios, behaviors, surface })`
compiles the ruleset and behaviors with `core`, loads every scenario against the
surface host, and returns:

- `registry`, `scenario`, `scenarios` (by id), `behaviors`, `surface`
- `loadScenario(doc)` — loads an additional scenario document against the same
  compiled registry and surface host.
- `table(name)` — evaluates `tables.<name>` against the compiled ruleset.
- `start(seed, picks)` — convenience session wrapper for `hand` games (`view()`,
  `play(slot)`).
- `openMatch(seed, scenarioId)` — generic runner for any `core` ruleset,
  exposing `match`, `seed`, `history`, `decision()`, `state()`, and
  `act(intent, params)`.

`engine/game.mjs` imports nothing from Node so it runs unchanged in both Node
and browser bundles.

### Vendoring `core` ([`engine/vendor.mjs`](../engine/vendor.mjs))

`rpg-core` is installed from git at a pinned commit in `package.json`. On
`npm install`, `postinstall` runs `engine/vendor.mjs` to bundle three files into
`engine/vendor/` (gitignored):

- `engine/vendor/core.mjs` — full `core` bundle used in Node (build validation,
  simulator, analysis, tests).
- `engine/vendor/core.browser.mjs` — `core` with `ajv` stubbed out so strict
  browser CSP hosts (which forbid `new Function` / `eval`) can run it. Every
  document shipped to the browser is validated first with full `core` in Node.
- `engine/vendor/kit.json` — `core`'s pattern kit (`kit/patterns.yaml`) parsed
  to JSON.

## Project Loader & Single-File Bundler

### Project loader ([`engine/project.mjs`](../engine/project.mjs))

`loadProject(dir)` reads `project.mjs` (default export) and loads:

- `rules.base` — base ruleset directory name under `engine/rulesets/` (default
  `"hand"`).
- `rules.extensions` — array of YAML extension paths relative to the project
  directory.
- `rules.scenario` — default scenario YAML (default `"scenario.yaml"`).
- `rules.scenarios` — optional explicit list of scenario files; otherwise every
  `*.yaml` under `scenarios/` if that directory exists.
- `rules.behaviors` — optional explicit list of behavior set files; otherwise
  every `*.yaml` under `behaviors/` if that directory exists.

`openProject(dir)` loads the project and its committed `surface.json`, returning
`{ project, game }`.

### Bundler ([`engine/build.mjs`](../engine/build.mjs))

`buildProject(dir, { pageOnly })`:

1. Builds `surface.json` via `buildSurface` (or reads the existing
   `surface.json` when `--page` / `pageOnly: true` is passed).
2. Compiles and loads the project through `openGame` using full `core` so any
   schema, type, or ruleset error fails at build time.
3. Bundles `engine/interface/<template>.js` (`config.interface.template`,
   default `"hand"`) with `esbuild`, redirecting `vendor/core.mjs` to
   `vendor/core.browser.mjs`.
4. Injects `<title>`, optional font stylesheet (`interface.fonts`), CSS custom
   properties (`interface.theme`), `window.SDC = { id, interface, docs, surface }`,
   and the app bundle into `engine/interface/<template>.html`.
5. When `config.compress` is `true` (as in `projects/library-district`),
   minifies the HTML/CSS shell and embeds both `window.SDC` and the JS bundle
   as base64 `deflate-raw` payloads unpacked at boot with the browser's native
   `DecompressionStream("deflate-raw")`.
6. Writes `<project>/index.html` and a shell-less copy to `.cache/<id>.html`.

## Project Configuration Shape

```js
export default {
  id: "my-game",
  compress: false, // true enables deflate-raw self-extracting HTML

  corpus: {
    sources: [
      { gutenberg: 55, title: "...", author: "...", group: "fantasy" },
      // or { file: "corpus/book.txt", title: "...", group: "arcana" }
    ],
    passages: {
      minWords: 5,
      maxWords: 12,
      perSource: 340,
      seed: 1,
      tokens: false,
      boost: [],
      avoid: [],
    },
  },

  embeddings: { provider: "minilm", dim: 0 }, // or { provider: "hashing", dim: 64 }

  rules: {
    base: "hand", // "hand" or "crawler"
    extensions: ["ruleset.yaml"],
    scenario: "scenario.yaml",
    // scenarios: [...],  // optional; auto-loads scenarios/*.yaml if present
    // behaviors: [...],  // optional; auto-loads behaviors/*.yaml if present
  },

  interface: {
    template: "hand", // "hand" or "crawler"
    title: "My Game",
    fonts: "",
    theme: {},
    groups: {},
    copy: {}, // hand template strings; crawler uses districts & indexName
  },
};
```
