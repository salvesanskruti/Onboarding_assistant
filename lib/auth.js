const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const store = require("./store");

// JWT secret: use JWT_SECRET if set, otherwise generate one once and keep it
// in data/.jwt_secret so logins survive restarts. Set JWT_SECRET in production.
function getSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(__dirname, "..", "data", ".jwt_secret");
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, crypto.randomBytes(48).toString("hex"), { mode: 0o600 });
    console.warn("[auth] JWT_SECRET not set - generated one in data/.jwt_secret. Set JWT_SECRET in production.");
  }
  return fs.readFileSync(file, "utf8").trim();
}
const SECRET = getSecret();
const EXPIRES = process.env.JWT_EXPIRES_IN || "8h";

const hashPassword = (pw) => bcrypt.hash(pw, 10);
// When the email is unknown we still run a bcrypt compare (against a throwaway
// hash) so response time doesn't reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const checkPassword = async (pw, hash) => (await bcrypt.compare(pw, hash || DUMMY_HASH)) && !!hash;
const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, SECRET, { algorithm: "HS256", expiresIn: EXPIRES });

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role,
  managerId: u.managerId, templateKey: u.templateKey, startedAt: u.startedAt,
});

// Verifies the bearer token, then loads the user from the store on every
// request - so a deleted user or a role change takes effect immediately.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Not signed in" });
  try {
    const payload = jwt.verify(token, SECRET, { algorithms: ["HS256"] });
    const user = store.getUser(payload.sub);
    if (!user) return res.status(401).json({ error: "Account no longer exists" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please sign in again" });
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "You don't have access to this" });

// Which employees may this person view / act on?
// admin: everyone. manager: their own reports plus unassigned employees.
function canManage(actor, employee) {
  if (!employee || employee.role !== "employee") return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && (!employee.managerId || employee.managerId === actor.id);
}

// Tiny in-memory limiter for the login endpoint (5 failures / 15 min per ip+email).
const fails = new Map();
function loginLimiter(req, res, next) {
  const key = req.ip + "|" + String(req.body && req.body.email || "").toLowerCase();
  const rec = fails.get(key);
  if (rec && rec.count >= 5 && Date.now() - rec.first < 15 * 60 * 1000) {
    return res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
  }
  req.recordFailure = () => {
    const r = fails.get(key);
    if (!r || Date.now() - r.first > 15 * 60 * 1000) fails.set(key, { count: 1, first: Date.now() });
    else r.count++;
  };
  req.clearFailures = () => fails.delete(key);
  next();
}

module.exports = { hashPassword, checkPassword, signToken, publicUser, requireAuth, requireRole, canManage, loginLimiter };
