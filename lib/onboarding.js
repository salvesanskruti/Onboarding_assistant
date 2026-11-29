/**
 * Onboarding engine: turns a template + an employee's saved progress into a
 * checklist with real completion rules.
 *
 * A task is finished only through its *process*:
 *   - every step must be ticked (tasks without steps are ticked directly)
 *   - if the task requires sign-off, a manager/admin must then verify it
 *
 * task states: todo -> in_progress -> pending_signoff -> done
 */
function findTask(template, taskId) {
  for (let d = 0; d < template.days.length; d++) {
    const task = template.days[d].tasks.find((t) => t.id === taskId);
    if (task) return { task, dayIdx: d };
  }
  return null;
}

function blankProgress() { return { steps: [], done: false, note: "", doneAt: null, signoff: null }; }

function taskState(task, prog) {
  const p = prog || blankProgress();
  const steps = task.steps || [];
  const submitted = steps.length ? steps.every((_, i) => !!p.steps[i]) : !!p.done;
  const verified = submitted && (!task.requiresSignoff || !!p.signoff);
  const started = steps.some((_, i) => !!p.steps[i]);
  const state = verified ? "done" : submitted ? "pending_signoff" : started ? "in_progress" : "todo";
  return { state, submitted, verified };
}

function buildChecklist(user, template) {
  const days = template.days.map((day) => ({
    label: day.label,
    tasks: day.tasks.map((task) => {
      const p = user.progress[task.id] || blankProgress();
      const { state } = taskState(task, p);
      return {
        id: task.id, title: task.title, desc: task.desc || "",
        requiresSignoff: !!task.requiresSignoff,
        steps: (task.steps || []).map((text, i) => ({ text, done: !!p.steps[i] })),
        note: p.note || "", state, doneAt: p.doneAt,
        signoff: p.steps.length < (task.steps || []).length ? null : p.signoff, // stale once steps were added
      };
    }),
  }));
  return days;
}

// Progress + on-track / behind-schedule status.
// Pace uses *submitted* tasks so an employee isn't flagged behind just
// because a manager hasn't signed something off yet.
function summarize(user, template) {
  const totalDays = template.days.length;
  const elapsed = Math.max(0, Math.floor((Date.now() - new Date(user.startedAt)) / 86400000));
  const expectedDayIndex = Math.min(elapsed, totalDays - 1);

  let total = 0, verified = 0, submitted = 0, pending = 0, lastSubmittedDay = -1;
  template.days.forEach((day, dayIdx) => {
    let dayAllSubmitted = true;
    day.tasks.forEach((task) => {
      total++;
      const s = taskState(task, user.progress[task.id]);
      if (s.verified) verified++;
      if (s.submitted) submitted++; else dayAllSubmitted = false;
      if (s.state === "pending_signoff") pending++;
    });
    if (dayAllSubmitted && day.tasks.length) lastSubmittedDay = dayIdx;
  });

  let status;
  if (total && verified === total) status = "complete";
  else if (total && submitted === total) status = "awaiting_signoff";
  else if (lastSubmittedDay + 1 < expectedDayIndex) status = "behind";
  else status = "on_track";

  return {
    status, doneTasks: verified, totalTasks: total, pendingSignoff: pending,
    percentComplete: total ? Math.round((verified / total) * 100) : 0,
    calendarDaysElapsed: elapsed, expectedDayIndex,
    daysBehind: status === "behind" ? expectedDayIndex - (lastSubmittedDay + 1) : 0,
  };
}

function ensureProgress(user, task) {
  const p = user.progress[task.id] || (user.progress[task.id] = blankProgress());
  const n = (task.steps || []).length;
  if (p.steps.length < n && p.signoff) p.signoff = null; // new steps must be re-verified
  while (p.steps.length < n) p.steps.push(false);   // template gained steps
  p.steps.length = n;                                // template lost steps
  return p;
}

// Employee ticks a step (or the task itself when it has no steps).
function toggle(user, task, stepIdx) {
  const p = ensureProgress(user, task);
  if ((task.steps || []).length) {
    if (!Number.isInteger(stepIdx) || stepIdx < 0 || stepIdx >= task.steps.length) return false;
    p.steps[stepIdx] = !p.steps[stepIdx];
  } else {
    p.done = !p.done;
  }
  const { submitted } = taskState(task, p);
  p.doneAt = submitted ? (p.doneAt || new Date().toISOString()) : null;
  if (!submitted) p.signoff = null; // undoing work withdraws any earlier sign-off
  return true;
}

function setNote(user, task, note) {
  ensureProgress(user, task).note = String(note || "").slice(0, 1000);
}

function signoff(user, task, approve, actor) {
  const p = ensureProgress(user, task);
  const { submitted } = taskState(task, p);
  if (!task.requiresSignoff) return "This task doesn't need sign-off";
  if (approve && !submitted) return "The employee hasn't finished every step yet";
  p.signoff = approve ? { by: actor.id, byName: actor.name, at: new Date().toISOString() } : null;
  return null;
}

module.exports = { findTask, taskState, buildChecklist, summarize, toggle, setNote, signoff };
