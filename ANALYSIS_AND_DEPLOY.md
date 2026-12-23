# Between Visits — Full Analysis & Deployment Guide

> **Team PRECIGENIX** • Complete status audit of what is built, what is left out, what can be added to v2, and how to deploy cleanly.

---

## 1. What Is Already Built & Verified

### Architecture
- **Dual-Mode Frontend (React 19 + TypeScript + Vite + Tailwind v4 PWA):**
  - **v1 Mode (`VITE_USE_MOCK=true` / Dev Settings toggle):** 100% client-side with Zustand `persist` in `localStorage`. Pre-seeded demo persona (**Arun Sarkar**, age 50, `Telma 40mg` with dose change 7 days ago, `Metformin 500mg`, 6 days of logs + 1 missed night log).
  - **v2 Mode (`VITE_USE_MOCK=false`):** Full JWT-authenticated **FastAPI + PostgreSQL 18** backend exposed via **Cloudflare Tunnel (`cloudflared`)** or **ngrok**, with **Ollama (`llama3:latest`)**, **Gemini**, or **OpenAI** LLM support.
- **Zero-Rewrite Supabase Portability:** SQLAlchemy 2.0 + Alembic migrations (`0001_initial_schema`, `0002_link_failed_attempts`), UUID primary keys, JSONB columns, and `DATABASE_URL`-driven configuration.

### Frontend Features Implemented
- **Route Protection & Confidentiality (`ProtectedRoute.tsx`, `App.tsx`, `Layout.tsx`):**
  - In v2 mode, `/`, `/timeline`, `/meds`, `/doctor`, and `/admin` **all** require authentication and matching role (`patient`, `doctor`, `admin`). Unauthorized users redirect to `/login`; wrong roles redirect to their own role home.
  - Role switcher, Admin icon, severity dot, and bottom nav are hidden when unauthorized in v2 mode.
  - Automatic `401` session clearing and redirect to `/login` (`AUTH_EXPIRED_EVENT`).
  - Logout button and `Sign In` / `Create Account` toggle on `/login`.
