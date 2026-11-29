import { useState, useEffect } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useAuth, HOME } from "../auth.jsx";

const NAV = {
  employee: [["/my-onboarding", "My onboarding"], ["/docs", "Docs"]],
  manager: [["/dashboard", "Dashboard"], ["/questions", "Questions"], ["/docs", "Docs"]],
  admin: [["/dashboard", "Dashboard"], ["/questions", "Questions"], ["/templates", "Templates"], ["/users", "Users"], ["/docs", "Docs"]],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  if (!user) return <nav className="nav"><div className="nav-in"><Link className="brand" to="/login">onboard<span>.</span></Link></div></nav>;
  const onEmployeePage = pathname.startsWith("/employee/"); // a hire's page belongs to the dashboard
  return (
    <nav className={"nav" + (open ? " open" : "")}>
      <div className="nav-in">
        <Link className="brand" to={HOME[user.role]}>onboard<span>.</span></Link>
        <button className="nav-toggle" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
        <div className="nav-links">
          {NAV[user.role].map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive || (onEmployeePage && to === "/dashboard") ? "active" : "")}>{label}</NavLink>
          ))}
        </div>
        <div className="nav-user">
          <div className="who">{user.name}<small>{user.role}</small></div>
          <button className="btn ghost sm" onClick={logout}>Sign out</button>
        </div>
      </div>
    </nav>
  );
}
