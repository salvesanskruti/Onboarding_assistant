// Employee's own onboarding: checklist, step ticking, notes.
const router = require("express").Router();
const store = require("../lib/store");
const ob = require("../lib/onboarding");
const { publicUser, requireRole } = require("../lib/auth");

router.use(requireRole("employee"));

function view(user) {
  const template = store.getTemplate(user.templateKey);
  if (!template) return { user: publicUser(user), template: null, days: [], summary: null };
  return {
    user: publicUser(user),
    template: { key: user.templateKey, name: template.name },
    days: ob.buildChecklist(user, template),
    summary: ob.summarize(user, template),
  };
}

router.get("/", (req, res) => res.json(view(req.user)));

function withTask(req, res, fn) {
  const template = store.getTemplate(req.user.templateKey);
  const found = template && ob.findTask(template, req.params.taskId);
  if (!found) return res.status(404).json({ error: "Task not found" });
  const err = fn(found.task);
  if (err) return res.status(400).json({ error: err });
  store.saveUser(req.user);
  res.json(view(req.user));
}

// Tick a step { step: 2 }, or the task itself when it has no steps { step: null }
router.post("/tasks/:taskId/toggle", (req, res) =>
  withTask(req, res, (task) => (ob.toggle(req.user, task, req.body.step) ? null : "Invalid step")));

router.put("/tasks/:taskId/note", (req, res) =>
  withTask(req, res, (task) => { ob.setNote(req.user, task, req.body.note); return null; }));

module.exports = router;
