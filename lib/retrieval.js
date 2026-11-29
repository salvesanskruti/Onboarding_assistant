const fs = require("fs");
const path = require("path");

const DOCS_DIR = path.join(__dirname, "..", "data", "docs");

/**
 * Loads every markdown file in data/docs/, pulling the `title:` out of the
 * simple frontmatter block and keeping the rest as the document body.
 * In a real deployment, swap this for a sync job that pulls from
 * Notion/Confluence/Google Drive and writes markdown files here.
 */
function loadDocs() {
  const files = fs.readdirSync(DOCS_DIR).filter((f) => f.endsWith(".md"));
  return files.map((filename) => {
    const raw = fs.readFileSync(path.join(DOCS_DIR, filename), "utf8");
    const titleMatch = raw.match(/title:\s*(.+)/);
    const title = titleMatch ? titleMatch[1].trim() : filename;
    const body = raw.replace(/^---[\s\S]*?---/, "").trim();
    return { id: filename.replace(".md", ""), title, text: body };
  });
}

// Common words that would otherwise match almost every document and make
// the "no matching doc" signal useless (which the HR question-log feature
// relies on to flag real documentation gaps).
const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "can", "how",
  "what", "when", "where", "who", "why", "with", "this", "that", "have",
  "has", "did", "does", "will", "would", "should", "could", "about", "into",
  "get", "got", "from", "org", "our", "out", "was", "were", "there", "here",
]);

/**
 * Naive keyword-overlap retrieval. Good enough for a handful of docs.
 * For a larger doc set, replace this function's body with an embedding
 * similarity search (pgvector, Pinecone, Chroma, etc.) — the rest of the
 * app doesn't need to change, since it just expects an array of
 * { id, title, text } back.
 */
function retrieveDocs(query, topN = 3) {
  const docs = loadDocs();
  const words = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

  if (words.length === 0) return [];

  const scored = docs.map((doc) => {
    const haystack = (doc.title + " " + doc.text).toLowerCase();
    const score = words.reduce((acc, w) => acc + (haystack.includes(w) ? 1 : 0), 0);
    return { doc, score };
  });

  // Require at least 2 meaningful keyword hits (or all keywords, if the
  // question only had one) so a single incidental word doesn't count as
  // "the docs cover this."
  const minScore = Math.min(2, words.length);

  return scored
    .filter((s) => s.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map((s) => s.doc);
}

// --- Document search (the Docs page) ---------------------------------------

const slugOk = (id) => /^[a-z0-9][a-z0-9-]{0,60}$/.test(id);
const slugify = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

function snippet(text, words) {
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) { at = lower.indexOf(w); if (at !== -1) break; }
  const start = Math.max(0, at - 60);
  const piece = text.slice(start, start + 200).replace(/\s+/g, " ").trim();
  return (start > 0 ? "…" : "") + piece + (start + 200 < text.length ? "…" : "");
}

// Ranked search: title hits count triple. Empty query lists everything.
function searchDocs(query) {
  const docs = loadDocs();
  const words = String(query || "").toLowerCase().split(/\W+/).filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  if (!words.length) return docs.map((d) => ({ id: d.id, title: d.title, snippet: snippet(d.text, []) }));
  return docs
    .map((d) => {
      const title = d.title.toLowerCase(), body = d.text.toLowerCase();
      const score = words.reduce((a, w) => a + (title.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0), 0);
      return { d, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ d }) => ({ id: d.id, title: d.title, snippet: snippet(d.text, words) }));
}

const getDoc = (id) => (slugOk(id) ? loadDocs().find((d) => d.id === id) || null : null);

function saveDoc(id, title, text) {
  if (!slugOk(id)) throw new Error("invalid doc id");
  fs.writeFileSync(path.join(DOCS_DIR, id + ".md"), `---\ntitle: ${title.replace(/\n/g, " ")}\n---\n${text.trim()}\n`);
  return { id, title, text: text.trim() };
}

function deleteDoc(id) {
  if (!slugOk(id)) return false;
  const file = path.join(DOCS_DIR, id + ".md");
  if (!fs.existsSync(file)) return false;
  fs.unlinkSync(file);
  return true;
}

module.exports = { loadDocs, retrieveDocs, searchDocs, getDoc, saveDoc, deleteDoc, slugify, slugOk };
