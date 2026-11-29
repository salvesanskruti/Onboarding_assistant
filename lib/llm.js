/**
 * Provider-agnostic LLM client. Uses global fetch (Node 18+), no SDK needed.
 * Set LLM_PROVIDER to pick the primary provider. If it fails (rate limit,
 * outage, bad key) the next provider that has a key configured is tried.
 */
const TIMEOUT_MS = 25000;

const PROVIDERS = {
  gemini: {
    label: "Google Gemini", keyEnv: "GEMINI_API_KEY", modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-3.5-flash", native: "gemini",
  },
  groq: {
    label: "Groq", keyEnv: "GROQ_API_KEY", modelEnv: "GROQ_MODEL",
    defaultModel: "openai/gpt-oss-20b",
    url: "https://api.groq.com/openai/v1/chat/completions",
  },
  openrouter: {
    label: "OpenRouter", keyEnv: "OPENROUTER_API_KEY", modelEnv: "OPENROUTER_MODEL",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    url: "https://openrouter.ai/api/v1/chat/completions",
  },
  mistral: {
    label: "Mistral", keyEnv: "MISTRAL_API_KEY", modelEnv: "MISTRAL_MODEL",
    defaultModel: "mistral-small-latest",
    url: "https://api.mistral.ai/v1/chat/completions",
  },
  cerebras: {
    label: "Cerebras", keyEnv: "CEREBRAS_API_KEY", modelEnv: "CEREBRAS_MODEL",
    defaultModel: "llama-3.3-70b",
    url: "https://api.cerebras.ai/v1/chat/completions",
  },
};

const DEFAULT_ORDER = ["gemini", "groq", "openrouter", "mistral", "cerebras"];

function configured() {
  const primary = (process.env.LLM_PROVIDER || "").toLowerCase();
  const order = [primary, ...DEFAULT_ORDER].filter((p, i, a) => PROVIDERS[p] && a.indexOf(p) === i);
  return order.filter((p) => process.env[PROVIDERS[p].keyEnv]);
}

async function timedFetch(url, options) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try { return await fetch(url, { ...options, signal: ctrl.signal }); }
  finally { clearTimeout(t); }
}

async function callGemini(p, { system, messages, maxTokens }) {
  const model = process.env[p.modelEnv] || p.defaultModel;
  const res = await timedFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env[p.keyEnv] },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: maxTokens },
      }),
    }
  );
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  return parts ? parts.map((x) => x.text || "").join("") : "";
}

async function callOpenAICompat(p, { system, messages, maxTokens }) {
  const res = await timedFetch(p.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env[p.keyEnv]}` },
    body: JSON.stringify({
      model: process.env[p.modelEnv] || p.defaultModel,
      max_tokens: maxTokens,
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function chat({ system, messages, maxTokens = 700 }) {
  const providers = configured();
  if (!providers.length) {
    throw new Error("No AI key configured. Add GEMINI_API_KEY, GROQ_API_KEY, etc. to .env");
  }
  const errors = [];
  for (const name of providers) {
    const p = PROVIDERS[name];
    try {
      const text = p.native === "gemini"
        ? await callGemini(p, { system, messages, maxTokens })
        : await callOpenAICompat(p, { system, messages, maxTokens });
      if (text && text.trim()) return { text: text.trim(), provider: p.label };
      errors.push(`${name}: empty response`);
    } catch (e) {
      errors.push(`${name}: ${e.message}`);
      console.error(`[llm] ${name} failed -> trying next. ${e.message}`);
    }
  }
  throw new Error("All AI providers failed. " + errors.join(" | "));
}

module.exports = { chat, configured };