- **Patient Views:**
  - **Home (`/`):** Greeting (authenticated user's name in v2), 30-min / 5-min reminder badges, optional browser `Notification` API opt-in (`useDoseReminders.ts`), **Demo: Trigger Due Reminder** toggle, 1-tap **Mark Taken** → 30-Second Check-In modal, **Missed Log Recovery** prompting for exact date/time taken (with future-timestamp guard), live **Doctor Notes** (auto-polling every 30s + manual refresh in v2), and **Link Doctor (QR)** button.
  - **30-Second Check-In & Emergency Escalation (`CheckInModal.tsx`, `EmergencyModal.tsx`):** *"Feeling fine"* vs. *"Something's off"*, preset symptom chips, Web Speech API voice input with fallback, severity selector, full-screen `High`-severity emergency modal (`tel:108`, `tel:112`, Web Audio alarm with mute, simulated spouse SMS/WhatsApp alert, backend emergency audit log).
  - **Medication Manager (`/meds`):** Full add/edit/delete (with confirmation) and **Log Dose Change**, synced directly to PostgreSQL in v2 mode. Strictly NO prescription or meter OCR.
  - **Visit Summary Timeline (`/timeline`):** Auto-computed pattern banner anchored to latest dose change, chronological timeline, and 1-click **Export 1-Page Summary PDF** (`react-to-print` + `@media print`) including adherence stats, *"Feeling Fine"* count, and clinician notes. Synced to PostgreSQL in v2 mode.
  - **QR Linking (`LinkDoctorQrModal.tsx`):** Generates single-use signed JWT QR code (`qrcode.react`) + 6-digit exchange code, clears stale QR on close, copy-token fallback, and **Revoke Doctor Access** button.
- **Doctor Portal (`/doctor`):**
  - Renders real PostgreSQL `linkedPatients` and `selectedSummary` in v2 mode (queue sorted `High` → `Medium` → `Low`).
  - Lazy-loaded **Scan Patient QR** modal (`html5-qrcode` camera scanner + manual paste fallback + 6-digit code input).
  - Manual clinician actions (**Acknowledge**, **Request Earlier Visit**, **Send Note**) persisted via `POST /api/doctor/notes` with real error toasts (no silent swallowing).
  - **Run AI Doctor Review** (`POST /api/doctor-review`) with preview + **Approve & Send to Patient**.
- **Admin Console (`/admin`):**
  - **Users & Roles** table (with `patient_hash`).
  - **Audit Logs** viewer with search box, role filter, full JSON `metadata`, and **`LLM: LIVE` / `LLM: FALLBACK`** badges.
  - **Dev Settings** panel (`USE_MOCK` toggle, `API_BASE_URL`, `/api/health` check, **Reset Demo Data**).
- **Installable & Updatable PWA (`usePwaInstall.ts`, `vite.config.ts`):**
  - PNG icons (`pwa-192x192.png`, `pwa-512x512.png`), `mobile-web-app-capable`, `sw.js` `no-cache` header in `vercel.json`.
  - Top-bar **Install / Update** button (triggers native install prompt, falls back to iOS Share → Add to Home Screen guide, switches to **Update** check when installed).

### Backend Endpoints Implemented (`backend/app/routers/`)
| Group | Endpoints |
|---|---|
| Health | `GET /api/health` (returns HTTP `503` when DB is down) |
| Auth | `POST /api/auth/login` (rate limited, `503` on DB down), `POST /api/auth/register`, `GET /api/auth/me` |
| Admin | `GET /api/admin/users`, `GET /api/admin/audit-logs` (`metadata` serialized cleanly) |
| Linking | `POST /api/links/generate` (auto-cleans expired tokens), `POST /api/links/claim` (5-try lockout), `GET /api/links/patients`, `DELETE /api/links/{patient_hash}` |
| Patient | `GET/POST/PATCH/DELETE /api/medicines`, `POST /api/medicines/{id}/dose-changes`, `POST /api/adherence`, `POST /api/checkins/fine`, `GET /api/patient/notes`, `GET /api/patient/summary`, `POST /api/patient/emergency-alert` |
| Triage | `POST /api/triage` (hard red flags in Python before LLM #1) |
| Doctor | `GET /api/doctor/patients/{patient_hash}/summary`, `POST /api/doctor-review` (LLM #2), `POST /api/doctor/notes` |

### Security & Safety Controls Implemented
- **Pseudonymized clinical records:** Every clinical row is tagged with `pt_<16_hex>` via `HMAC-SHA256(SERVER_HASH_SECRET, f"{user.id}:{normalized_name}")`.
- **RBAC everywhere:** `require_role([...])` on all endpoints; doctors can only access `patient_hash` rows in `doctor_patient_links`.
- **Deterministic safety guardrails (`llm.py`):**
  - Hard red flags (`chest pain`, `trouble breathing`, `shortness of breath`, `fainting`, `passed out`, `severe swelling`) bypass the LLM and return `High` immediately.
  - `compute_repeated_pattern()` counts 3+ occurrences of the **same** symptom in Python (LLM cannot hallucinate repeated patterns across different symptoms).
  - Prompt-injection delimiting around `untrusted_patient_report`.
  - Post-LLM validators (`_enforce_triage_safety`, `_enforce_doctor_review_safety`) strip banned dosing phrases, clamp `isHardRedFlag`/`severity`, align `"Request Earlier Visit"` actions, and guarantee the mandatory sentence.
- **Production fail-fast:** Server refuses startup with `ENVIRONMENT=production` if default `dev-*` secrets or `AUTO_SEED=true` remain set.
- **Git hygiene:** `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `.venv/`, `__pycache__/`, and `dist/`.

### Current Verification Status
- `npm run lint` (`oxlint`): **0 warnings, 0 errors**
- `npm test` (`vitest`): **3/3 passed**
- `npm run build` (`tsc -b && vite build`): **0 TypeScript errors**, code-split PWA (`index` ~427 kB, lazy `ScanPatientQrModal` ~374 kB)
- Backend `py_compile`: **22/22 Python files** clean
- Backend safety unit tests: **5/5 passed**
- Live API probe against `localhost:8000` + Cloudflare Tunnel: **All endpoints `200`/`201`**, Vercel CORS preflight `200`

---

## 2. What Is Left Out (Known Gaps & Trade-offs)

1. **No real SMS/WhatsApp/Email dispatch** — Emergency contact alerts are simulated in the UI and recorded in `audit_logs` only.
2. **No real OS background push notifications** — `useDoseReminders.ts` works while the browser tab/PWA is open; closed-app reminders require Web Push (VAPID) + backend cron/scheduler.
3. **No automatic midnight overdue-dose job** — Overdue doses are seeded or manually logged; a backend scheduler isn't marking missed doses automatically at midnight.
4. **No Patient Profile / Account Management UI** — Patients cannot yet edit their `emergency_contact_phone`, conditions, or password from the UI.
5. **No Admin User Management actions** — Admin can inspect users/audit logs but cannot deactivate/reactivate accounts or paginate past 500 audit rows.
6. **In-memory login rate limiter** — `_LOGIN_ATTEMPTS` resets on server restart and doesn't share across multiple Uvicorn workers.
7. **Quick Cloudflare Tunnel URL is ephemeral** — Every `cloudflared tunnel --url ...` restart generates a new `trycloudflare.com` URL until you set up a named tunnel or host the backend.
8. **No CI/CD pipeline or integration tests against a test DB** — Only unit tests (`vitest` + Python safety tests) exist in the repo.
9. **No multi-language UI** — Interface and voice recognition (`en-IN`) are English only (important for broader India rollout).
10. **Strict Out-of-Scope (by design):** No prescription photo OCR, no BP/glucose meter OCR, no autonomous dosing advice, no real ambulance dispatch API.

---

## 3. What Else Can Be Implemented in v2 (High-Value Additions)

| Priority | Enhancement | Effort |
|---|---|---|
| High | **Patient Profile & Settings page** (edit emergency contact phone, change password, view linked doctors list & revoke individually) | Small |
| High | **Admin Pagination & CSV Export for Audit Logs** + activate/deactivate user toggle | Small |
| High | **Real Adherence Sync on `HomePage.tsx`** (load today's `taken`/`missed` status from `GET /api/patient/summary` so phone & laptop match 100%) | Medium |
| Medium | **Named Cloudflare Tunnel** (permanent domain like `api.betweenvisits.app` so `VITE_API_BASE_URL` never changes) | Small |
| Medium | **Web Push Notifications (VAPID)** for real 30-min / 5-min background medicine reminders | Medium |
| Medium | **PostgreSQL/Redis-backed Rate Limiting** + `slowapi` | Small |
| Medium | **Multi-language support** (English, Hindi, Bengali) using `react-i18next` + matching `SpeechRecognition.lang` | Medium |
| Medium | **Doctor Visit Prep Checklist / Symptom Severity Sparkline Chart** on `/timeline` & PDF | Small |
| Low | **GitHub Actions CI** running `oxlint`, `vitest`, `vite build`, and `pytest` on every PR | Small |
| Low | **Demo DB Reset Script** (`python -m app.seed --reset`) to wipe test rows cleanly before presentations | Small |

---

## 4. Deployment Checklist (Vercel + Local Backend + Tunnel)

### A. Vercel (Frontend)
1. Push your `dev` / `main` branch to GitHub (`.gitignore` already blocks `.env` and `.venv/`).
2. Import the repository in **Vercel** (`vite` framework preset auto-detected; `vercel.json` handles SPA rewrites, `sw.js` no-cache, and security headers).
3. *(Recommended for live v2)* Set **Environment Variables** in Vercel:
   - `VITE_USE_MOCK=false`
   - `VITE_API_BASE_URL=https://YOUR-TUNNEL.trycloudflare.com`
   *(If omitted, the app defaults to v1 mock mode and users can still switch at runtime via Dev Settings.)*
4. Deploy and copy your final Vercel URL (e.g., `https://precigenix.vercel.app`).

### B. Local Backend (Windows Laptop)
1. Ensure PostgreSQL 18 (`postgresql-x64-18`) and Ollama (`llama3:latest`) are running.
2. Verify `backend/.env`:
   - `DATABASE_URL` points to `between_visits`
   - `ALLOWED_ORIGINS` includes your Vercel URL (`ALLOW_ORIGIN_REGEX=^https://.*\.vercel\.app$` already covers previews)
   - `LLM_PROVIDER=ollama` (or `gemini`/`openai` with `LLM_API_KEY`)
3. Run migrations & start FastAPI:
   ```powershell
   cd c:\PROGGING\arkamita\backend
   .\.venv\Scripts\Activate.ps1
   alembic upgrade head
   python -m app.seed
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
4. Expose via Cloudflare Tunnel:
   ```powershell
   cloudflared tunnel --url http://localhost:8000
   ```
5. Paste the generated `https://*.trycloudflare.com` URL into Vercel's `VITE_API_BASE_URL` (or inside **Dev Settings** in the deployed app).

### C. Moving to v3 (Zero-Rewrite Path)
1. Create a **Supabase** project and copy its PostgreSQL connection string into `DATABASE_URL`.
2. Run `alembic upgrade head` against Supabase and enable Row-Level Security (RLS).
3. Host the FastAPI container on **Render / Railway / Fly.io** with `ENVIRONMENT=production`, `AUTO_SEED=false`, strong random secrets, and a managed LLM API key (`gemini` or `openai`).
4. Replace simulated spouse alert with **Twilio SMS / WhatsApp Business API**.
