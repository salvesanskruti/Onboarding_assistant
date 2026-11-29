const router = require("express").Router();
const docs = require("../lib/retrieval");
const store = require("../lib/store");
const { requireRole } = require("../lib/auth");
const { extractDoc } = require("../lib/extract");
const { semanticDocSearch, similarQuestions, ensureIndex, enabled: embeddingsOn } = require("../lib/embeddings");
const { chat } = require("../lib/llm");

// Rebuild the semantic index in the background after docs change (never blocks the response).
const reindex = () => { if (embeddingsOn()) ensureIndex().catch((e) => console.error("[embeddings]", e.message)); };

// After a doc is written or edited, close every open "no matching doc" question
// the assistant would now answer from it (so ten people asking the same thing
// don't leave ten open gaps). Returns how many were closed.
function closeAnsweredQuestions(docId, fromQuestionId) {
  const ids = new Set(
    store.listQuestions({ unmatchedOnly: true, includeResolved: false })
      .filter((q) => docs.retrieveDocs(q.question, 100).some((d) => d.id === docId))
      .map((q) => q.id));
  if (fromQuestionId) ids.add(fromQuestionId); // the question the author clicked "Write the doc" on
  let closed = 0;
  ids.forEach((id) => { if (store.resolveQuestion(id, true)) closed++; });
  return closed;
}

// Everyone signed in can search and read docs
// Keyword results first, then any extra semantic matches (meaning, not just words).
router.get("/", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const results = docs.searchDocs(q);
  if (q) {
    const have = new Set(results.map((r) => r.id));
    (await semanticDocSearch(q)).forEach((r) => { if (!have.has(r.id)) results.push(r); });
  }
  res.json(results);
});

// Upload PDF / DOCX / Markdown / TXT / HTML (e.g. Notion export) -> saved as a doc.
// Body: { filename, data: <base64> }. (server.js raises the body limit for this path.)
router.post("/upload", requireRole("manager", "admin"), async (req, res) => {
  const filename = String((req.body && req.body.filename) || "").slice(0, 200);
  const data = String((req.body && req.body.data) || "");
  if (!filename || !data) return res.status(400).json({ error: "filename and data are required" });
  try {
    const { title, text } = await extractDoc(filename, Buffer.from(data, "base64"));
    let id = docs.slugify(title) || "doc";
    while (docs.getDoc(id)) id += "-2";
    const doc = docs.saveDoc(id, title, text);
    reindex();
    res.status(201).json({ id: doc.id, title: doc.title, chars: text.length, closedQuestions: closeAnsweredQuestions(id) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Draft a doc with AI from an unanswered question (plus similar open ones) or a free-text topic.
// The draft is NOT saved - it fills the editor so a human reviews and publishes it.
router.post("/draft", requireRole("manager", "admin"), async (req, res) => {
  const gaps = store.listQuestions({ unmatchedOnly: true, includeResolved: false });
  const target = gaps.find((q) => q.id === (req.body && req.body.questionId));
  const topic = String((req.body && req.body.topic) || "").trim().slice(0, 300);
  if (!target && !topic) return res.status(400).json({ error: "Pick a question or enter a topic" });

  const questions = target
    ? [target.question, ...(await similarQuestions(target, gaps.filter((q) => q.id !== target.id))).slice(0, 9).map((q) => q.question)]
    : [topic];
  const existing = docs.loadDocs().map((d) => d.title).join("; ") || "(none)";

  const system = [
    "You write short internal onboarding docs for new employees.",
    "Format: first line exactly `TITLE: <short, specific title>`, then a blank line, then the body in plain text using '## ' headings and '- ' bullets. Under 250 words.",
    "Write only what is reasonably general. For ANY company-specific fact (names, links, numbers, dates, owners, tool names) insert a placeholder like [TODO: add the exact link] instead of guessing. Never invent specifics.",
    `Existing doc titles (don't duplicate them): ${existing}`,
  ].join("\n");

  try {
    const { text, provider } = await chat({
      system,
      messages: [{ role: "user", content: "Write one doc that answers all of these new-hire questions:\n" + questions.map((q) => "- " + q).join("\n") }],
      maxTokens: 1000,
    });
    const clean = text.replace(/^```\w*\n?|```$/g, "").trim();
    const m = clean.match(/^\s*TITLE:\s*(.+)$/im);
    const title = (m ? m[1] : questions[0]).trim().slice(0, 120);
    const body = (m ? clean.replace(m[0], "") : clean).trim();
    res.json({ title, text: body, questions, provider });
  } catch (e) {
    console.error(e.message);
    res.status(502).json({ error: "Couldn't reach the AI to draft this. Check your API key in .env, or write the doc manually." });
  }
});

router.get("/:id", (req, res) => {
  const d = docs.getDoc(req.params.id);
  d ? res.json(d) : res.status(404).json({ error: "Doc not found" });
});

const check = (b) => {
  const title = String(b.title || "").trim().slice(0, 120);
  const text = String(b.text || "").trim().slice(0, 100000);
  return title && text ? { title, text } : null;
};

// Managers and admins write docs (usually to close a gap from the question log)
router.post("/", requireRole("manager", "admin"), (req, res) => {
  const v = check(req.body || {});
  if (!v) return res.status(400).json({ error: "Title and content are required" });
  let id = docs.slugify(v.title) || "doc";
  while (docs.getDoc(id)) id += "-2";
  const doc = docs.saveDoc(id, v.title, v.text);
  reindex();
  const closedQuestions = closeAnsweredQuestions(id, req.body.fromQuestionId);
  res.status(201).json({ ...doc, closedQuestions });
});

router.put("/:id", requireRole("manager", "admin"), (req, res) => {
  if (!docs.getDoc(req.params.id)) return res.status(404).json({ error: "Doc not found" });
  const v = check(req.body || {});
  if (!v) return res.status(400).json({ error: "Title and content are required" });
  const doc = docs.saveDoc(req.params.id, v.title, v.text);
  reindex();
  res.json({ ...doc, closedQuestions: closeAnsweredQuestions(doc.id) });
});

router.delete("/:id", requireRole("admin"), (req, res) =>
  docs.deleteDoc(req.params.id) ? res.json({ ok: true }) : res.status(404).json({ error: "Doc not found" }));

module.exports = router;