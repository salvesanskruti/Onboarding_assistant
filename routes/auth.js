const router = require("express").Router();
const store = require("../lib/store");
const { hashPassword, checkPassword, signToken, publicUser, loginLimiter, requireAuth } = require("../lib/auth");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Public: job roles offered on the sign-up form
router.get("/roles", (req, res) => {
  res.json(Object.entries(store.readTemplates()).map(([key, t]) => ({ key, name: t.name, desc: t.desc })));
});

// Self sign-up always creates an *employee*. Managers/admins are created by an admin.
router.post("/register", async (req, res) => {
  const { name, email, password, templateKey } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Name is required" });
  if (!EMAIL.test(email || "")) return res.status(400).json({ error: "Enter a valid email" });
  if (!password || password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (!store.getTemplate(templateKey)) return res.status(400).json({ error: "Pick a valid role" });
  if (store.getUserByEmail(email)) return res.status(409).json({ error: "That email is already registered" });

  const user = store.createUser({
    name: String(name).trim().slice(0, 80), email,
    passwordHash: await hashPassword(password), role: "employee", templateKey,
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  const user = store.getUserByEmail(email);
  const ok = await checkPassword(String(password || ""), user && user.passwordHash);
  if (!ok) { req.recordFailure(); return res.status(401).json({ error: "Wrong email or password" }); }
  req.clearFailures();
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
