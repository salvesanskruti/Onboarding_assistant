/**
 * Thin wrapper around the Google Gemini API (generativelanguage.googleapis.com).
 * Uses global fetch (Node 18+) so no extra SDK dependency is needed.
 *
 * Get an API key at https://aistudio.google.com/app/apikey
 */
async function askGemini({ employeeName, roleName, question, contextDocs }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Copy .env.example to .env and add your key.");
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";

  const context = contextDocs.length
    ? contextDocs.map((d) => `### ${d.title}\n${d.text}`).join("\n\n")
    : "(no matching documents were found for this question)";

  const systemPrompt = [
    `You are an onboarding assistant for a new employee named ${employeeName}, a ${roleName}.`,
    `Answer their question using ONLY the company documentation excerpts below.`,
    `Be concise (2-4 sentences), direct, and practical.`,
    `If the excerpts don't cover the question, say so plainly and suggest who to ask instead (their manager, or the most relevant team channel).`,
    `Do not invent policies that are not present in the excerpts.`,
    ``,
    `Company documentation:`,
    context,
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: question }] }],
      generationConfig: { maxOutputTokens: 500 },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const candidate = data.candidates && data.candidates[0];
  const text = candidate && candidate.content && candidate.content.parts
    ? candidate.content.parts.map((p) => p.text || "").join("")
    : "";
  return text;
}

module.exports = { askGemini };
