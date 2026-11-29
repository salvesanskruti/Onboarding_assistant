import { useAuth } from "../auth.jsx";
import { api } from "../api.js";
import { useLoad, Loading, Empty, Bar, StatusBadge, useToast } from "../ui.jsx";
import Checklist from "../components/Checklist.jsx";
import ChatPanel from "../components/ChatPanel.jsx";

export default function Onboarding() {
  const { user } = useAuth();
  const toast = useToast();
  const s = useLoad(() => api("/me"));
  if (s.loading || s.error) return <Loading s={s} />;
  const data = s.data;
  if (!data.template) return <Empty>No onboarding template is assigned to you yet. Ask an admin to assign one.</Empty>;
  const sum = data.summary;

  const step = async (id, idx) => {
    try { s.setData(await api(`/me/tasks/${id}/toggle`, { method: "POST", body: { step: idx } })); }
    catch (e) { toast(e.message, true); }
  };
  const note = async (id, text) => {
    try { s.setData(await api(`/me/tasks/${id}/note`, { method: "PUT", body: { note: text } })); toast("Note saved"); }
    catch (e) { toast(e.message, true); }
  };

  return (
    <>
      <div className="page-head"><div>
        <h1>Hi {user.name.split(" ")[0]}, here's your path</h1>
        <p className="sub">{data.template.name} - day {sum.calendarDaysElapsed + 1} since you started. Open a task to see the steps that complete it.</p>
      </div></div>
      <div className="ob">
        <div>
          <div className="card banner">
            <div className="pct">{sum.percentComplete}%</div>
            <div className="mid"><Bar pct={sum.percentComplete} warn={sum.status === "behind"} />
              <div className="muted small">{sum.doneTasks} of {sum.totalTasks} tasks complete{sum.pendingSignoff ? ` - ${sum.pendingSignoff} awaiting sign-off` : ""}</div></div>
            <StatusBadge status={sum.status} extra={sum.daysBehind ? ` (${sum.daysBehind}d)` : ""} />
          </div>
          <Checklist days={data.days} mode="employee" onStep={step} onNote={note} />
        </div>
        <ChatPanel />
      </div>
    </>
  );
}
