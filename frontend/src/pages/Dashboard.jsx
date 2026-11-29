import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useLoad, Loading, Bar, StatusBadge, STATUS, fmtDate, useToast } from "../ui.jsx";

const ORDER = { behind: 0, awaiting_signoff: 1, on_track: 2, complete: 3 };

export default function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const s = useLoad(() => Promise.all([api("/manage/analytics"), api("/manage/employees")]));
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const emps = s.data?.[1] || [];
  const list = useMemo(() => emps
    .filter((e) => (filter === "all" || e.status === filter) && (e.name + " " + e.roleName).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.percentComplete - b.percentComplete), [emps, filter, search]);

  if (s.loading || s.error) return <Loading s={s} />;
  const [an] = s.data, sc = an.statusCounts;

  async function claim(e, id) {
    e.stopPropagation();
    try { await api(`/manage/employees/${id}/claim`, { method: "POST" }); toast("Added to your team"); s.reload(); }
    catch (ex) { toast(ex.message, true); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Onboarding overview</h1>
        <p className="sub">{user.role === "admin" ? "Every new hire in the company" : "Your new hires, plus anyone not yet assigned to a manager"} - who's on pace, who's stuck, and what needs your sign-off.</p></div></div>

      <div className="card stats">
        <div className="stat"><div className="n">{an.totalEmployees}</div><div className="l">New hires</div></div>
        <div className="stat"><div className="n">{an.avgCompletion}%</div><div className="l">Average completion</div></div>
        <div className={"stat" + (sc.behind ? " alert" : "")}><div className="n">{sc.behind}</div><div className="l">Behind schedule</div></div>
        <div className="stat"><div className="n">{an.pendingSignoffs}</div><div className="l">Tasks awaiting sign-off</div></div>
        <Link className={"stat" + (an.questions.unanswered ? " alert" : "")} to="/questions"><div className="n">{an.questions.unanswered}</div><div className="l">Unanswered questions</div></Link>
      </div>

      <div className="two">
        <div><h2>Completion by role</h2>
          {an.templates.length ? an.templates.map((t) => (
            <div className="rowbar" key={t.name}><div>{t.name}<small>{t.employees} {t.employees === 1 ? "person" : "people"}</small></div><Bar pct={t.avgCompletion} /><div className="v">{t.avgCompletion}%</div></div>
          )) : <div className="empty">No data yet</div>}
        </div>
        <div><h2>Least completed tasks</h2>
          {an.slowestTasks.length ? an.slowestTasks.map((t, i) => (
            <div className="rowbar" key={i}><div>{t.title}<small>Day {t.day} - {t.templateName}</small></div><Bar pct={t.rate} warn={t.rate < 50} /><div className="v">{t.rate}%</div></div>
          )) : <div className="empty">No data yet</div>}
        </div>
      </div>

      <h2>New hires</h2>
      <div className="toolbar">
        <div className="chips">
          {[["all", "All", emps.length], ...Object.keys(STATUS).map((k) => [k, STATUS[k], sc[k] || 0])].map(([k, l, n]) => (
            <button key={k} className={"chip" + (filter === k ? " active" : "")} onClick={() => setFilter(k)}>{l}<b>{n}</b></button>
          ))}
        </div>
        <input type="search" placeholder="Search name or role" aria-label="Search new hires" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="tbl-wrap"><table>
        <thead><tr><th>Name</th><th>Role</th><th>Progress</th><th>Status</th><th>Started</th><th>Manager</th></tr></thead>
        <tbody>
          {list.length ? list.map((e) => (
            <tr key={e.id} className="click" tabIndex={0} onClick={() => nav("/employee/" + e.id)} onKeyDown={(ev) => ev.key === "Enter" && nav("/employee/" + e.id)}>
              <td><b>{e.name}</b></td><td>{e.roleName}</td>
              <td><div className="prog"><Bar pct={e.percentComplete} warn={e.status === "behind"} /><span>{e.percentComplete}%</span></div></td>
              <td><StatusBadge status={e.status} extra={e.daysBehind ? ` (${e.daysBehind}d)` : ""} />{e.pendingSignoff ? <span className="muted small"> {e.pendingSignoff} to sign off</span> : null}</td>
              <td>{fmtDate(e.startedAt)}</td>
              <td>{e.managerName || (user.role === "manager" ? <button className="btn ghost sm" onClick={(ev) => claim(ev, e.id)}>Add to my team</button> : <span className="muted">Unassigned</span>)}</td>
            </tr>
          )) : <tr><td colSpan={6} className="empty">{emps.length ? "No one matches that filter." : "No new hires yet - they'll appear here once they sign up."}</td></tr>}
        </tbody></table></div>
    </>
  );
}
