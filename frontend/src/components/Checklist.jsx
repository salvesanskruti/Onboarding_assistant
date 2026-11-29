import { useState } from "react";
import { fmtDate, TASK_STATE, Bar } from "../ui.jsx";

const ICON = {
  todo: <circle cx="11" cy="11" r="9" />,
  in_progress: <><circle cx="11" cy="11" r="9" /><path className="fill" d="M11 2a9 9 0 0 1 0 18z" style={{ fill: "var(--teal)", stroke: "none" }} /></>,
  pending_signoff: <><circle cx="11" cy="11" r="9" /><path d="M11 6v5l3 2" strokeLinecap="round" strokeLinejoin="round" /></>,
  done: <><circle cx="11" cy="11" r="9" /><path d="M6.5 11.5l3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" /></>,
};

function Task({ t, mode, open, toggle, onStep, onNote, onSignoff }) {
  const canEdit = mode === "employee", manager = mode === "manager";
  const stepsDone = t.steps.filter((s) => s.done).length;
  const pct = t.steps.length ? (stepsDone / t.steps.length) * 100 : t.state === "todo" ? 0 : 100;
  const key = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };

  return (
    <div className={`task ${t.state}${open ? " open" : ""}`}>
      <div className="task-row" tabIndex={0} role="button" aria-expanded={open} onClick={toggle} onKeyDown={key}>
        <svg className="st" viewBox="0 0 22 22" aria-label={TASK_STATE[t.state]}>{ICON[t.state]}</svg>
        <div className="t-main">
          <div className="t-title">{t.title}</div>
          {t.desc && <div className="t-desc">{t.desc}</div>}
          <div className="t-meta">
            {t.steps.length > 0 && <><span>{stepsDone}/{t.steps.length} steps</span><Bar pct={pct} /></>}
            {t.requiresSignoff && t.state !== "pending_signoff" && t.state !== "done" && <span>Needs manager sign-off</span>}
            {t.state === "pending_signoff" && <span className="badge pending_signoff">Awaiting sign-off</span>}
            {t.state === "done" && <span className="badge done">Done</span>}
          </div>
        </div>
        <div className="chev" />
      </div>

      <div className="task-body">
        {t.steps.length ? t.steps.map((s, i) => (
          <label key={i} className={"step" + (s.done ? " done" : "")}>
            <input type="checkbox" checked={!!s.done} disabled={!canEdit} onChange={() => onStep(t.id, i)} /><span>{s.text}</span>
          </label>
        )) : (
          <label className={"step" + (t.state !== "todo" ? " done" : "")}>
            <input type="checkbox" checked={t.state !== "todo"} disabled={!canEdit} onChange={() => onStep(t.id, null)} /><span>Mark this task as done</span>
          </label>
        )}

        {canEdit ? (
          <>
            <label className="nl" htmlFor={"n-" + t.id}>Notes (link to your work, questions, blockers)</label>
            <textarea id={"n-" + t.id} maxLength={1000} defaultValue={t.note}
              onBlur={(e) => e.target.value !== (t.note || "") && onNote(t.id, e.target.value)} />
          </>
        ) : t.note ? <div className="note-ro"><span className="small">Employee's note</span><br />{t.note}</div> : null}

        {t.requiresSignoff && (t.signoff ? (
          <div className="signoff-box ok"><span>Signed off by {t.signoff.byName} on {fmtDate(t.signoff.at)}</span>
            {manager && <button className="btn ghost sm" onClick={() => onSignoff(t.id, false)}>Withdraw</button>}</div>
        ) : t.state === "pending_signoff" ? (
          <div className="signoff-box"><span>{manager ? "All steps are finished. Check the work, then approve." : "All steps done. Waiting for your manager to verify."}</span>
            {manager && <button className="btn sm" onClick={() => onSignoff(t.id, true)}>Approve</button>}</div>
        ) : manager ? <div className="signoff-box"><span>Sign-off unlocks once every step is finished.</span></div> : null)}
      </div>
    </div>
  );
}

/** mode "employee": steps + notes editable. mode "manager": read-only with sign-off buttons. */
export default function Checklist({ days, mode, onStep, onNote, onSignoff }) {
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return days.map((d, i) => (
    <section className="day-block" key={i}>
      <div className="day-head"><div className="day-num">Day {i + 1}</div><div className="day-tag">{d.label}</div></div>
      {d.tasks.map((t) => <Task key={t.id} t={t} mode={mode} open={open.has(t.id)} toggle={() => toggle(t.id)} onStep={onStep} onNote={onNote} onSignoff={onSignoff} />)}
    </section>
  ));
}
