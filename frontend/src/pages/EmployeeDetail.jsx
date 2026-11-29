import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useLoad, Loading, Bar, StatusBadge, fmtDate, useToast } from "../ui.jsx";
import Checklist from "../components/Checklist.jsx";

export default function EmployeeDetail() {
  const { id } = useParams();
  const toast = useToast();
  const s = useLoad(() => api(`/manage/employees/${id}`), [id]);

  async function signoff(taskId, approve) {
    try { s.setData(await api(`/manage/employees/${id}/tasks/${taskId}/signoff`, { method: "POST", body: { approve } })); toast(approve ? "Signed off" : "Sign-off withdrawn"); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <Link className="back" to="/dashboard">Back to overview</Link>
      {s.loading || s.error ? <Loading s={s} /> : (() => {
        const { employee: e, days } = s.data;
        return (
          <>
            <div className="page-head"><div><h1>{e.name}</h1>
              <p className="sub">{e.roleName} - started {fmtDate(e.startedAt)} - {e.managerName ? "reports to " + e.managerName : "no manager assigned"} - {e.email}</p></div>
              <div><StatusBadge status={e.status} extra={e.daysBehind ? ` (${e.daysBehind}d)` : ""} /></div></div>
            <div className="card banner">
              <div className="pct">{e.percentComplete}%</div>
              <div className="mid"><Bar pct={e.percentComplete} warn={e.status === "behind"} />
                <div className="muted small">{e.doneTasks} of {e.totalTasks} tasks verified complete{e.pendingSignoff ? ` - ${e.pendingSignoff} waiting for your sign-off` : ""}</div></div>
            </div>
            <Checklist days={days} mode="manager" onSignoff={signoff} />
          </>
        );
      })()}
    </>
  );
}
