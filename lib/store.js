const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA = path.join(__dirname, "..", "data");
const F = {
  users: path.join(DATA, "users.json"),
  templates: path.join(DATA, "templates.json"),
  questions: path.join(DATA, "questions.json"),
  seed: path.join(DATA, "templates.seed.json"),
};

function read(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
// Write to a temp file then rename, so a crash mid-write can't corrupt the data.
function write(file, data) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
const newId = () => crypto.randomBytes(6).toString("hex");

// --- Users -------------------------------------------------------------
const readUsers = () => read(F.users, {});
const listUsers = () => Object.values(readUsers());
const getUser = (id) => readUsers()[id] || null;
const getUserByEmail = (email) =>
  listUsers().find((u) => u.email === String(email || "").trim().toLowerCase()) || null;

function createUser({ name, email, passwordHash, role = "employee", templateKey = null, managerId = null, startedAt }) {
  const users = readUsers();
  const id = newId();
  users[id] = {
    id, name, email: email.trim().toLowerCase(), passwordHash, role,
    managerId, templateKey, progress: {},
    startedAt: startedAt || new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  write(F.users, users);
  return users[id];
}
function saveUser(user) {
  const users = readUsers();
  users[user.id] = user;
  write(F.users, users);
  return user;
}
function deleteUser(id) {
  const users = readUsers();
  delete users[id];
  Object.values(users).forEach((u) => { if (u.managerId === id) u.managerId = null; });
  write(F.users, users);
}

// --- Templates (editable onboarding workflows) --------------------------
function readTemplates() {
  if (!fs.existsSync(F.templates)) write(F.templates, read(F.seed, {}));
  return read(F.templates, {});
}
const getTemplate = (key) => readTemplates()[key] || null;
function saveTemplate(key, tpl) {
  const all = readTemplates();
  all[key] = tpl;
  write(F.templates, all);
  return tpl;
}
function deleteTemplate(key) {
  const all = readTemplates();
  delete all[key];
  write(F.templates, all);
}

// --- Question log --------------------------------------------------------
const readQuestions = () => read(F.questions, []);
function logQuestion({ employeeId, employeeName, question, matched, sources }) {
  const qs = readQuestions();
  qs.unshift({
    id: newId(), employeeId, employeeName, question, matched, sources,
    resolved: false, askedAt: new Date().toISOString(),
  });
  write(F.questions, qs.slice(0, 1000));
}
function listQuestions({ unmatchedOnly = false, includeResolved = true } = {}) {
  let qs = readQuestions();
  if (unmatchedOnly) qs = qs.filter((q) => !q.matched);
  if (!includeResolved) qs = qs.filter((q) => !q.resolved);
  return qs;
}
function resolveQuestion(id, resolved = true) {
  const qs = readQuestions();
  const q = qs.find((x) => x.id === id);
  if (!q) return null;
  q.resolved = resolved;
  write(F.questions, qs);
  return q;
}

module.exports = {
  newId, listUsers, getUser, getUserByEmail, createUser, saveUser, deleteUser,
  readTemplates, getTemplate, saveTemplate, deleteTemplate,
  logQuestion, listQuestions, resolveQuestion,
};
