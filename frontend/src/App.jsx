import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth, HOME } from "./auth.jsx";
import Navbar from "./components/Navbar.jsx";
import Login from "./pages/Login.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import EmployeeDetail from "./pages/EmployeeDetail.jsx";
import Questions from "./pages/Questions.jsx";
import Templates from "./pages/Templates.jsx";
import Users from "./pages/Users.jsx";
import { DocsSearch, DocView, DocEditor } from "./pages/Docs.jsx";

// Redirects to /login if signed out, or to the user's home if their role isn't allowed (server enforces this too).
function Guard({ roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return <Outlet />;
}
function Layout() {
  return <><Navbar /><main><Outlet /></main></>;
}
function Root() {
  const { user } = useAuth();
  return <Navigate to={user ? HOME[user.role] : "/login"} replace />;
}

const STAFF = ["manager", "admin"];
export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={user ? <Navigate to={HOME[user.role]} replace /> : <Login />} />
        <Route element={<Guard roles={["employee"]} />}>
          <Route path="/my-onboarding" element={<Onboarding />} />
        </Route>
        <Route element={<Guard roles={STAFF} />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/employee/:id" element={<EmployeeDetail />} />
          <Route path="/questions" element={<Questions />} />
        </Route>
        <Route element={<Guard roles={["admin"]} />}>
          <Route path="/templates" element={<Templates />} />
          <Route path="/users" element={<Users />} />
        </Route>
        <Route element={<Guard />}>
          <Route path="/docs" element={<DocsSearch />} />
          <Route path="/docs/new" element={<DocEditor />} />
          <Route path="/docs/:id" element={<DocView />} />
          <Route path="/docs/:id/edit" element={<DocEditor />} />
        </Route>
        <Route path="*" element={<Root />} />
      </Route>
    </Routes>
  );
}
