# Onboard - role-based employee onboarding platform

Task assignment, onboarding workflows, and progress tracking, with an AI assistant that answers new-hire questions from your company docs.

- **JWT authentication + RBAC** - three roles (Employee, Manager, Admin); every API route is protected and role-checked on the server.
- **Onboarding that has to be *done*, not just ticked** - each task has a process: steps to finish, an optional note, and optional manager sign-off.
- **Dynamic onboarding templates** - admins build and edit day-by-day workflows in the UI.
- **Document search** - a Docs page with ranked search; managers write docs, and the assistant answers from them.
- **Manager/admin dashboards** - completion analytics, per-person progress, on-track / behind-schedule status.
- **Unanswered-question log** - every question is logged; the ones no doc matched become a to-do list of docs to write. Publishing (or editing) a doc closes the question it was written for *and* any other open question it now answers.

## Run it

```bash
npm install
cp .env.example .env      # set JWT_SECRET and GEMINI_API_KEY
npm run build             # builds the React frontend into frontend/dist
npm start                 # http://localhost:3000

# development (hot reload): run `npm start` in one terminal and `npm run dev:client` in another -> http://localhost:5173
```

First run seeds these accounts (password `ChangeMe123!`, or `SEED_PASSWORD`):

| Email | Role |
|---|---|
| admin@example.com | Admin |
| manager@example.com | Manager |
| employee@example.com | Employee (3 days in, behind pace) |
| priya@example.com | Employee (on pace, waiting on a sign-off) |

**Change the passwords, or set `SEED_DEMO=false` (admin only), before real use.**
Without a Gemini key the assistant still works: it falls back to showing the best-matching doc excerpt.

## Who can do what

| | Employee | Manager | Admin |
|---|:-:|:-:|:-:|
| Own onboarding checklist, steps, notes | yes | | |
| Ask the assistant, search/read docs | yes | yes | yes |
| See new hires' progress, analytics | | own team + unassigned | everyone |
| Sign off tasks | | yes | yes |
| Question log, write/edit docs | | yes | yes |
| Delete docs, manage templates, users, roles | | | yes |

Self sign-up always creates an **Employee**. Only an admin can create managers and admins or change roles. A manager sees their own reports plus employees nobody manages yet (with an "Add to my team" button); admins can assign managers on the Users page. Permissions are re-checked against the database on every request, so a role change or deleted account takes effect immediately.

## How a task gets completed

A task is finished through its process, not a single click:

1. The employee ticks every **step** (a task with no steps is ticked directly) and can add a note.
2. If the task **requires sign-off**, it moves to *Awaiting sign-off* and a manager verifies it.
3. Only then does it count toward completion (`todo -> in progress -> awaiting sign-off -> done`).

Un-ticking a step withdraws any earlier sign-off, and so does an admin adding a step to the template afterwards (the new step has to be verified too). For pace, tasks awaiting sign-off count as submitted, so nobody is flagged *behind* because a manager hasn't got to it yet.

## Status logic

Each template day maps to roughly one calendar day since the start date. An employee is **Behind schedule** when the last day they fully submitted is more than one day short of where they should be; **Awaiting sign-off** when everything is submitted but not all verified; **Complete** when everything is verified. See `lib/onboarding.js` (swap in business-day math if needed).

## Project structure

```
server.js              Express app, mounts routers behind JWT auth
routes/                auth, me (employee), manage (manager+admin), admin, docs, ask
lib/
  auth.js              JWT, bcrypt, requireAuth / requireRole / canManage, login rate limit
  onboarding.js        task states, sign-off, progress + on-track logic
  store.js             JSON-file storage (users, templates, questions)
  retrieval.js         doc loading, RAG retrieval, ranked search, doc CRUD
  gemini.js            Gemini API call
  seed.js              first-run accounts
data/
  templates.seed.json  starter templates (copied to templates.json on first run)
  docs/*.md            company docs
frontend/              React (Vite) single-page app; built to frontend/dist and served by Express
```

## API

All routes except `/api/auth/*` need `Authorization: Bearer <token>`.

| Route | Roles | Purpose |
|---|---|---|
| POST `/api/auth/register`, `/login` · GET `/api/auth/me`, `/roles` | public / any | Sign up, sign in, current user |
| GET `/api/me` | employee | Own checklist + status |
| POST `/api/me/tasks/:id/toggle` `{step}` · PUT `/api/me/tasks/:id/note` | employee | Tick a step / save a note |
| GET `/api/docs?q=` · GET `/api/docs/:id` | any | Search / read |
| POST `/api/docs` · PUT `/api/docs/:id` | manager, admin | Write docs |
| DELETE `/api/docs/:id` | admin | |
| POST `/api/ask` `{question}` | any | Answer from docs (logged) |
| GET `/api/manage/employees` · `/employees/:id` · `/analytics` | manager, admin | Progress + analytics |
| POST `/api/manage/employees/:id/tasks/:taskId/signoff` `{approve}` | manager, admin | Verify a task |
| POST `/api/manage/employees/:id/claim` | manager | Take on an unassigned hire |
| GET `/api/manage/questions?unmatched=true` · POST `.../:id/resolve` | manager, admin | Question log |
| GET/POST/PATCH/DELETE `/api/admin/users` | admin | Users, roles, managers |
| GET/POST/PUT/DELETE `/api/admin/templates` | admin | Onboarding templates |

## Before production

- Set a strong `JWT_SECRET`; serve over HTTPS. Tokens live in `localStorage` (8h expiry) - if you need stricter XSS protection, move them to an httpOnly cookie and add CSRF protection.
- JSON-file storage is fine for one small instance. To scale, swap the functions in `lib/store.js` for Postgres/MySQL - nothing else touches the files.
- The login limiter is in-memory (per process). Use a shared store if you run several instances.
- For hundreds of docs, replace `retrieveDocs()` in `lib/retrieval.js` with embedding search; the rest expects the same `{ id, title, text }` shape.
- Existing `data/employees.json` from the previous version is no longer used (employees now have accounts).
"# Onboarding_assistant" 
