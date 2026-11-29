import { createContext, useContext, useState, useCallback, useEffect, useRef, Fragment } from "react";

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
export const STATUS = { on_track: "On track", behind: "Behind schedule", awaiting_signoff: "Awaiting sign-off", complete: "Complete" };
export const TASK_STATE = { todo: "Not started", in_progress: "In progress", pending_signoff: "Awaiting sign-off", done: "Done" };

export const StatusBadge = ({ status, extra }) => <span className={`badge ${status}`}>{STATUS[status] || status}{extra}</span>;
export const Bar = ({ pct, warn }) => <div className={"bar" + (warn ? " warn" : "")}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
export const Empty = ({ children }) => <div className="empty">{children}</div>;

/* ---- data loading hook ---- */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const run = useCallback(() => {
    let live = true;
    fn().then((data) => live && setState({ data, error: null, loading: false }))
        .catch((error) => live && setState({ data: null, error, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line
  }, deps);
  useEffect(run, [run]);
  const setData = (data) => setState((s) => ({ ...s, data }));
  return { ...state, reload: run, setData };
}
export const Loading = ({ s }) => s.loading ? <Empty>Loading...</Empty> : s.error ? <Empty>{s.error.message}</Empty> : null;

/* ---- toast ---- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const timer = useRef();
  const toast = useCallback((msg, bad) => {
    setT({ msg, bad }); clearTimeout(timer.current); timer.current = setTimeout(() => setT(null), 2800);
  }, []);
  return <ToastCtx.Provider value={toast}>{children}{t && <div className={"toast" + (t.bad ? " bad" : "")} role="status">{t.msg}</div>}</ToastCtx.Provider>;
}

/* ---- tiny markdown (headings, bullets, **bold**, `code`) rendered as React nodes, no innerHTML ---- */
function inline(s) {
  return s.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("`") && p.endsWith("`") && p.length > 1 ? <code key={i}>{p.slice(1, -1)}</code>
    : p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p);
}
export function Markdown({ text }) {
  const out = []; let list = null;
  String(text || "").split("\n").forEach((line, i) => {
    let m;
    if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (!list) { list = []; out.push(<ul key={"u" + i}>{list}</ul>); } list.push(<li key={i}>{inline(m[1])}</li>); return; }
    list = null;
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { const H = "h" + (m[1].length + 1); out.push(<H key={i}>{inline(m[2])}</H>); }
    else if (line.trim()) out.push(<p key={i}>{inline(line)}</p>);
  });
  return <>{out}</>;
}

export function Highlight({ text, query }) {
  const words = String(query || "").toLowerCase().split(/\W+/).filter((w) => w.length >= 2);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return <>{String(text).split(re).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}</>;
}
