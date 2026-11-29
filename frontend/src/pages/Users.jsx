import { useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useLoad, Loading, fmtDate, useToast } from "../ui.jsx";

const ROLES = ["employee", "manager", "admin"];

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const s = useLoad(() => Promise.all([api("/admin/users"), api("/admin/templates")]));
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "employee" });
  const [err, setErr] = useState("");
  if (s.loading || s.error) return <Loading s={s} />;
  const [users, templates] = s.data;
  const managers = users.filter((u) => u.role !== "employee");
  const refresh = async () => s.setData([await api("/admin/users"), templates]);

  async function add(e) {
    e.preventDefault(); setErr("");
    try { await api("/admin/users", { method: "POST", body: form }); await refresh(); setForm({ name: "", email: "", password: "", role: "employee" }); toast("User added"); }
    catch (ex) { setErr(ex.message); }
  }
  async function patch(u, field, value) {
    try { await api("/admin/users/" + u.id, { method: "PATCH", body: { [field]: value } }); toast("Updated"); }
    catch (ex) { toast(ex.message, true); }
    await refresh();
  }
  async function remove(u) {
    if (!confirm(`Delete ${u.name}? Their onboarding progress is removed too.`)) return;
    try { await api("/admin/users/" + u.id, { method: "DELETE" }); await refresh(); toast("User deleted"); }
    catch (ex) { toast(ex.message, true); }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="page-head"><div><h1>Users</h1>
        <p className="sub">Roles decide what people can see. Employees follow a template; managers see their own team; admins see and change everything.</p></div></div>
      <form className="card form-row" onSubmit={add} noValidate>
        <label className="field"><span>Name</span><input type="text" value={form.name} onChange={set("name")} required /></label>
        <label className="field"><span>Email</span><input type="email" value={form.email} onChange={set("email")} required /></label>
        <label className="field"><span>Temporary password</span><input type="password" minLength={8} autoComplete="new-password" value={form.password} onChange={set("password")} required /></label>
        <label className="field"><span>Role</span><select style={{ width: "100%", padding: "10px 8px" }} value={form.role} onChange={set("role")}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
        <button className="btn" type="submit">Add user</button>
      </form>
      <div className="err" role="alert">{err}</div>
      <div className="tbl-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Onboarding template</th><th>Manager</th><th>Joined</th><th></th></tr></thead>
        <tbody>{users.map((u) => {
          const isMe = u.id === me.id, emp = u.role === "employee";
          return (
            <tr key={u.id}>
              <td><b>{u.name}</b>{isMe && <span className="muted small"> (you)</span>}</td><td>{u.email}</td>
              <td><select aria-label={`Role for ${u.name}`} value={u.role} onChange={(e) => patch(u, "role", e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></td>
              <td>{emp ? <select aria-label={`Template for ${u.name}`} value={u.templateKey || ""} onChange={(e) => patch(u, "templateKey", e.target.value)}>{templates.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</select> : <span className="muted">-</span>}</td>
              <td>{emp ? <select aria-label={`Manager for ${u.name}`} value={u.managerId || ""} onChange={(e) => patch(u, "managerId", e.target.value)}><option value="">Unassigned</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select> : <span className="muted">-</span>}</td>
              <td>{fmtDate(u.startedAt)}</td>
              <td>{!isMe && <button className="btn danger sm" onClick={() => remove(u)}>Delete</button>}</td>
            </tr>
          );
        })}</tbody></table></div>
    </>
  );
}
