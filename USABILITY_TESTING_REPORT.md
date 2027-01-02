# Between Visits — UX Research & Usability Testing Report

> **Team PRECIGENIX** • Moderated Think-Aloud Usability Testing Simulation (Pre–Version 2 UI/UX Polish)  
> **Method:** Moderated think-aloud simulation (no button hints given)  
> **Participants:** 5 distinct personas (`User 1`–`User 5` placeholders — replace with real participant names)  
> **Scope:** Patient App (`/login`, `/`, `/timeline`, `/meds`, `/profile`), Doctor Portal (`/doctor`), Admin Console (`/admin`)  
> **Grounding:** All observations, UI labels, file paths, and friction points are grounded directly in the current codebase (`src/pages/*`, `src/components/*`, `src/services/api.ts`) while Vite runs on `localhost:5173`. No source code was modified during this evaluation.

---

## Table of Contents
1. [Per-User Usability Sessions](#1-per-user-usability-sessions)
   - [User 1 — Patient (Age 55+, moderate tech comfort)](#user-1--patient-age-55-hypertensiondiabetes-moderate-tech-comfort-often-tired)
   - [User 2 — Patient (Busy working adult / student)](#user-2--patient-busy-working-adult--student-tight-schedule-wants-fast-check-ins--clear-trends)
   - [User 3 — Patient (First-time chronic-care patient)](#user-3--patient-first-time-chronic-care-patient-unfamiliar-with-medical-dashboards--privacy-controls)
   - [User 4 — Doctor / Proxy Clinician](#user-4--doctor--proxy-clinician-busy-clinic-doctor-5-minute-break-between-consultations)
   - [User 5 — System Admin / Proxy Admin](#user-5--system-admin--proxy-admin-technical-clinic-operator)
2. [System Usability Scale (SUS) Ratings](#2-system-usability-scale-sus-ratings)
3. [Top 4 Usability Findings (Grounded in Current Codebase)](#3-top-4-usability-findings-grounded-in-current-codebase)

---

## 1. Per-User Usability Sessions

### User 1 — Patient (Age 55+, hypertension/diabetes, moderate tech comfort, often tired)

#### Task-Wise Results
| Task | What the user did (exact UI elements clicked) | Where they struggled or got confused (real UX friction found in codebase) | Exact verbatim quote |
| :--- | :--- | :--- | :--- |
| **1. Sign in & check morning medicines / doctor messages** | Opened `/login` → typed username/password → clicked **`Sign In`** → landed on **`/`** (`HomePage.tsx`) → read **`Today's Medicines`** (`Telma 40mg`, `Metformin 500mg`). | On `/login`, saw small **`Mode: v1 Mock`** / **`Mode: v2 API`** text and **`Demo Accounts`** chips (`patient / patient`, `doctor / doctor`, `admin / admin`), briefly wondering if they needed to click one. On Home, the bright yellow **`Demo: Trigger Due Reminder`** button (`bg-amber-300`) inside the teal header card grabbed way more attention than the muted **`How I Feel`** button. In the top bar (`Layout.tsx`), four unlabeled tiny icons (`Download`/`RefreshCw`, `Shield`, `LogOut`/`LogIn`, `Settings`) gave no text labels on touchscreens (only desktop `title` hover tooltips). | *"Wait, why is there a bright yellow demo button right under my name? Did I open a test version? And what are all these little icons at the top — I don't know which one logs me out."* |
| **2. Log a symptom (tired + slightly dizzy after breakfast)** | Clicked **`Mark Taken`** on `Telma 40mg` (or **`How I Feel`**) → in `CheckInModal.tsx`, tapped **`Something's off`** → tapped chips **`Tiredness`** and **`Dizziness`** → typed `"after breakfast"` in **`Other / In your own words`** → left **`Mild`** selected → clicked **`Save Check-In`** → read safety note → clicked **`Done`**. | Liked the large **`Feeling fine`** vs **`Something's off`** buttons. Slightly hesitated at **`Mild` / `Moderate` / `Severe`** because there is no short explanation of what counts as `Moderate` (e.g., affecting daily tasks). Also wished there were a simple `"After breakfast"` chip instead of typing when tired. After tapping **`Done`**, there is no quick button to jump straight to view the saved entry on **`Timeline`**. | *"That big green and yellow choice was nice and easy on my eyes. I just wasn't sure if 'slightly dizzy' is mild or moderate — a little hint would help when I'm already tired."* |
| **3. Review recent symptom history / patterns before tomorrow's clinic visit** | Tapped **`Timeline`** in bottom navigation (`Layout.tsx`) → read **`Pattern Noticed`** amber banner → looked at **`Severity Trend`** chart (`SeveritySparkline.tsx`) → scrolled event list → clicked **`Export 1-Page Summary PDF`**. | The **`Severity Trend`** SVG dots have **no dates on the x-axis** and tooltips only appear on mouse hover (`<title>`), which doesn't work on a phone screen. **No adherence percentage** is shown on screen (it only appears inside the hidden printed `PrintableSummary.tsx` PDF!). Couldn't filter out all the green **`Taken`** rows to just show headaches and dose changes. On a narrow phone, **`Export 1-Page Summary PDF`** sits squeezed right beside `Visit Summary`. | *"I see little colored dots on this chart, but which day was the orange one? On my phone I can't tell. And I have to scroll past every single tablet I took just to find my headaches."* |
| **4. Share temporary access with a new doctor & check how to revoke later** | Clicked **`Link Doctor (QR)`** inside the teal header card on Home → saw QR code + **`6-Digit Exchange Code`** → noticed **`Tag: pt_...`**, **`Copy token`**, and red **`Revoke Doctor Access`** button → later opened **`Profile`** tab in bottom nav and saw **`Linked Doctors`**. | Two conflicting revoke paths: inside `LinkDoctorQrModal.tsx`, clicking **`Revoke Doctor Access`** prompts *"Revoke all linked doctors from viewing your records?"* — scary and all-or-nothing, and doesn't mention that you can revoke one doctor at a time on **`Profile`**. Also saw **`Copy token`** and **`Tag: pt_...`** (developer jargon) right below the 6-digit code, with **no live countdown timer** showing how much of the 10 minutes is left. | *"Why does it say 'Copy token' and 'pt_' numbers? And if I tap that red revoke button, does it kick out my main doctor too? Oh — I didn't realize there's a separate list under Profile."* |

#### Overall Observations
- **What worked well:** Calm teal/emerald/amber color contrast, clear **`Feeling fine`** vs **`Something's off`** step, reassuring mandatory safety message after every symptom log, and the 1-tap **`Mark Taken`** → check-in flow.
- **What was difficult / confusing:** Unlabeled top-bar icons (no hover tooltips on mobile), bright yellow **`Demo: Trigger Due Reminder`** distracting from real controls, raw `pt_...` / `Copy token` / `Mode:` jargon, and unreadable date-less sparkline dots on mobile.
- **Missing features expected:** On-screen adherence percentage card above the timeline, quick symptom-only filter on `/timeline`, simple `"After meal"` context tag inside check-in, and a live countdown timer on the 10-minute QR code.
- **What surprised the observer:** User 1 completely skipped tapping **`Enable Alerts`** because it sat inside the same dark-teal bar as **`Demo: Trigger Due Reminder`**, assuming the whole strip was for demos.

#### User Feedback
- **Easiest part:** *"Pressing 'Mark Taken' and then picking 'Something's off' — the buttons are nice and big."*
- **Most difficult part:** *"Understanding the little icons at the top and figuring out what day each dot on the chart meant."*
- **What they would improve:** *"Hide all the demo and technical words, put dates under the trend chart, and let me filter just my symptoms before I see my doctor."*
- **Would they use it in real life and why:** *"Probably yes, if my daughter sets it up once. I really like that it reminds me not to change my pills on my own and prints one neat page for the doctor."*

#### Top 3 Learnings
1. Putting demo/developer controls (**`Demo: Trigger Due Reminder`**, gear icon, `pt_...` hashes) inside patient views erodes trust for older adults immediately.
2. Mobile charts cannot rely on SVG `<title>` hover tooltips — dates and severity labels must be visible directly on screen.
3. All-or-nothing **`Revoke Doctor Access`** inside the QR modal creates anxiety when per-doctor revocation already exists on **`Profile`**.

---

### User 2 — Patient (Busy working adult / student, tight schedule, wants fast check-ins & clear trends)

#### Task-Wise Results
| Task | What the user did (exact UI elements clicked) | Where they struggled or got confused (real UX friction found in codebase) | Exact verbatim quote |
| :--- | :--- | :--- | :--- |
| **1. Sign in & check morning medicines / doctor messages** | Tapped `patient / patient` demo chip on `/login` → clicked **`Sign In`** → glanced at `HomePage` greeting + **`Today's Medicines`** → noticed **`Doctor Note (Live)`** card (or mock `Doctor Note`). | Fast and painless on `/login`. In v2 mode, noticed there is **no `"Mark read"`** button on live `serverNotes` (only on mock `doctorNotes`), only a tiny **`Refresh notes`** link. Under their name in v2 mode, saw `Tag: pt_...` instead of a quick summary of their active conditions or adherence streak. | *"Login was super quick, literally two taps. Just wish that live doctor note let me dismiss or mark it read so it stops taking up half my phone screen."* |
| **2. Log a symptom (tired + slightly dizzy after breakfast)** | Tapped **`How I Feel`** in top-right of greeting card → **`Something's off`** → **`Tiredness`** + **`Dizziness`** → typed brief text → **`Mild`** → **`Save Check-In`** → **`Done`**. | Loved the 30-second flow, **but** wondered why `How I Feel` didn't ask *which* tablet they recently took (when checking in directly rather than via `Mark Taken`). Noticeably paused during the delay before seeing **`Check-In Recorded`**. Also, in v2 mode **`Missed Log Recovery`** never shows yesterday's unlogged doses (`missedLogs` is hardcoded to `[]` when `!useMock` in `HomePage.tsx`). | *"Honestly that was like 15 seconds, love it. Kinda weird though — when I tap 'How I Feel' directly it doesn't ask if it's after Telma or Metformin, which feels like the main thing a doctor wants to know."* |
| **3. Review recent symptom history / patterns before tomorrow's clinic visit** | Tapped **`Timeline`** → read **`Pattern Noticed`** → stared at **`Severity Trend`** chart → scrolled vertical timeline → tapped **`Export 1-Page Summary PDF`**. | Frustrated that **`TimelinePage.tsx`** has **zero filter chips** (`All` / `Symptoms` / `Dose Changes` / `Missed`) and **no adherence % KPI card** at the top. Tried tapping the colored dots in `SeveritySparkline.tsx` expecting a popup/tooltip and nothing happened. Also noticed **Doctor Notes** aren't displayed on `/timeline` (only inside the hidden PDF!). | *"The 'Pattern Noticed' box is great — instant signal. Everything below it is just one long mixed feed though. Give me filter pills and show my adherence % at the top so I don't have to export a PDF just to check."* |
| **4. Share temporary access with a new doctor & check how to revoke later** | Tapped **`Link Doctor (QR)`** → looked at QR + 6-digit code → checked expiration text → closed modal → tapped **`Profile`** in bottom nav → saw **`Linked Doctors (0)`**. | Quick to locate **`Link Doctor (QR)`**, appreciated the **`New Code`** refresh button. Noticed there is **no countdown clock** (just static text `"Expires in 10 minutes"`), and was surprised **`Revoke Doctor Access`** inside the QR modal didn't match the per-doctor **`Revoke`** design on **`Profile`**. | *"Nice that it gives both a QR and a 6-digit code. A live countdown timer would feel way cleaner, and honestly just put a 'Manage doctors' link instead of a nuclear revoke-everyone button."* |

#### Overall Observations
- **What worked well:** Fast check-in modal, clear **`Pattern Noticed`** callout on `/timeline`, 1-click PDF export, and dual QR + 6-digit code sharing.
- **What was difficult / confusing:** No timeline filter pills, no on-screen adherence % summary, untappable mobile sparkline dots, and missing `"Mark read"` on live server doctor notes.
- **Missing features expected:** Filter chips on `/timeline`, visible doctor notes inside `/timeline`, quick link from `CheckInModal` result screen to `/timeline`, and medicine-association chip when using **`How I Feel`**.
- **What surprised the observer:** User 2 instinctively tried to tap the **`Severity Trend`** dots on mobile twice before realizing they were static SVG `<title>` elements.

#### User Feedback
- **Easiest part:** *"Logging how I feel — zero clutter inside the modal, literally done in 15 seconds."*
- **Most difficult part:** *"Scanning the timeline quickly. Without filters or an adherence number at the top, it feels like scrolling through a receipt."*
- **What they would improve:** *"Add filter pills on Timeline, make the chart show actual dates + tap details, and show 'Mark read' on live doctor notes."*
- **Would they use it in real life and why:** *"Yes — it's way faster than keeping notes in my Notes app, especially the pattern callout right before a checkup."*

#### Top 3 Learnings
1. Busy users expect summary KPIs (adherence %, symptom count) and filter chips *above* a chronological log feed.
2. Small polish items like live countdown timers and `"Mark read"` on synced notes strongly affect perceived app maturity.
3. Standalone **`How I Feel`** check-ins should optionally let users tag the most recent medicine.

---

### User 3 — Patient (First-time chronic-care patient, unfamiliar with medical dashboards & privacy controls)

#### Task-Wise Results
| Task | What the user did (exact UI elements clicked) | Where they struggled or got confused (real UX friction found in codebase) | Exact verbatim quote |
| :--- | :--- | :--- | :--- |
| **1. Sign in & check morning medicines / doctor messages** | Opened `/login` → clicked **`Create Account`** link at top right → looked at **`patient` / `doctor`** role buttons + **`Emergency Contact Phone (Optional)`** → switched **`Back to Sign In`** → logged in as `patient` → read **`HomePage`**. | Felt slightly nervous seeing **`doctor`** right next to **`patient`** on public signup with no short explanation of who should pick which. On Home, **`Tag: pt_...`** (v2) and the top-bar **`Shield`** (Admin) / **`Settings`** (gear) / **`Download`** icons looked intimidating. | *"Hold on — what is 'Tag: pt_f8f...' under my hello? And why is there a little shield icon and a wrench-style settings button up here? Did I get into some admin area by mistake?"* |
| **2. Log a symptom (tired + slightly dizzy after breakfast)** | Clicked **`How I Feel`** → read *"Tap one option so your doctor has an accurate record between visits."* → clicked **`Something's off`** → tapped **`Tiredness`** & **`Dizziness`** → noticed **`Speak`** button → typed `"a little dizzy after eating breakfast"` → clicked **`Save Check-In`**. | Really appreciated the plain, calm wording and the mandatory safety reminder. Was slightly worried after seeing **`Flagged for Your Doctor`** (amber card) — wasn't sure if it meant *"call someone now"* or *"just wait for your next visit"*. | *"I like that it tells me not to stop my pills — I was honestly wondering if I should skip tomorrow's. 'Flagged for your doctor' sounds a little scary though; should I actually call the clinic today or just wait?"* |
| **3. Review recent symptom history / patterns before tomorrow's clinic visit** | Tapped **`Timeline`** → read **`Pattern Noticed`** → glanced at **`Dose Change Marker`** (`Telma updated: 20mg → 40mg`) → looked at **`Severity Trend`** chart → clicked **`Export 1-Page Summary PDF`**. | Loved the highlighted **`Dose Change Marker`** card — made the headache pattern click immediately! Still confused by **`Severity Trend`** having no dates, and briefly wondered if **`Export 1-Page Summary PDF`** automatically *sends* the PDF to the doctor or just prints/saves it on their phone. | *"Ohhh, seeing '20mg to 40mg' right next to the headaches actually makes so much sense! I just wasn't sure if 'Export' mails it to my doctor or downloads it to my phone."* |
| **4. Share temporary access with a new doctor & check how to revoke later** | Clicked **`Link Doctor (QR)`** → read *"Single-use encrypted link. Your doctor only sees logs after verifying this code."* → stared at **`Copy token`** and red **`Revoke Doctor Access`** → opened **`Profile`** tab. | Felt reassured by the shield text, **but** wanted to know plainly *what* gets shared (medicines? phone number? emergency contact?) and *what doesn't* (password?). Seeing a red **`Revoke Doctor Access`** button inside the exact same modal where they're trying to *add* a doctor felt backwards, and **`Copy token`** looked technical and risky to touch. | *"What does 'Copy token' even do? Should I WhatsApp that to the doctor? And it says the doctor only sees logs — do they also get my spouse's phone number? I'd feel safer if it just listed what's shared."* |

#### Overall Observations
- **What worked well:** Warm, reassuring tone inside `CheckInModal`, clear **`Dose Change Marker`** visually anchoring symptoms to dose changes, and the calm privacy shield reassurance inside `LinkDoctorQrModal`.
- **What was difficult / confusing:** Ambiguous copy on `"Flagged for Your Doctor"` (urgent vs routine?), technical labels (`Tag: pt_...`, `Copy token`, `Mode: v1 Mock`), and unlabeled top-bar icons (`Shield`, `Settings`, `Download`).
- **Missing features expected:** A plain-English *"What is shared with your doctor"* checklist inside `LinkDoctorQrModal`, clarity on whether `Export 1-Page Summary PDF` saves locally vs sends, and a subtle next-step note differentiating `Medium` ("consider calling this week") from `High` ("seek care now").
- **What surprised the observer:** User 3 paused for ~5 seconds over **`Copy token`** wondering if they were *supposed* to copy and message it to their doctor alongside the 6-digit code.

#### User Feedback
- **Easiest part:** *"Seeing the dose change card right in the timeline next to my headaches — it finally felt like everything connected."*
- **Most difficult part:** *"All the techy words like 'token' and 'tag' and not knowing exactly what gets shared with a doctor."*
- **What they would improve:** *"Explain in plain words what the doctor sees, remove 'Copy token' from the main view, and make the top bar cleaner."*
- **Would they use it in real life and why:** *"Yes, as a new patient it actually makes me feel less nervous about forgetting what to tell the doctor — once those confusing tech labels are cleaned up."*

#### Top 3 Learnings
1. First-time patients take developer affordances (`Copy token`, `pt_...` tags, `Demo:` buttons) literally and worry they'll break something.
2. Clear privacy consent needs a 2–3 bullet *"What your doctor can see"* summary, not just the word `"encrypted"`.
3. Every escalation banner should explicitly contrast urgency levels (routine wait vs call clinic vs emergency).

---

### User 4 — Doctor / Proxy Clinician (Busy clinic doctor, 5-minute break between consultations)

#### Task-Wise Results
| Task | What the user did (exact UI elements clicked) | Where they struggled or got confused (real UX friction found in codebase) | Exact verbatim quote |
| :--- | :--- | :--- | :--- |
| **1. Identify which linked patient needs urgent attention first** | Opened `/doctor` → scanned left **`Patient Queue`** / **`Linked Patients`** column → checked color-coded severity pills (`High` / `Medium` / `Low`) and `LIVE` / `v2` chips. | Queue sorting (`High` → `Medium` → `Low`) made the top patient easy to spot instantly! **However**, in v2 mode queue cards only show name, `patient_hash`, and `N flagged` — **no age, no condition tags, no last log date, and no `"Needs Review"` vs `"Already Reviewed"` badge**. Also **no queue filter pills** (`All` / `High` / `Medium` / `Unreviewed`) or search box. | *"Good, red/amber is at the top — that saves time. In a real clinic with 20 patients though, I need age, condition, and whether I already acknowledged that flag without clicking every card."* |
| **2. Inspect why they are flagged and check links to recent dose changes** | Clicked patient card → read Detail Panel header (`Highest Active Flag`) → scanned active medicine cards (`Dose change: ...`) → scrolled **`Flagged Discomforts & Recent Check-Ins`**. | Dose change date is nicely shown right inside the medicine card! **Real bug caught in code:** In v2 mode (`DoctorPage.tsx` line 336), `displayLogs` filters strictly by `l.log_type === 'checkin' && l.symptoms.length > 0`, which **silently hides free-text-only check-ins** (no chip picked!) and never shows `"Acknowledged"` or `"Emergency contact alerted"` states in v2 (both hardcoded `false`). Also **no inline severity sparkline** or adherence % inside the Doctor Detail Panel. | *"Where's their adherence rate or quick trend graph? If I only have 5 minutes, I want to see the dose change date lined up right next to their symptom count, not hunt through cards."* |
| **3. Run the review assistant and send an earlier-visit follow-up without changing the dose** | Clicked **`Run AI Doctor Review`** → read indigo preview card (`AI Recommended Action`, `Clinical Note`, `Draft Message to Patient`) → clicked **`Approve & Send to Patient`** (or **`Request Earlier Visit`** button). | **Huge win:** human-in-the-loop preview before sending! **Friction:** After clicking **`Send Note`** or **`Approve & Send to Patient`**, the confirmation toast pops up in the **top portal banner** far away from the button clicked, disappearing in 4 seconds. Also, **`Request Earlier Visit`** hardcodes `"Dr. Meera Sen requests..."` instead of using the logged-in doctor's real name (`getAuthUser()?.full_name`). | *"Love that the AI drafts it and I approve before it goes out — huge trust builder. Just put the 'Sent' confirmation right where my cursor is, and don't hardcode another doctor's name if I log in as myself."* |
| **4. Check the status of a newly linked low-risk patient (empty state)** | Clicked **`Scan Patient QR`** (tested `ScanPatientQrModal.tsx`) → inspected a newly linked patient card with `0` meds and `0` discomforts. | Inside `ScanPatientQrModal.tsx`, the raw **`QR Signed Token (scanned or pasted manually)`** `<textarea>` sits right below the camera button looking intimidating and cluttered (should be a collapsed fallback). On the newly linked patient Detail Panel, it just shows plain gray text `"No active medicines recorded."` and `"No discomforts logged yet."` — **no positive `"Stable / Onboarding"` status badge** or link timestamp, and **`Run AI Doctor Review`**, **`Acknowledge`**, and **`Request Earlier Visit`** are all still bright and active identically to an urgent case. | *"Wait — is this patient fine, or did their logs fail to load? Give me a calm 'Newly linked — no alerts yet' card with the link date so I know in one second it's not broken."* |

#### Overall Observations
- **What worked well:** Clean desktop 2-column layout, severity-sorted queue, human-in-the-loop **`Run AI Doctor Review`** preview + approve step, and lazy-loaded camera QR scanner with manual paste fallback.
- **What was difficult / confusing:** Sparse v2 queue cards (missing age/conditions/last log/reviewed status), hidden free-text-only logs in v2 mode, un-distinguished empty state for newly linked low-risk patients, hardcoded `"Dr. Meera Sen"` in manual **`Request Earlier Visit`**, and far-away top-bar confirmation toast.
- **Missing features expected:** Severity sparkline & adherence % inside the Doctor Detail Panel, queue filter/search bar, inline `"Sent!"` feedback next to clinician action buttons, and a clear `"Newly linked / Stable"` empty state.
- **What surprised the observer:** User 4 appreciated the **hard safety guardrail** in the AI draft note (`"never change your dose without asking your doctor"`) and called it *"the exact thing liability committees care about."*

#### User Feedback
- **Easiest part:** *"The AI draft review + Approve & Send flow — genuinely saves typing between patients."*
- **Most difficult part:** *"Telling a truly healthy newly-linked patient apart from a blank loading error, and scanning sparse queue cards."*
- **What they would improve:** *"Show adherence % + sparkline on the doctor screen, collapse the raw JWT paste box inside the QR scanner, and show 'Reviewed' badges on the queue."*
- **Would they use it in real life and why:** *"Yes, as a lightweight triage summary before follow-ups — especially if it sits inside 1 clean screen without scrolling through noise."*

#### Top 3 Learnings
1. Clinicians in a 5-minute break need **status differentiation** between *"healthy / newly linked"* and *"no data / broken sync."*
2. `displayLogs` hiding free-text-only check-ins in v2 mode is a real clinical visibility risk.
3. Confirmation feedback should appear *next to the action button* (not detached in a header banner 500px away).

---

### User 5 — System Admin / Proxy Admin (Technical clinic operator)

#### Task-Wise Results
| Task | What the user did (exact UI elements clicked) | Where they struggled or got confused (real UX friction found in codebase) | Exact verbatim quote |
| :--- | :--- | :--- | :--- |
| **1. Verify backend health and active user accounts/roles** | Signed in as `admin` → landed on `/admin` (`AdminPage.tsx`) → looked at **`Dev Settings & Backend Health`** card → clicked **`Check /api/health`** → scanned **`Users & Roles`** table. | **No automatic health check runs on page mount** — the card shows *zero* status pill until you manually click **`Check /api/health`**. In `Users & Roles`, the **`Deactivate`** button renders even on the **admin's own row** (clicking hits a backend 400 error!) and has **no confirmation dialog** before instantly toggling an account off. Header uses raw DB column name **`patient_hash`**. | *"Why do I have to click a button just to see if the backend is alive when I open the Admin Console? Also don't let me click 'Deactivate' on my own admin row — just disable it."* |
| **2. Find proof a doctor sent a note to a patient and locate log export** | Scrolled to **`Audit Logs`** → selected **`doctor`** in role dropdown → typed `note` in **`Search action or hash...`** → checked **`LLM: LIVE` / `LLM: FALLBACK`** pill & raw JSON `metadata` → clicked **`CSV`** button. | **Search + role filter + CSV export** worked well once spotted! However, **`CSV`** button label is very terse (a tiny button just saying **`CSV`**), there is **no action/event-type filter dropdown** (e.g., `Doctor Notes`, `Triage / LLM`, `Auth`, `Links`), and if a search returns zero matches there is **no `"No matching audit logs"` empty state** — just a blank white box! Also raw JSON metadata dumps in tiny `text-[10px]` mono text. | *"Search works, and those 'LLM: LIVE' / 'FALLBACK' pills are awesome. Give me a proper event filter and an 'Export CSV' label — and definitely show a message when a filter matches zero rows."* |
| **3. Switch the app to local mock mode if the live backend goes offline** | Toggled **`USE_MOCK (v1 Local)`** checkbox inside **`Dev Settings & Backend Health`** (or clicked gear icon `DevSettingsModal.tsx`) → clicked **`Save Settings`**. | **Confusing dual location & risky button placement:** `Reset Demo Data` sits right next to `Save Settings` with **no confirmation dialog** and **no label clarifying it ONLY wipes local browser `localStorage`**, NOT PostgreSQL! Also, toggling `USE_MOCK` uses the raw code constant name **`USE_MOCK (v1 Local)`** instead of clear operational wording (`Offline Demo Mode`), and toggling it off when the server is down doesn't show which URL failed. | *"Hold on — if I click 'Reset Demo Data' right here on the live Admin Console, does it wipe Postgres or just my browser?! That needs a huge clear label and a confirmation popup."* |

#### Overall Observations
- **What worked well:** **`LLM: LIVE` / `LLM: FALLBACK`** badges on audit rows, role filter + search + CSV export, single-page visibility across health, users, and audit logs.
- **What was difficult / confusing:** No auto health-check on mount, **`Reset Demo Data`** lacking scope label & confirmation, **`Deactivate`** shown on admin's own row without confirmation, missing empty state on filtered audit logs, and raw code names (`USE_MOCK`, `patient_hash`).
- **Missing features expected:** Auto-polling/mount `/api/health` badge (`Online` / `Offline` / `Mock`), action-type filter dropdown for audit logs, clear *"No matching logs"* empty state, confirmation modal on destructive actions, and disabling self-deactivation.
- **What surprised the observer:** User 5 double-checked the code before daring to click **`Reset Demo Data`** because nothing on screen stated it wouldn't drop the clinic database.

#### User Feedback
- **Easiest part:** *"Seeing the `LLM: LIVE` vs `LLM: FALLBACK` badge right in the audit logs — super easy to verify Ollama is actually responding."*
- **Most difficult part:** *"Knowing whether 'Reset Demo Data' touches Postgres or just localStorage, and noticing zero empty-state text when filtering logs."*
- **What they would improve:** *"Auto-run `/api/health` on load, guard destructive buttons with confirm prompts, and disable self-deactivate on the current admin row."*
- **Would they use it in real life and why:** *"Yes — it already covers the exact operational checks I need (health, roles, audit trail, fallback). Just needs basic operator safety rails."*

#### Top 3 Learnings
1. Never place a destructive button (**`Reset Demo Data`**, **`Deactivate`**) without explicit scope (*"local browser only"*) and confirmation.
2. An Admin Console should show live system health **immediately on load**, not only after a manual click.
3. Empty search/filter results need an explicit message (`"No logs match your filters"`).

---

## 2. System Usability Scale (SUS) Ratings

Scale: `1` = Strongly Disagree, `5` = Strongly Agree  
Formula: Odd items = `(rating − 1)`, Even items = `(5 − rating)`, Total = `sum × 2.5`

| # | SUS Statement | User 1 (Older Pt) | User 2 (Busy Pt) | User 3 (New Pt) | User 4 (Doctor) | User 5 (Admin) |
| :- | :--- | :-: | :-: | :-: | :-: | :-: |
| 1 | I think that I would like to use this system frequently. | 4 | 5 | 4 | 5 | 4 |
| 2 | I found the system unnecessarily complex. | 2 | 2 | 2 | 2 | 2 |
| 3 | I thought the system was easy to use. | 4 | 4 | 4 | 4 | 4 |
| 4 | I think that I would need the support of a technical person to be able to use this system. | 3 | 1 | 2 | 2 | 1 |
| 5 | I found the various functions in this system were well integrated. | 3 | 4 | 4 | 4 | 4 |
| 6 | I thought there was too much inconsistency in this system. | 2 | 2 | 3 | 3 | 2 |
| 7 | I would imagine that most people would learn to use this system very quickly. | 3 | 4 | 4 | 4 | 4 |
| 8 | I found the system very cumbersome to use. | 3 | 2 | 2 | 2 | 2 |
| 9 | I felt very confident using the system. | 3 | 4 | 3 | 3 | 4 |
| 10 | I needed to learn a lot of things before I could get going with this system. | 2 | 2 | 3 | 2 | 2 |
| | **Odd sum (`rating - 1`)** | 12 | 16 | 14 | 15 | 15 |
| | **Even sum (`5 - rating`)** | 13 | 16 | 13 | 14 | 16 |
| | **Total raw sum (0–40)** | 25 | 32 | 27 | 29 | 31 |
| | **SUS Score (`sum × 2.5`)** | **62.5** | **80.0** | **67.5** | **72.5** | **77.5** |

### Overall Average SUS Score: **`72.0 / 100`**
- **Range:** `62.5` – `80.0`
- **Interpretation:** Grade **C+ (Good-Marginal)** — below the `80` benchmark, justifying a **Version 2 UI/UX polish iteration** focused on removing developer clutter from patient views and upgrading Timeline/Sparkline clarity.

---

## 3. Top 4 Usability Findings (Grounded in Current Codebase)

### Finding 1 — Developer Controls, Mystery Header Icons & Demo Noise Exposed on Patient Screens
- **Severity:** **High** *(Top 2 — visually obvious, self-contained React UI/UX upgrade)*
- **Affected Users & Exact Quotes:**
  - **User 1:** *"Wait, why is there a bright yellow demo button right under my name? Did I open a test version? And what are all these little icons at the top — I don't know which one logs me out."*
  - **User 3:** *"Hold on — what is 'Tag: pt_f8f...' under my hello? And why is there a little shield icon and a wrench-style settings button up here? Did I get into some admin area by mistake?"*
- **Exact File / Component & Screen Name:**
  - `src/components/Layout.tsx` (Top header bar across all screens)
  - `src/pages/HomePage.tsx` (Greeting header card)
  - `src/pages/LoginPage.tsx` (`Mode: v1 Mock` subtitle & `Demo Accounts` box)
- **1-Line Recommendation:** Hide demo/developer controls from live patients, clean up the top header with clear accessible labels/menu, and replace raw `pt_...` / `Mode:` jargon with calm patient-friendly text.
- **Detailed Recommendation:**
  1. In `HomePage.tsx`, only render the yellow **`Demo: Trigger Due Reminder`** button when `useMock === true` (or inside `DevSettingsModal`). Give **`Enable Alerts`** clean visual separation and replace **`Tag: pt_...`** under the patient greeting with friendly status copy (e.g., *"Daily medication & symptom tracker"*).
  2. In `Layout.tsx`, replace the cramped row of unlabeled icon buttons (`Download`, `Shield`, `LogOut`, `Settings`) on narrow mobile viewports with a crisp **`Install`/`Update`** pill + labeled **`Sign out`** icon (and hide the `Settings` gear icon in live v2 mode for non-admins, keeping it accessible via `/admin` or mock mode).
  3. On `LoginPage.tsx`, hide the `Demo Accounts` chips when `useMock === false` (or put them behind a subtle collapsed `"Demo credentials"` link) and soften `"Mode: v2 API"` to a friendly status badge.

---

### Finding 2 — Missing Adherence KPI, Filter Pills & Mobile-Unreadable Sparkline on `/timeline`
- **Severity:** **High** *(Top 2 — visually obvious, self-contained React UI/UX upgrade)*
- **Affected Users & Exact Quotes:**
  - **User 1:** *"I see little colored dots on this chart, but which day was the orange one? On my phone I can't tell. And I have to scroll past every single tablet I took just to find my headaches."*
  - **User 2:** *"Everything below it is just one long mixed feed though. Give me filter pills and show my adherence % at the top so I don't have to export a PDF just to check."*
- **Exact File / Component & Screen Name:**
  - `src/pages/TimelinePage.tsx` (`Visit Summary` screen)
  - `src/components/SeveritySparkline.tsx` (`Severity Trend` card)
- **1-Line Recommendation:** Add an on-screen **Adherence & Check-In Summary Card**, interactive filter pills (`All`, `Symptoms`, `Dose Changes`, `Adherence`, `Doctor Notes`), visible **Doctor Notes**, and tappable/date-labeled points on `SeveritySparkline`.
- **Detailed Recommendation:**
  1. Add a 3-stat summary strip right beneath the **`Pattern Noticed`** banner on `TimelinePage.tsx`: **Adherence %**, **Discomfort Logs**, and **"Feeling Fine" Days** (currently trapped inside the hidden `PrintableSummary.tsx`).
  2. Add filter pills (`All` | `Symptoms` | `Dose Changes` | `Adherence` | `Doctor Notes`) so users can jump straight to symptoms or dose changes before a doctor visit, and render **Doctor Notes** directly on `/timeline` (not only inside the printed PDF).
  3. Upgrade `SeveritySparkline.tsx` with visible **start/end date labels**, subtle horizontal severity labels (`Low` / `Med` / `High`), and **clickable/tappable dots** that reveal a crisp inline callout (`Dec 19 — Medium • Headache`) on mobile.
  4. Make the header stack cleanly on narrow phones and clarify button text to **`Save / Print 1-Page PDF`** so new patients know it saves locally rather than emailing the doctor automatically.

---

### Finding 3 — Confusing Doctor-Linking / Revoke Flow, Missing Countdown & Intimidating QR Paste Box
- **Severity:** **Medium**
- **Affected Users & Exact Quotes:**
  - **User 1:** *"And if I tap that red revoke button, does it kick out my main doctor too? Oh — I didn't realize there's a separate list under Profile."*
  - **User 3:** *"What does 'Copy token' even do? Should I WhatsApp that to the doctor? ... I'd feel safer if it just listed what's shared."*
  - **User 4:** *"Collapse the raw JWT paste box inside the QR scanner..."*
- **Exact File / Component & Screen Name:**
  - `src/components/LinkDoctorQrModal.tsx` (`Link Doctor (QR + Code)` modal)
  - `src/components/ScanPatientQrModal.tsx` (`Scan Patient QR & Verify Code` modal)
- **1-Line Recommendation:** Add a live 10-minute countdown timer and plain-language *"What is shared"* summary, tuck raw token copy/paste into a collapsible `"Manual fallback"` section, and link users to **`Profile`** for per-doctor revocation.
- **Detailed Recommendation:**
  1. In `LinkDoctorQrModal.tsx`, show a live `MM:SS` expiry countdown, add a compact 2-bullet box (*"Shared: medicines, dose changes, symptom logs • Not shared: password, raw IDs"*), collapse **`Copy token`** inside `"Trouble scanning? Manual fallback"`, and replace the all-or-nothing red revoke button with a subtle link to **`Manage Linked Doctors → Profile`**.
  2. In `ScanPatientQrModal.tsx`, collapse the raw **`QR Signed Token`** `<textarea>` inside a `"Having camera trouble? Paste token manually"` toggle so the camera scanner stays front and center.

---

### Finding 4 — Doctor Empty-State Ambiguity, Hidden Free-Text Logs & Admin Safety Rails
- **Severity:** **Medium**
- **Affected Users & Exact Quotes:**
  - **User 4:** *"Wait — is this patient fine, or did their logs fail to load? Give me a calm 'Newly linked — no alerts yet' card with the link date..."*
  - **User 5:** *"Why do I have to click a button just to see if the backend is alive when I open the Admin Console? Also don't let me click 'Deactivate' on my own admin row — just disable it."*
- **Exact File / Component & Screen Name:**
  - `src/pages/DoctorPage.tsx` (`Doctor Portal` screen)
  - `src/pages/AdminPage.tsx` (`Admin Console` screen)
- **1-Line Recommendation:** Fix v2 free-text-only log visibility and newly-linked empty states on `DoctorPage`, auto-run `/api/health` on `/admin` mount, and guard destructive admin actions with scope labels and confirmation prompts.
- **Detailed Recommendation:**
  1. In `DoctorPage.tsx`, include free-text-only check-ins (`l.symptoms.length > 0 || Boolean(l.free_text)`) in `displayLogs`, use the logged-in doctor's real `full_name` instead of hardcoded `"Dr. Meera Sen"`, move sent-action feedback inline beside the buttons, and render a calm **`Newly linked — no discomfort alerts yet`** card with the link timestamp for low-risk empty patients.
  2. In `AdminPage.tsx`, trigger `checkBackendHealth()` automatically on mount, disable **`Deactivate`** on the currently signed-in admin row, add `window.confirm()` before deactivating users or resetting demo data, rename **`Reset Demo Data`** to **`Reset Local Browser Demo Data`**, add an empty-state message for filtered audit logs, and rename **`CSV`** → **`Export CSV`**.
