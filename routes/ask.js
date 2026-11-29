// Q&A: answers from company docs when they match, otherwise from the AI's general
// knowledge. Every question is still logged so HR can see documentation gaps.
const router = require("express").Router();
const store = require("../lib/store");
const { smartRetrieve } = require("../lib/embeddings");
const { chat } = require("../lib/llm");

// Keep only the last few valid turns the browser sends, so follow-ups work.
function cleanHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
}

function buildSystemPrompt({ employeeName, roleName, matches }) {
  const base = [
    `You are a friendly, knowledgeable assistant inside a company onboarding app. You are talking to ${employeeName}, a ${roleName}.`,
    `You can answer ANY question: work, coding, general knowledge, writing, maths, career advice.`,
    `Be clear and practical. Keep answers short (2-5 sentences) unless the user asks for detail or code.`,
    `Use plain text or simple lists. If you are unsure, say so rather than guessing.`,
  ];
  if (matches.length) {
    const ctx = matches.map((d) => `### ${d.title}\n${d.text}`).join("\n\n");
    return [
      ...base,
      `The company documentation below looks relevant. If the question is about company policy, process or tools, answer from it and do NOT invent anything beyond it.`,
      `If the question is unrelated to the docs, ignore them and answer normally.`,
      ``, `Company documentation:`, ctx,
    ].join("\n");
  }
  return [
    ...base,
    `No company document matched this question. If it is clearly about a company-specific policy, process or access, say you don't have it in the docs and suggest asking their manager or HR.`,
    `Otherwise just answer it using your own knowledge.`,
  ].join("\n");
}

router.post("/", async (req, res) => {
  const question = String((req.body && req.body.question) || "").trim().slice(0, 1000);
  if (!question) return res.status(400).json({ error: "question is required" });

  const user = req.user;
  const tpl = store.getTemplate(user.templateKey);
  const roleName = tpl ? tpl.name : user.role;
  const matches = await smartRetrieve(question);
  const sources = matches.map((d) => ({ id: d.id, title: d.title }));

  store.logQuestion({
    employeeId: user.id, employeeName: user.name, question,
    matched: matches.length > 0, sources: matches.map((d) => d.id),
  });

  try {
    const history = cleanHistory(req.body && req.body.history);
    const { text, provider } = await chat({
      system: buildSystemPrompt({ employeeName: user.name, roleName, matches }),
      messages: [...history, { role: "user", content: question }],
    });
    res.json({ answer: text, sources, mode: matches.length ? "docs" : "general", provider });
  } catch (err) {
    console.error(err.message);
    // No AI available: fall back to the best doc excerpt.
    res.json(matches.length
      ? { answer: `From "${matches[0].title}": ${matches[0].text}`, sources, mode: "docs", fallback: true }
      : { answer: "The AI service isn't available right now and I couldn't find anything in the onboarding docs. Ask your manager or HR - I've logged this question.", sources: [], mode: "general", fallback: true });
  }
});

module.exports = router;