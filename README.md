# Between Visits (Team PRECIGENIX)

A mobile-first React PWA precision-medicine companion for adults aged 30–60 managing long-term conditions on daily medications.

> **Hard Safety Guardrail:** Between Visits strictly captures and reports adherence and symptoms. It **never** suggests changing, skipping, or stopping a dose. Every symptom confirmation reinforces: *"Continue your dose as prescribed. Never change your dose without asking your doctor."*

For the complete feature audit, known gaps, v2 roadmap, and deployment checklist, see **[ANALYSIS_AND_DEPLOY.md](ANALYSIS_AND_DEPLOY.md)**.

---

## Dual-Mode Architecture (v1 Mock & v2 Live)

- **v1 (100% Frontend Demo Mode — default when `VITE_USE_MOCK=true`):**
  - React 19 + TypeScript + Vite + Tailwind CSS v4 (`@tailwindcss/vite`)
  - Zustand `persist` (`localStorage`) pre-seeded with **Arun Sarkar** (age 50, `Telma 40mg` with dose change 7 days ago, `Metformin 500mg`, 6 days of logs + 1 missed night log)
  - Zero backend or API keys required; free switching between Patient / Doctor / Admin for demos
- **v2 (Live Full-Stack Mode — `VITE_USE_MOCK=false`):**
  - **FastAPI + PostgreSQL 18** backend (`backend/`) exposed via **Cloudflare Tunnel (`cloudflared`)** or **ngrok**
  - SQLAlchemy 2.0 + Alembic migrations + UUID primary keys (zero-rewrite ready for Supabase in v3)
  - Pseudonymized `patient_hash` (`HMAC-SHA256`) on all clinical records
  - JWT + RBAC (`patient`, `doctor`, `admin`) — all routes strictly protected in v2 mode
  - QR + 6-digit single-use code doctor–patient linking (with 5-attempt lockout & revoke)
  - Two LLM endpoints (`ollama` / `gemini` / `openai`) with deterministic hard red-flag bypass, Python repeated-pattern detection, and post-LLM safety validators

---

## Running Locally

### 1. Frontend
```powershell
npm install
npm run dev
```
Open `http://localhost:5173`.

Scripts:
- `npm run lint` — `oxlint`
- `npm test` — `vitest run`
- `npm run build` — `tsc -b && vite build` (generates installable PWA + `dist/sw.js`)
- `npm run preview` — preview production build locally

### 2. Backend (v2)
See **[backend/README.md](backend/README.md)** for full instructions:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Default demo accounts (when `AUTO_SEED=true`):
| Username | Password | Role |
|---|---|---|
| `patient` | `patient` | `patient` (Arun Sarkar) |
| `doctor` | `doctor` | `doctor` (Dr. Meera Sen) |
| `admin` | `admin` | `admin` (System Administrator) |

### 3. Start Ollama (Local LLM)
If `LLM_PROVIDER=ollama` in `backend/.env`, make sure Ollama is running (launch the Ollama app or run in a separate terminal):
```powershell
ollama serve
```
Verify it is reachable:
```powershell
Invoke-RestMethod http://localhost:11434/api/tags
```
*(If Ollama isn't running, the backend safely falls back to deterministic rules and logs `LLM: FALLBACK` in Admin Audit Logs.)*

### 4. Expose Backend via Cloudflare Tunnel
```powershell
cloudflared tunnel --url http://localhost:8000
```
Paste the `https://*.trycloudflare.com` URL into **Dev Settings** (gear icon) with **`USE_MOCK` off**, or set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL` on Vercel.

---

## Key Features
- **Medicine Reminders & Backfill (`/`):** 30-min / 5-min reminder badges, optional browser Notification alerts, **Demo: Trigger Due Reminder** toggle, 1-tap **Mark Taken**, and Missed Log Recovery prompting for actual time taken (with future-timestamp guard).
- **30-Second Check-In & Emergency Escalation:** Preset chips + Web Speech API voice input + deterministic red flags (`chest pain`, `trouble breathing`, `shortness of breath`, `fainting`, `passed out`, `severe swelling`) triggering the full-screen `High`-severity modal (`tel:108`, `tel:112`, Web Audio alarm + mute, simulated spouse alert).
- **Medication Manager (`/meds`):** Manual add/edit/delete and **Log Dose Change** (no prescription/meter OCR).
- **Visit Summary Timeline (`/timeline`):** Pattern banner anchored to latest dose change + 1-click **Export 1-Page Summary PDF** (`react-to-print`).
- **Doctor Portal (`/doctor`):** Queue sorted `High` → `Medium` → `Low`, lazy-loaded QR scanner (`html5-qrcode`), manual clinician notes, and **Run AI Doctor Review**.
- **Admin Console (`/admin`):** Users/Roles table, searchable/filterable Audit Logs with `LLM: LIVE / FALLBACK` badges, Dev Settings, and `/api/health` check.
- **Install / Update PWA:** Smart top-bar button that triggers native install on Android/Chrome/Edge, guides iOS Safari users, and checks/applies updates when already installed.

---

## Deploying on Vercel
Includes [vercel.json](vercel.json) with SPA rewrites, `sw.js` `Cache-Control: max-age=0, must-revalidate`, and security headers. Optional environment variables (see [.env.example](.env.example)):
- `VITE_USE_MOCK=false`
- `VITE_API_BASE_URL=https://your-tunnel.trycloudflare.com`
