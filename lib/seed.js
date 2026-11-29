// First-run seed: creates an admin (always) and, unless SEED_DEMO=false,
// a demo manager plus two demo employees so the dashboards aren't empty.
const store = require("./store");
const { hashPassword } = require("./auth");

async function seed() {
  if (store.listUsers().length) return;
  const pw = process.env.SEED_PASSWORD || "ChangeMe123!";
  const hash = await hashPassword(pw);
  const day = 86400000;
  const ago = (d) => new Date(Date.now() - d * day).toISOString();

  const admin = store.createUser({ name: "Alex Admin", email: "admin@example.com", passwordHash: hash, role: "admin" });
  console.log(`[seed] admin@example.com / ${pw}`);
  if (process.env.SEED_DEMO === "false") return;

  const mgr = store.createUser({ name: "Maya Manager", email: "manager@example.com", passwordHash: hash, role: "manager" });
  const keys = Object.keys(store.readTemplates());
  const mk = (name, email, key, started, managerId) =>
    store.createUser({ name, email, passwordHash: hash, role: "employee", templateKey: key, startedAt: ago(started), managerId });

  // Sam: 3 days in, has only done part of day 1 -> "behind"
  const sam = mk("Sam Employee", "employee@example.com", keys[0], 3, mgr.id);
  // Priya: on pace, has finished day 1 and is waiting on a sign-off
  const priya = mk("Priya Patel", "priya@example.com", keys[1] || keys[0], 1, mgr.id);

  const tick = (u, tplKey, taskIdx, n) => {
    const task = store.getTemplate(tplKey).days.flatMap((d) => d.tasks)[taskIdx];
    u.progress[task.id] = { steps: task.steps.map((_, i) => i < n), done: false, note: "", doneAt: n >= task.steps.length ? new Date().toISOString() : null, signoff: null };
  };
  tick(sam, sam.templateKey, 0, 4); tick(sam, sam.templateKey, 1, 2); store.saveUser(sam);
  [0, 1, 2].forEach((i) => tick(priya, priya.templateKey, i, 99)); store.saveUser(priya);
  console.log("[seed] demo manager@example.com, employee@example.com, priya@example.com created");
}

module.exports = { seed };
