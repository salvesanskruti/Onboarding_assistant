// Admin only: users and onboarding templates.
const router = require("express").Router();
const store = require("../lib/store");
const { hashPassword, publicUser, requireRole } = require("../lib/auth");

router.use(requireRole("admin"));
const ROLES = ["employee", "manager", "admin"];

// --- Users ---------------------------------------------------------------
router.get("/users", (req, res) => res.json(store.listUsers().map(publicUser)));

router.post("/users", async (req, res) => {
  const { name, email, password, role, templateKey } = req.body || {};
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "")) return res.status(400).json({ error: "Name and a valid email are required" });
  if (!password || password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
  if (store.getUserByEmail(email)) return res.status(409).json({ error: "That email is already registered" });
  const tpl = role === "employee" ? (store.getTemplate(templateKey) ? templateKey : Object.keys(store.readTemplates())[0]) : null;
  const u = store.createUser({ name: String(name).trim(), email, passwordHash: await hashPassword(password), role, templateKey: tpl });
  res.status(201).json(publicUser(u));
});

router.patch("/users/:id", (req, res) => {
  const u = store.getUser(req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  const { role, templateKey, managerId, name } = req.body || {};
  const admins = store.listUsers().filter((x) => x.role === "admin");

  if (role !== undefined) {
    if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
    if (u.role === "admin" && role !== "admin" && admins.length === 1) return res.status(400).json({ error: "There must be at least one admin" });
    u.role = role;
    if (role === "employee" && !store.getTemplate(u.templateKey)) u.templateKey = Object.keys(store.readTemplates())[0] || null;
  }
  if (templateKey !== undefined) {
    if (!store.getTemplate(templateKey)) return res.status(400).json({ error: "Unknown template" });
    u.templateKey = templateKey;
  }
  if (managerId !== undefined) {
    const m = managerId ? store.getUser(managerId) : null;
    if (managerId && (!m || m.role === "employee")) return res.status(400).json({ error: "Manager must be a manager or admin" });
    u.managerId = managerId || null;
  }
  if (name !== undefined && String(name).trim()) u.name = String(name).trim().slice(0, 80);
  res.json(publicUser(store.saveUser(u)));
});

router.delete("/users/:id", (req, res) => {
  const u = store.getUser(req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  if (u.id === req.user.id) return res.status(400).json({ error: "You can't delete your own account" });
  store.deleteUser(u.id);
  res.json({ ok: true });
});

// --- Onboarding templates -------------------------------------------------
const clean = (s, n) => String(s == null ? "" : s).trim().slice(0, n);

function validateTemplate(body) {
  const name = clean(body.name, 60);
  if (!name) return { error: "Template needs a name" };
  if (!Array.isArray(body.days) || !body.days.length) return { error: "Add at least one day" };
  const days = [];
  for (const d of body.days) {
    const label = clean(d.label, 60);
    if (!label) return { error: "Every day needs a label" };
    if (!Array.isArray(d.tasks) || !d.tasks.length) return { error: `"${label}" needs at least one task` };
    const tasks = [];
    for (const t of d.tasks) {
      const title = clean(t.title, 100);
      if (!title) return { error: `A task in "${label}" has no title` };
      tasks.push({
        id: t.id && /^[\w-]{1,60}$/.test(t.id) ? t.id : "t_" + store.newId(),
        title, desc: clean(t.desc, 300),
        steps: (Array.isArray(t.steps) ? t.steps : []).map((s) => clean(s, 200)).filter(Boolean).slice(0, 12),
        requiresSignoff: !!t.requiresSignoff,
      });
    }
    days.push({ label, tasks });
  }
  const ids = days.flatMap((d) => d.tasks.map((t) => t.id));
  if (new Set(ids).size !== ids.length) return { error: "Duplicate task ids" };
  return { template: { name, desc: clean(body.desc, 120), days } };
}

const usage = (key) => store.listUsers().filter((u) => u.role === "employee" && u.templateKey === key).length;

router.get("/templates", (req, res) =>
  res.json(Object.entries(store.readTemplates()).map(([key, t]) => ({ key, ...t, employees: usage(key) }))));

router.post("/templates", (req, res) => {
  const { error, template } = validateTemplate(req.body || {});
  if (error) return res.status(400).json({ error });
  let key = template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "template";
  const all = store.readTemplates();
  while (all[key]) key += "-" + store.newId().slice(0, 3);
  res.status(201).json({ key, ...store.saveTemplate(key, template) });
});

router.put("/templates/:key", (req, res) => {
  if (!store.getTemplate(req.params.key)) return res.status(404).json({ error: "Template not found" });
  const { error, template } = validateTemplate(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json({ key: req.params.key, ...store.saveTemplate(req.params.key, template) });
});

router.delete("/templates/:key", (req, res) => {
  if (!store.getTemplate(req.params.key)) return res.status(404).json({ error: "Template not found" });
  const n = usage(req.params.key);
  if (n) return res.status(400).json({ error: `${n} employee(s) still use this template - reassign them first` });
  store.deleteTemplate(req.params.key);
  res.json({ ok: true });
});

module.exports = router;
