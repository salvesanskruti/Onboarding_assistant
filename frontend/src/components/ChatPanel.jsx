import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";

const SUGGESTED = ["How do I request staging access?", "What's the PTO policy?", "Explain Git rebase simply", "Write a polite follow-up email"];
const WELCOME = { role: "bot", text: "Ask me anything: company questions (access, tools, policies) or general ones (coding, writing, advice). Company answers cite the docs; anything the docs don't cover is flagged for HR." };

export default function ChatPanel() {
  const [msgs, setMsgs] = useState([WELCOME]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const body = useRef();
  useEffect(() => { body.current.scrollTop = body.current.scrollHeight; }, [msgs]);

  async function ask(text) {
    text = text.trim(); if (!text || busy) return;
    // Send the last few real turns so follow-up questions have context.
    const history = msgs
      .filter((m) => m.text && !m.wait && m !== WELCOME)
      .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));
    setQ(""); setBusy(true);
    setMsgs((m) => [...m, { role: "user", text }, { role: "bot", wait: true }]);
    let reply;
    try {
      const r = await api("/ask", { method: "POST", body: { question: text, history } });
      reply = { role: "bot", text: r.answer, sources: r.sources || [], mode: r.mode, provider: r.provider, fallback: r.fallback };
    } catch (e) { reply = { role: "bot", text: e.message }; }
    setMsgs((m) => [...m.slice(0, -1), reply]);
    setBusy(false);
  }

  return (
    <aside className="card chat" aria-label="Ask the assistant">
      <div className="chat-head">
        <div className="chat-title">
          <b>Ask anything</b>
          <button type="button" className="link-btn" onClick={() => setMsgs([WELCOME])} disabled={busy}>New chat</button>
        </div>
        <div>Company docs first, general knowledge for everything else.</div>
      </div>
      <div className="chat-body" ref={body}>
        {msgs.map((m, i) => (
          <div key={i} className={"msg" + (m.role === "user" ? " user" : "")}>
            {m.wait ? <span className="muted">Thinking...</span> : (
              <>
                {m.text.split("\n").map((l, j, a) => <span key={j}>{l}{j < a.length - 1 && <br />}</span>)}
                {m.mode === "general" && !m.fallback && <div className="tag general">General knowledge{m.provider ? ` · ${m.provider}` : ""}</div>}
                {m.mode === "docs" && !m.fallback && m.sources?.length > 0 && <div className="tag docs">From company docs{m.provider ? ` · ${m.provider}` : ""}</div>}
                {(m.sources || []).map((s) => <Link key={s.id} className="src" to={`/docs/${s.id}`}>{s.id}</Link>)}
              </>
            )}
          </div>
        ))}
      </div>
      <div className="suggested">
        {SUGGESTED.map((s) => <button key={s} type="button" className="sugg" onClick={() => ask(s)}>{s}</button>)}
      </div>
      <form className="chat-in" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything..." aria-label="Your question" maxLength={1000} />
        <button className="btn" disabled={busy}>Ask</button>
      </form>
    </aside>
  );
}