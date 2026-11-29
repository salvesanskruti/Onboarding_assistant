require("dotenv").config();
const express = require("express");
const path = require("path");
const { requireAuth, requireRole } = require("./lib/auth");
const { seed } = require("./lib/seed");

const app = express();
// File uploads arrive as base64 JSON: allow a bigger body on this one path, and only for signed-in managers/admins.
app.use("/api/docs/upload", requireAuth, requireRole("manager", "admin"), express.json({ limit: "15mb" }));
app.use(express.json({ limit: "100kb" }));
// Serves the built React app (run `npm run build` first). In dev use `npm run dev:client` (Vite on :5173).
const DIST = path.join(__dirname, "frontend", "dist");
app.use(express.static(DIST));

// Public
app.use("/api/auth", require("./routes/auth"));

// Everything below needs a valid JWT; role checks live in each router.
app.use("/api", requireAuth);
app.use("/api/me", require("./routes/me"));           // employee
app.use("/api/docs", require("./routes/docs"));       // all roles (write = manager/admin)
app.use("/api/ask", require("./routes/ask"));         // all roles
app.use("/api/manage", require("./routes/manage"));   // manager + admin
app.use("/api/admin", require("./routes/admin"));     // admin only

app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
// SPA fallback (the app uses hash routing, so this only serves index.html for "/")
app.get("*", (req, res, next) => res.sendFile(path.join(DIST, "index.html"), (e) => e && next()));
app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "Request body isn't valid JSON" });
  if (err && err.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

const PORT = process.env.PORT || 3000;
seed().then(() => {
  app.listen(PORT, () => console.log(`Onboarding assistant running at http://localhost:${PORT}`));
});