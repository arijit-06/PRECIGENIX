# Between Visits (Team PRECIGENIX)

A mobile-first React PWA precision-medicine companion for adults aged 30–60 managing long-term conditions on daily medications.

> **Hard Safety Guardrail:** Between Visits strictly captures and reports adherence and symptoms. It **never** suggests changing, skipping, or stopping a dose.

## v1 Architecture (100% Frontend)
- **Framework:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **State & Persistence:** Zustand `persist` in `localStorage` (zero backend or API keys required)
- **Routing:** `react-router-dom`
- **PWA:** `vite-plugin-pwa` (installable on Android/iOS)
- **Voice Input:** Browser-native Web Speech API (`SpeechRecognition`) with graceful fallback
- **1-Page PDF Export:** `react-to-print` + `@media print` CSS

## Running Locally
```powershell
npm install
npm run dev
```

Build and preview the production PWA:
```powershell
npm run build
npm run preview
```

## Key Demo Flows
- **Pre-Seeded Persona:** Arun Sarkar (50), emergency contact Sunita Sarkar (Spouse, `+91 98765 43210`), `Telma 40mg` (dose increase 7 days ago from `20mg` to `40mg`), `Metformin 500mg`, 6 days of adherence/symptom logs, and 1 missed night log.
- **Medicine Reminders & Backfill (`/`):** 30-min / 5-min reminder badges, **Demo: Trigger Due Reminder** toggle button, 1-tap **Mark Taken** opening the 30-Second Check-In modal, and Missed Log Recovery prompting for the actual time the missed dose was taken.
- **30-Second Check-In & Escalation:** *"Feeling fine"* vs. *"Something's off"* with preset symptom chips, voice input, and severity selector. Hard red-flag keywords (`chest pain`, `trouble breathing`, `shortness of breath`, `fainting`, `passed out`, `severe swelling`) immediately trigger the full-screen `High`-severity emergency modal (`tel:108` / `tel:112`, Web Audio alarm with mute, simulated spouse alert).
- **Timeline & PDF Export (`/timeline`):** Auto-computed pattern banner anchored to the last dose change, chronological timeline, and 1-click **Export 1-Page Summary PDF**.
- **Medication Manager (`/meds`):** Manual add/edit medicines and **Log Dose Change** (strictly no prescription or meter OCR).
- **Doctor Portal (`/doctor`):** Switch via the top bar (**Patient App** ↔ **Doctor Tab**). Shows a queue sorted `High` → `Medium` → `Low`, live Arun Sarkar timeline, manual clinician actions (**Acknowledge**, **Request Earlier Visit**, **Send Note**), and **Run AI Doctor Review**.

## Switching to v2 Backend
All triage and doctor-review calls live in `src/services/api.ts` behind `USE_MOCK` and `API_BASE_URL`:
- `POST /api/triage`
- `POST /api/doctor-review`

Click the **gear icon** in the top-right header to open **Dev Settings**, toggle `USE_MOCK` off, paste your Cloudflare Tunnel / ngrok URL (stored in `localStorage` with `ngrok-skip-browser-warning: true` sent on requests), or click **Reset Demo Data**.

## Deploying on Vercel
Includes `vercel.json` with an SPA rewrite so direct navigation or refreshes on `/timeline`, `/meds`, or `/doctor` work without 404s.
