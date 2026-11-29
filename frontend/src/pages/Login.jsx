import { useState, useEffect } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Login() {
  const { login } = useAuth();
  const [reg, setReg] = useState(false);
  const [roles, setRoles] = useState([]);
  const [f, setF] = useState({ name: "", email: "", password: "", templateKey: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api("/auth/roles").then((r) => { setRoles(r); setF((x) => ({ ...x, templateKey: r[0]?.key || "" })); }).catch(() => {}); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const body = reg ? f : { email: f.email, password: f.password };
      login(await api(reg ? "/auth/register" : "/auth/login", { method: "POST", body }));
    } catch (ex) { setErr(ex.message); setBusy(false); }
  }

  return (
    <div className="auth">
      <h1>{reg ? "Create your account" : "Welcome back"}</h1>
      <p className="sub">{reg ? "Tell us your role and we'll build your onboarding path." : "Sign in to pick up your onboarding, or to check on your team."}</p>
      <form className="card" onSubmit={submit} noValidate>
        {reg && <label className="field"><span>Your name</span><input type="text" autoComplete="name" value={f.name} onChange={set("name")} required /></label>}
        <label className="field"><span>Email</span><input type="email" autoComplete="email" value={f.email} onChange={set("email")} required /></label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete={reg ? "new-password" : "current-password"} minLength={reg ? 8 : undefined} value={f.password} onChange={set("password")} required />
          {reg && <small className="muted small">At least 8 characters</small>}</label>
        {reg && <label className="field"><span>Your role</span>
          <select style={{ width: "100%", padding: "10px 12px" }} value={f.templateKey} onChange={set("templateKey")}>
            {roles.map((r) => <option key={r.key} value={r.key}>{r.name} - {r.desc}</option>)}</select></label>}
        <div className="err" role="alert">{err}</div>
        <button className="btn" type="submit" disabled={busy}>{reg ? "Create account" : "Sign in"}</button>
      </form>
      <div className="switch">{reg ? "Already have an account?" : "New here?"}{" "}
        <button type="button" onClick={() => { setReg(!reg); setErr(""); }}>{reg ? "Sign in" : "Create an account"}</button></div>
    </div>
  );
}
