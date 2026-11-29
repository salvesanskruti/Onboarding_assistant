// Manager / admin: employee progress, sign-off, analytics, question log.
const router = require("express").Router();
const store = require("../lib/store");
const ob = require("../lib/onboarding");
const { requireRole, canManage } = require("../lib/auth");

router.use(requireRole("manager", "admin"));

const visibleEmployees = (actor) => store.listUsers().filter((u) => canManage(actor, u));

function row(u) {
  const tpl = store.getTemplate(u.templateKey);
  const mgr = u.managerId ? store.getUser(u.managerId) : null;
  return {
    id: u.id, name: u.name, email: u.email, startedAt: u.startedAt,
    templateKey: u.templateKey, roleName: tpl ? tpl.name : "(no template)",
    managerId: u.managerId, managerName: mgr ? mgr.name : null,
    ...(tpl ? ob.summarize(u, tpl) : { status: "on_track", percentComplete: 0, doneTasks: 0, totalTasks: 0, pendingSignoff: 0, daysBehind: 0 }),
  };
}

router.get("/employees", (req, res) => res.json(visibleEmployees(req.user).map(row)));

router.get("/employees/:id", (req, res) => {
  const u = store.getUser(req.params.id);
  if (!canManage(req.user, u)) return res.status(404).json({ error: "Employee not found" });
  const tpl = store.getTemplate(u.templateKey);
  res.json({ employee: row(u), days: tpl ? ob.buildChecklist(u, tpl) : [] });
});

// Verify (or withdraw verification of) a finished task
router.post("/employees/:id/tasks/:taskId/signoff", (req, res) => {
  const u = store.getUser(req.params.id);
  if (!canManage(req.user, u)) return res.status(404).json({ error: "Employee not found" });
  const tpl = store.getTemplate(u.templateKey);
  const found = tpl && ob.findTask(tpl, req.params.taskId);
  if (!found) return res.status(404).json({ error: "Task not found" });
  const err = ob.signoff(u, found.task, req.body.approve !== false, req.user);
  if (err) return res.status(400).json({ error: err });
  store.saveUser(u);
  res.json({ employee: row(u), days: ob.buildChecklist(u, tpl) });
});

// A manager takes an unassigned employee onto their team
router.post("/employees/:id/claim", (req, res) => {
  const u = store.getUser(req.params.id);
  if (!canManage(req.user, u) || u.managerId) return res.status(400).json({ error: "Can't claim this employee" });
  u.managerId = req.user.id;
  store.saveUser(u);
  res.json({ employee: row(u) });
});

// Completion analytics across the people this user can see
router.get("/analytics", (req, res) => {
  const emps = visibleEmployees(req.user);
  const rows = emps.map(row);
  const statusCounts = { on_track: 0, behind: 0, awaiting_signoff: 0, complete: 0 };
  rows.forEach((r) => { statusCounts[r.status] = (statusCounts[r.status] || 0) + 1; });

  const byTemplate = {}, taskStats = {};
  emps.forEach((u, i) => {
    const tpl = store.getTemplate(u.templateKey);
    if (!tpl) return;
    const t = (byTemplate[u.templateKey] ||= { key: u.templateKey, name: tpl.name, employees: 0, sum: 0 });
    t.employees++; t.sum += rows[i].percentComplete;
    tpl.days.forEach((d, di) => d.tasks.forEach((task) => {
      const s = (taskStats[u.templateKey + ":" + task.id] ||= { title: task.title, templateName: tpl.name, day: di + 1, done: 0, total: 0 });
      s.total++;
      if (ob.taskState(task, u.progress[task.id]).verified) s.done++;
    }));
  });

  const qs = store.listQuestions();
  const unanswered = qs.filter((q) => !q.matched && !q.resolved).length;
  res.json({
    totalEmployees: rows.length,
    avgCompletion: rows.length ? Math.round(rows.reduce((a, r) => a + r.percentComplete, 0) / rows.length) : 0,
    statusCounts,
    pendingSignoffs: rows.reduce((a, r) => a + r.pendingSignoff, 0),
    templates: Object.values(byTemplate).map((t) => ({ key: t.key, name: t.name, employees: t.employees, avgCompletion: Math.round(t.sum / t.employees) })),
    slowestTasks: Object.values(taskStats).map((s) => ({ ...s, rate: Math.round((s.done / s.total) * 100) }))
      .sort((a, b) => a.rate - b.rate || a.day - b.day).slice(0, 5),
    questions: { total: qs.length, unanswered, unmatchedRate: qs.length ? Math.round((qs.filter((q) => !q.matched).length / qs.length) * 100) : 0 },
  });
});

// Unanswered-question log
router.get("/questions", (req, res) =>
  res.json(store.listQuestions({ unmatchedOnly: req.query.unmatched === "true" })));

router.post("/questions/:id/resolve", (req, res) => {
  const q = store.resolveQuestion(req.params.id, req.body.resolved !== false);
  q ? res.json(q) : res.status(404).json({ error: "Question not found" });
});

module.exports = router;
