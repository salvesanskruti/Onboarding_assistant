import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useLoad, Loading, useToast } from "../ui.jsx";

const blankTask = () => ({ title: "", desc: "", stepsText: "", requiresSignoff: false });
const blank = () => ({ name: "", desc: "", days: [{ label: "Orientation", tasks: [blankTask()] }] });
// steps are edited as one-per-line text and converted on save
const toEditable = (t) => ({ ...t, days: t.days.map((d) => ({ ...d, tasks: d.tasks.map((k) => ({ ...k, stepsText: (k.steps || []).join("\n") })) })) });
const toPayload = (t) => ({ ...t, days: t.days.map((d) => ({ ...d, tasks: d.tasks.map(({ stepsText, ...k }) => ({ ...k, steps: stepsText.split("\n").map((x) => x.trim()).filter(Boolean) })) })) });

export default function Templates() {
  const toast = useToast();
  const s = useLoad(() => api("/admin/templates"));
  const [editing, setEditing] = useState(null); // { key|null, data }
  const [saving, setSaving] = useState(false);
  if (s.loading || s.error) return <Loading s={s} />;
  const templates = s.data;
  const refresh = async () => s.setData(await api("/admin/templates"));

  if (!editing) return (
    <>
      <div className="page-head"><div><h1>Onboarding templates</h1>
        <p className="sub">A template is the day-by-day workflow for a role. Each task can have steps that must be finished, and can require a manager's sign-off.</p></div>
        <button className="btn" onClick={() => setEditing({ key: null, data: blank() })}>New template</button></div>
      <div className="tpl-grid">{templates.map((t) => (
        <div key={t.key} className="card tpl-card" tabIndex={0} role="button"
          onClick={() => setEditing({ key: t.key, data: toEditable(structuredClone(t)) })}
          onKeyDown={(e) => e.key === "Enter" && setEditing({ key: t.key, data: toEditable(structuredClone(t)) })}>
          <b>{t.name}</b><div className="muted small">{t.desc}</div>
          <div className="small" style={{ marginTop: 10 }}>{t.days.length} days - {t.days.reduce((a, d) => a + d.tasks.length, 0)} tasks - {t.employees} {t.employees === 1 ? "employee" : "employees"}</div>
        </div>))}</div>
    </>
  );

  const { key, data } = editing;
  const used = key ? templates.find((t) => t.key === key)?.employees : 0;
  const update = (fn) => { const d = structuredClone(data); fn(d); setEditing({ key, data: d }); };

  async function save() {
    setSaving(true);
    try { await api(key ? "/admin/templates/" + key : "/admin/templates", { method: key ? "PUT" : "POST", body: toPayload(data) }); await refresh(); toast("Template saved"); setEditing(null); }
    catch (ex) { toast(ex.message, true); }
    setSaving(false);
  }
  async function del() {
    if (!confirm("Delete this template?")) return;
    try { await api("/admin/templates/" + key, { method: "DELETE" }); await refresh(); toast("Template deleted"); setEditing(null); }
    catch (ex) { toast(ex.message, true); }
  }

  return (
    <>
      <Link className="back" to="/templates" onClick={(e) => { e.preventDefault(); setEditing(null); }}>All templates</Link>
      <div className="page-head"><h1>{key ? "Edit template" : "New template"}</h1>
        <div style={{ display: "flex", gap: 8 }}>{key && <button className="btn danger sm" onClick={del}>Delete</button>}<button className="btn" disabled={saving} onClick={save}>Save template</button></div></div>
      {used ? <p className="muted small">{used} employee(s) use this. Their progress is kept per task; changing a task's steps keeps ticks that still line up.</p> : null}
      <div className="editor" style={{ maxWidth: 820 }}>
        <div className="card" style={{ marginBottom: 22 }}>
          <label className="field"><span>Template name</span><input type="text" maxLength={60} value={data.name} onChange={(e) => update((d) => { d.name = e.target.value; })} /></label>
          <label className="field" style={{ margin: 0 }}><span>Short description</span><input type="text" maxLength={120} value={data.desc} onChange={(e) => update((d) => { d.desc = e.target.value; })} /></label>
        </div>
        {data.days.map((d, di) => (
          <div className="day" key={di}>
            <div className="day-top"><b style={{ whiteSpace: "nowrap" }}>Day {di + 1}</b>
              <input type="text" value={d.label} maxLength={60} placeholder="Day label, e.g. Orientation" aria-label={`Day ${di + 1} label`} onChange={(e) => update((x) => { x.days[di].label = e.target.value; })} />
              <button className="btn danger sm" onClick={() => update((x) => { x.days.splice(di, 1); })}>Remove day</button></div>
            {d.tasks.map((t, ti) => (
              <div className="etask" key={ti}>
                <input type="text" value={t.title} maxLength={100} placeholder="Task title" aria-label="Task title" onChange={(e) => update((x) => { x.days[di].tasks[ti].title = e.target.value; })} />
                <input type="text" value={t.desc} maxLength={300} placeholder="Short description (optional)" aria-label="Task description" onChange={(e) => update((x) => { x.days[di].tasks[ti].desc = e.target.value; })} />
                <textarea value={t.stepsText} placeholder="Steps to complete this task - one per line" aria-label="Steps" onChange={(e) => update((x) => { x.days[di].tasks[ti].stepsText = e.target.value; })} />
                <div className="row"><label><input type="checkbox" checked={!!t.requiresSignoff} onChange={(e) => update((x) => { x.days[di].tasks[ti].requiresSignoff = e.target.checked; })} /> Requires manager sign-off</label>
                  <button className="btn danger sm" onClick={() => update((x) => { x.days[di].tasks.splice(ti, 1); })}>Remove task</button></div>
              </div>
            ))}
            <button className="btn ghost sm" onClick={() => update((x) => { x.days[di].tasks.push(blankTask()); })}>Add task</button>
          </div>
        ))}
        <button className="btn ghost" onClick={() => update((x) => { x.days.push({ label: "", tasks: [blankTask()] }); })}>Add day</button>
      </div>
    </>
  );
}
