// Embedding providers: turn passages into vectors. A project names one in
// its config (`embeddings: { provider: "minilm" }`).
//
//   minilm   all-MiniLM-L6-v2, run locally through transformers.js. Real
//            semantic signal. Downloads the model (about 90 MB) on first use.
//   hashing  Word hashing. No model and no download, instant and
//            deterministic, but it only knows shared words, not meaning.
//            For tests and for trying the pipeline offline.
import { hashText } from "./random.mjs";

const providers = {
  minilm: ({ model = "Xenova/all-MiniLM-L6-v2", batch = 64, dim = 0 } = {}) => ({
    id: dim ? `minilm:${model}:${dim}` : `minilm:${model}`,
    async embed(texts) {
      const { pipeline } = await import("@xenova/transformers");
      const extractor = await pipeline("feature-extraction", model);
      const out = [];
      for (let i = 0; i < texts.length; i += batch) {
        const result = await extractor(texts.slice(i, i + batch), { pooling: "mean", normalize: true });
        out.push(...result.tolist());
      }
      return dim > 0 && dim < out[0].length ? reducePca(out, dim) : out;
    },
  }),

  hashing: ({ dim = 64 } = {}) => ({
    id: `hashing:${dim}`,
    async embed(texts) {
      return texts.map((text) => {
        const v = new Array(dim).fill(0);
        for (const word of text.toLowerCase().match(/[a-z']+/g) ?? []) {
          const h = hashText(word);
          v[h % dim] += h & 0x10000 ? 1 : -1;
        }
        const norm = Math.hypot(...v) || 1;
        return v.map((x) => x / norm);
      });
    },
  }),
};

/** The provider a config names: `{ id, embed(texts) -> number[][] }`. */
export function embedder({ provider = "minilm", ...options } = {}) {
  const make = providers[provider];
  if (!make) {
    throw new Error(`embeddings: unknown provider "${provider}" (have: ${Object.keys(providers).join(", ")})`);
  }
  return make(options);
}

// Projects vectors onto their top `k` principal components (centered, then
// re-normalised) so semantic surfaces stay compact without losing meaning.
function reducePca(vectors, k) {
  const n = vectors.length;
  const d = vectors[0].length;
  const mean = new Float64Array(d);
  for (const v of vectors) for (let i = 0; i < d; i++) mean[i] += v[i] / n;
  const rows = vectors.map((v) => Float64Array.from(v, (x, i) => x - mean[i]));
  const axes = [];
  for (let c = 0; c < k; c++) {
    let axis = Float64Array.from({ length: d }, (_, i) => Math.sin(i * 12.9898 + c * 78.233));
    for (let iter = 0; iter < 24; iter++) {
      const next = new Float64Array(d);
      for (const row of rows) {
        let dot = 0;
        for (let i = 0; i < d; i++) dot += row[i] * axis[i];
        for (let i = 0; i < d; i++) next[i] += dot * row[i];
      }
      for (const prev of axes) {
        let dot = 0;
        for (let i = 0; i < d; i++) dot += next[i] * prev[i];
        for (let i = 0; i < d; i++) next[i] -= dot * prev[i];
      }
      let norm = 0;
      for (let i = 0; i < d; i++) norm += next[i] * next[i];
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < d; i++) next[i] /= norm;
      axis = next;
    }
    axes.push(axis);
  }
  return rows.map((row) => {
    const p = axes.map((a) => {
      let s = 0;
      for (let i = 0; i < d; i++) s += row[i] * a[i];
      return s;
    });
    const norm = Math.hypot(...p) || 1;
    return p.map((x) => x / norm);
  });
}
