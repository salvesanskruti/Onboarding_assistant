import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useLoad, Loading, fmtDateTime, useToast } from "../ui.jsx";

export default function Questions() {
  const toast = useToast();
  const s = useLoad(() => api("/manage/questions"));
  const [tab, setTab] = useState("gaps");
  if (s.loading || s.error) return <Loading s={s} />;
  const all = s.data;
  const views = { gaps: all.filter((q) => !q.matched && !q.resolved), all, resolved: all.filter((q) => q.resolved) };
  const list = views[tab];

  async function resolve(q) {
    try {
      const upd = await api(`/manage/questions/${q.id}/resolve`, { method: "POST", body: { resolved: !q.resolved } });
      s.setData(all.map((x) => (x.id === upd.id ? upd : x)));
    } catch (ex) { toast(ex.message, true); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Question log</h1>
        <p className="sub">Every question new hires ask the assistant. The ones no document matched are gaps in your docs - write the missing doc and the question is closed.</p></div></div>
      <div className="toolbar"><div className="chips">
        {[["gaps", "Docs gaps"], ["all", "All questions"], ["resolved", "Resolved"]].map(([k, l]) => (
          <button key={k} className={"chip" + (tab === k ? " active" : "")} onClick={() => setTab(k)}>{l}<b>{views[k].length}</b></button>
        ))}</div></div>
      {list.length ? list.map((q) => {
        const gap = !q.matched && !q.resolved;
        return (
          <div key={q.id} className={"q" + (gap ? " gap" : "")}>
            <div><div className="qt">{q.question}</div>
              <div className="muted small">{q.employeeName || "unknown"} - {fmtDateTime(q.askedAt)} - {q.resolved ? "resolved" : q.matched ? "matched " + (q.sources || []).join(", ") : "no matching doc"}</div></div>
            <div className="acts">
              {gap && <Link className="btn ghost sm" to={`/docs/new?title=${encodeURIComponent(q.question)}&qid=${q.id}&draft=1`}>Draft with AI</Link>}
              {gap && <Link className="btn sm" to={`/docs/new?title=${encodeURIComponent(q.question)}&qid=${q.id}`}>Write the doc</Link>}
              <button className="btn ghost sm" onClick={() => resolve(q)}>{q.resolved ? "Reopen" : "Mark resolved"}</button>
            </div>
          </div>
        );
      }) : <div className="empty">{tab === "gaps" ? "No open gaps - your docs are covering what people ask." : "Nothing here yet."}</div>}
    </>
  );
}