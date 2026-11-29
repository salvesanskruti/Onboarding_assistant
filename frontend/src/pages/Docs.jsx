import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useLoad, Loading, Markdown, Highlight, useToast } from "../ui.jsx";

export function DocsSearch() {
  const { user } = useAuth();
  const canWrite = user.role !== "employee";
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const seq = useRef(0);
  const fileIn = useRef();
  const toast = useToast();
  const [reload, setReload] = useState(0);
  const [uploading, setUploading] = useState(false);

  const toBase64 = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Couldn't read " + file.name));
    r.readAsDataURL(file);
  });

  async function upload(e) {
    const files = [...e.target.files]; e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    let ok = 0;
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) { toast(f.name + " is over 10 MB", true); continue; }
      try { await api("/docs/upload", { method: "POST", body: { filename: f.name, data: await toBase64(f) } }); ok++; }
      catch (ex) { toast(f.name + ": " + ex.message, true); }
    }
    setUploading(false);
    if (ok) { toast(`${ok} doc${ok === 1 ? "" : "s"} uploaded`); setReload((n) => n + 1); }
  }

  useEffect(() => {
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try { const list = await api("/docs?q=" + encodeURIComponent(q.trim())); if (my === seq.current) setRes(list); } catch { if (my === seq.current) setRes([]); }
    }, q ? 180 : 0);
    return () => clearTimeout(t);
  }, [q, reload]);

  return (
    <>
      <div className="page-head"><div><h1>Company docs</h1><p className="sub">Search everything the assistant answers from.</p></div>
        {canWrite && (
          <div style={{ display: "flex", gap: 8 }}>
            <input ref={fileIn} type="file" multiple hidden accept=".pdf,.docx,.md,.markdown,.txt,.html,.htm" onChange={upload} />
            <button className="btn ghost" disabled={uploading} onClick={() => fileIn.current.click()}>{uploading ? "Uploading..." : "Upload files"}</button>
            <Link className="btn" to="/docs/new">New doc</Link>
          </div>
        )}</div>
      <div className="searchbar"><input type="search" placeholder="Search docs, e.g. staging access" aria-label="Search docs" autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {res && (res.length ? res.map((d) => (
        <Link key={d.id} className="doc-item" to={`/docs/${d.id}`}><b><Highlight text={d.title} query={q} /></b><p><Highlight text={d.snippet} query={q} /></p></Link>
      )) : (
        <div className="empty">No docs match "{q}". {canWrite ? <Link to={`/docs/new?title=${encodeURIComponent(q)}`}>Write one</Link> : "Try the assistant on your onboarding page - it logs the gap for HR."}</div>
      ))}
    </>
  );
}

export function DocView() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const s = useLoad(() => api("/docs/" + id), [id]);

  async function del(doc) {
    if (!confirm(`Delete "${doc.title}"? The assistant will stop answering from it.`)) return;
    try { await api("/docs/" + doc.id, { method: "DELETE" }); toast("Doc deleted"); nav("/docs"); } catch (e) { toast(e.message, true); }
  }
  return (
    <>
      <Link className="back" to="/docs">All docs</Link>
      {s.loading || s.error ? <Loading s={s} /> : (
        <>
          <div className="page-head"><h1>{s.data.title}</h1>
            <div style={{ display: "flex", gap: 8 }}>
              {user.role !== "employee" && <Link className="btn ghost sm" to={`/docs/${s.data.id}/edit`}>Edit</Link>}
              {user.role === "admin" && <button className="btn danger sm" onClick={() => del(s.data)}>Delete</button>}
            </div></div>
          <div className="prose"><Markdown text={s.data.text} /></div>
        </>
      )}
    </>
  );
}

export function DocEditor() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const fromQ = sp.get("qid");
  const s = useLoad(() => (id ? api("/docs/" + id) : Promise.resolve(null)), [id]);
  const [f, setF] = useState(null);
  const [err, setErr] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [note, setNote] = useState("");
  const drafted = useRef(false);

  async function draft(body) {
    setErr(""); setDrafting(true);
    try {
      const d = await api("/docs/draft", { method: "POST", body });
      setF({ title: d.title, text: d.text });
      setNote(`AI draft based on ${d.questions.length} question${d.questions.length === 1 ? "" : "s"}. Check it, fill in every [TODO], then publish.`);
    } catch (ex) { setErr(ex.message); }
    setDrafting(false);
  }

  // Arriving from "Draft with AI" on the question log: generate the draft once the form is ready.
  useEffect(() => {
    if (f && !id && fromQ && sp.get("draft") === "1" && !drafted.current) { drafted.current = true; draft({ questionId: fromQ }); }
  }, [f]); // eslint-disable-line

  useEffect(() => { if (!s.loading && !s.error) setF({ title: s.data?.title ?? sp.get("title") ?? "", text: s.data?.text ?? "" }); }, [s.loading]); // eslint-disable-line
  if (user.role === "employee") return <div className="empty">Only managers and admins can edit docs.</div>;
  if (s.loading || s.error || !f) return <Loading s={s} />;

  async function save(e) {
    e.preventDefault(); setErr("");
    try {
      const saved = await api(id ? "/docs/" + id : "/docs", { method: id ? "PUT" : "POST", body: { ...f, fromQuestionId: fromQ } });
      const n = saved.closedQuestions || 0;
      toast((id ? "Saved" : "Doc published") + (n ? ` - closed ${n} unanswered question${n === 1 ? "" : "s"}` : ""));
      nav("/docs/" + saved.id);
    } catch (ex) { setErr(ex.message); }
  }
  return (
    <>
      <Link className="back" to={id ? `/docs/${id}` : "/docs"}>Cancel</Link>
      <div className="page-head"><div><h1>{id ? "Edit doc" : "New doc"}</h1>
        {fromQ && <p className="sub">Writing this closes the unanswered question. Answer it the way you'd want the assistant to.</p>}</div></div>
      <form className="card" style={{ maxWidth: 720 }} onSubmit={save} noValidate>
        {note && <div className="hint" style={{ marginBottom: 10 }}>{note}</div>}
        <label className="field"><span>Title</span><input type="text" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></label>
        {!id && !drafting && <button type="button" className="btn ghost sm" style={{ marginBottom: 12 }} disabled={!f.title.trim()} onClick={() => draft(fromQ ? { questionId: fromQ } : { topic: f.title })}>Draft with AI from the title</button>}
        {drafting && <div className="hint" style={{ marginBottom: 12 }}>Drafting...</div>}
        <label className="field"><span>Content</span><textarea style={{ minHeight: 220 }} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} required /></label>
        <div className="hint">Plain text works best. Use "- " for bullets and "## " for headings.</div>
        <div className="err" role="alert">{err}</div>
        <button className="btn" type="submit">{id ? "Save changes" : "Publish doc"}</button>
      </form>
    </>
  );
}