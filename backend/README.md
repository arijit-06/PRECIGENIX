# Between Visits — v2 Backend (FastAPI + Local PostgreSQL)

Local Python FastAPI backend for **Between Visits (Team PRECIGENIX)**. Designed for zero-rewrite portability to **Supabase PostgreSQL** in v3 (UUID primary keys, `DATABASE_URL` env var, SQLAlchemy 2.0 + Alembic migrations).

## 1. Create the Local PostgreSQL Database
PostgreSQL 18 is already running as a Windows service (`postgresql-x64-18`). Create the database using `psql` (or pgAdmin):

```powershell
psql -U postgres -c "CREATE DATABASE between_visits;"
```

## 2. Set Up Python Virtual Environment & Dependencies
```powershell
cd c:\PROGGING\arkamita\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
Edit `.env` to set your PostgreSQL password in `DATABASE_URL` and your `LLM_API_KEY` (optional — if omitted, deterministic clinical fallback rules run so the API still works offline).

## 3. Run Alembic Migrations & Seed Accounts
```powershell
alembic upgrade head
python -m app.seed
```

Seeded default accounts:
| Username | Password | Role | Name |
|---|---|---|---|
| `admin` | `admin` | `admin` | System Administrator |
| `patient` | `patient` | `patient` | Arun Sarkar (auto-generated `patient_hash`) |
| `doctor` | `doctor` | `doctor` | Dr. Meera Sen |

## 4. Start Ollama (Local LLM)
If `LLM_PROVIDER=ollama` in `.env`, launch the Ollama desktop app or run in a separate terminal:
```powershell
ollama serve
```
Verify: `Invoke-RestMethod http://localhost:11434/api/tags` *(if stopped, the API falls back safely to deterministic rules and marks `used_llm: false` in `audit_logs`).*

## 5. Start the FastAPI Server
```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Health check: `http://localhost:8000/api/health`
Swagger docs: `http://localhost:8000/docs`

## 6. Expose to Vercel via Cloudflare Tunnel (`cloudflared`)
In a separate PowerShell window:
```powershell
cloudflared tunnel --url http://localhost:8000
```
Copy the generated `https://*.trycloudflare.com` URL, then open the **Between Visits** frontend → **Dev Settings** (gear icon or `/admin`), toggle `USE_MOCK` **off**, and paste that URL.

## 7. API Endpoints
- `GET /api/health` — DB connectivity check
- `POST /api/auth/login` — JWT login
- `GET /api/auth/me` — Current user profile
- `GET /api/admin/users` — Admin only: list users, roles, `patient_hash`
- `GET /api/admin/audit-logs` — Admin only: full audit log viewer
- `POST /api/links/generate` — Patient only: signed QR JWT + 6-digit code (10 min, single-use)
- `POST /api/links/claim` — Doctor only: claim QR token + 6-digit code
- `GET /api/links/patients` — Doctor only: list linked patients
- `POST /api/triage` — Patient only: hard red-flag check + LLM Endpoint #1
- `GET /api/doctor/patients/{patient_hash}/summary` — Doctor only (linked): patient timeline & meds
- `POST /api/doctor-review` — Doctor only (linked): LLM Endpoint #2
