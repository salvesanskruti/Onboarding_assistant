/**
 * Semantic (embedding) search over the company docs, with a keyword fallback.
 * Uses Google's free Gemini embedding API; vectors are cached in data/embeddings.json
 * and only re-computed when a doc changes. If there is no GEMINI_API_KEY, or the
 * API fails, everything falls back to the existing keyword retrieval.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { loadDocs, retrieveDocs } = require("./retrieval");

const FILE = path.join(__dirname, "..", "data", "embeddings.json");
const MODEL = process.env.EMBED_MODEL || "gemini-embedding-001";
const DIM = 768;
// Cosine similarity needed to count a doc as "relevant". Tune it if answers feel too loose/strict.
const MIN_SCORE = Number(process.env.EMBED_MIN_SCORE || 0.65);

const enabled = () => !!process.env.GEMINI_API_KEY && process.env.EMBEDDINGS !== "off";

const unit = (v) => { const n = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1; return v.map((x) => x / n); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

async function embed(texts, taskType) {
  const out = [];
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:batchEmbedContents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        requests: batch.map((t) => ({
          model: `models/${MODEL}`, content: { parts: [{ text: t.slice(0, 6000) }] }, taskType, outputDimensionality: DIM,
        })),
      }),
    });
    if (!res.ok) throw new Error(`Embedding API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    out.push(...data.embeddings.map((e) => unit(e.values)));
  }
  return out;
}

// ~900-char chunks split on paragraph boundaries
function chunk(text) {
  const parts = text.split(/\n{2,}/).flatMap((p) => (p.length > 1200 ? p.match(/[\s\S]{1,1000}(\s|$)/g) : [p]));
  const chunks = []; let cur = "";
  for (const p of parts) {
    if (cur && (cur + "\n\n" + p).length > 900) { chunks.push(cur); cur = p; }
    else cur = cur ? cur + "\n\n" + p : p;
  }
  if (cur.trim()) chunks.push(cur);
  return chunks.map((c) => c.trim()).filter(Boolean);
}

let cache = null, building = null;
function loadCache() {
  if (!cache) { try { cache = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { cache = null; } }
  if (!cache || cache.model !== MODEL) cache = { model: MODEL, docs: {} };
  return cache;
}

// Brings the index up to date (only changed docs are re-embedded).
function ensureIndex() {
  if (building) return building;
  building = (async () => {
    const idx = loadCache(), docs = loadDocs();
    let dirty = false;
    const live = new Set(docs.map((d) => d.id));
    for (const id of Object.keys(idx.docs)) if (!live.has(id)) { delete idx.docs[id]; dirty = true; }
    for (const d of docs) {
      const hash = crypto.createHash("md5").update(d.title + "\n" + d.text).digest("hex");
      if (idx.docs[d.id] && idx.docs[d.id].hash === hash) continue;
      const chunks = chunk(d.text);
      const vecs = await embed(chunks.map((c) => d.title + "\n\n" + c), "RETRIEVAL_DOCUMENT");
      idx.docs[d.id] = { hash, title: d.title, chunks: chunks.map((text, i) => ({ text, vec: vecs[i] })) };
      dirty = true;
    }
    if (dirty) { fs.writeFileSync(FILE + ".tmp", JSON.stringify(idx)); fs.renameSync(FILE + ".tmp", FILE); }
    return idx;
  })().finally(() => { building = null; });
  return building;
}

/** Best-matching docs for a query: [{ id, title, score, chunks: [text...] }] */
async function semanticSearch(query, topN = 5) {
  const idx = await ensureIndex();
  const [qv] = await embed([query], "RETRIEVAL_QUERY");
  return Object.entries(idx.docs)
    .map(([id, d]) => {
      const scored = d.chunks.map((c) => ({ text: c.text, s: dot(qv, c.vec) })).sort((a, b) => b.s - a.s);
      return { id, title: d.title, score: scored[0] ? scored[0].s : 0, chunks: scored.slice(0, 2).map((c) => c.text) };
    })
    .filter((r) => r.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

/** Drop-in async replacement for retrieveDocs(): semantic + keyword, with long docs trimmed to the relevant parts. */
async function smartRetrieve(question, topN = 3) {
  const kw = retrieveDocs(question, topN);
  let sem = [];
  if (enabled()) { try { sem = await semanticSearch(question, topN); } catch (e) { console.error("[embeddings]", e.message); } }

  const full = new Map(loadDocs().map((d) => [d.id, d]));
  const out = [], seen = new Set();
  for (const r of sem) {
    const d = full.get(r.id); if (!d) continue;
    seen.add(r.id);
    out.push({ id: r.id, title: r.title, text: d.text.length <= 3000 ? d.text : r.chunks.join("\n...\n") });
  }
  for (const d of kw) if (!seen.has(d.id)) out.push({ ...d, text: d.text.slice(0, 4000) });
  return out.slice(0, topN);
}

/** For the Docs search page: semantic hits as [{ id, title, snippet }] (empty if unavailable). */
async function semanticDocSearch(query) {
  if (!enabled() || !query) return [];
  try {
    return (await semanticSearch(query, 6)).map((r) => ({ id: r.id, title: r.title, snippet: r.chunks[0].replace(/\s+/g, " ").slice(0, 200) + "…" }));
  } catch (e) { console.error("[embeddings]", e.message); return []; }
}

/** Open questions similar to `target` (to draft one doc that covers the whole cluster). */
async function similarQuestions(target, others) {
  if (!others.length) return [];
  if (enabled()) {
    try {
      const vecs = await embed([target.question, ...others.map((o) => o.question)], "SEMANTIC_SIMILARITY");
      return others.filter((_, i) => dot(vecs[0], vecs[i + 1]) >= 0.75);
    } catch (e) { console.error("[embeddings]", e.message); }
  }
  const words = (s) => new Set(String(s).toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const t = words(target.question);
  return others.filter((o) => { let n = 0; words(o.question).forEach((w) => { if (t.has(w)) n++; }); return n >= 2; });
}

module.exports = { smartRetrieve, semanticDocSearch, similarQuestions, ensureIndex, enabled };