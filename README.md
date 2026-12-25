# Mental Health Care

A privacy-first, full-stack educational wellness web application built from scratch to demonstrate clean software architecture, responsible machine learning, validated mental health screening tools, and safe generative AI integration.

> **Educational & Portfolio Notice:** This repository is built for **demonstration and learning purposes only — not for public clinical use**. Neither the machine learning model nor the screening tools provide medical diagnoses, and the AI chatbot is not a therapist, doctor, or emergency service. If you or someone you know is in immediate crisis, please contact local emergency services or visit [findahelpline.com](https://findahelpline.com/).

---

## Project Overview

**Mental Health Care** brings together three distinct, well-separated pillars inside one clean monorepo:

1. **Personal Wellness Tools** — daily mood tracking (`1–10` scale with weekly/monthly trend charts), a private local journal (create/edit/search/filter/delete), and guided breathing exercises (`4-4-4-4` Box, `4-7-8`, and Deep breathing).
2. **Validated Screening & ML Insights** — standard public-domain **PHQ-9** and **GAD-7** screening assessments (scored server-side with safety-first question 9 guidance) alongside a **scikit-learn Random Forest** workplace survey model trained on the OSMI 2014 dataset.
3. **Optional AI Wellness Companion** — a **Google Gemini** chatbot wired exclusively through the Flask backend with multi-turn context, strict privacy boundaries, and deterministic self-harm safety detection prior to calling the model.

Every persistent feature requires **explicit opt-in user consent**, supports **two-step deletion**, and stores data only in a local SQLite database (`sqlite3`).

---

## Key Features

- **Unified Wellness Dashboard (`/`)** — Quick access to all 7 tools, live 7-day wellness overview, mood trend line chart, latest screening/survey cards, and chronological recent activity feed (zero mock data).
- **Daily Mood Tracker (`/mood`)** — `1–10` mood scale, multi-select emotion tags, optional notes, Weekly/Monthly/All `Recharts` visualizations, summary statistics (average, min–max, trend, top emotion), and date-wise history.
- **Private Local Journal (`/journal`)** — Create, edit, and delete reflections with timestamps, emotion tags, search, and emotion filters. Stored strictly in local SQLite and **never** sent to Gemini.
- **Guided Breathing Exercises (`/breathing`)** — Box (`4-4-4-4`), `4-7-8`, and Deep (`4-2-6`) breathing with animated circle, phase timers, Start/Pause/Resume/Reset controls, and optional session logging.
- **PHQ-9 & GAD-7 Screenings (`/phq-9`, `/gad-7`)** — Exact standard two-week timeframe and validated public-domain wording, server-side scoring and severity bands, and **immediate compassionate safety support** whenever PHQ-9 question 9 is endorsed (`> 0`), regardless of total score.
- **Workplace Survey ML Model (`/assessment`, `/results`)** — 22-feature guided survey connected to a leak-free Random Forest pipeline (`osmi-rf-1.0.0`), displaying predicted category and estimated class probabilities with interactive donut and bar charts.
- **Gemini AI Wellness Chat (`/chat`)** — Warm, non-judgmental conversational support with starter prompts, typing indicator, session-only history, clear-chat confirmation, and region-aware crisis resources.
- **Saved History (`/history`)** — Tabbed management for PHQ-9/GAD-7 screenings and workplace survey records with expandable details and two-step delete confirmation.
- **Accessibility & Performance** — Route-level `React.lazy()` code splitting (main app entry `12.66 kB` / `4.49 kB` gzip), shimmer loading skeletons, skip-to-content link, `Escape`-key drawer/confirm dismissal, `:focus-visible` outlines, reduced-motion support, and responsive layouts verified across desktop, tablet, and mobile.

---

## Screenshots

*(Add screenshots of your local running app to `docs/screenshots/` and replace the placeholders below before publishing on GitHub.)*

| Dashboard | PHQ-9 Screening & Safety Support |
| :---: | :---: |
| *`docs/screenshots/dashboard.png` (pending)* | *`docs/screenshots/phq9.png` (pending)* |

| Workplace Survey Results (Charts) | Mood Tracker & Breathing |
| :---: | :---: |
| *`docs/screenshots/results.png` (pending)* | *`docs/screenshots/mood.png` (pending)* |

| Private Journal | AI Wellness Chat |
| :---: | :---: |
| *`docs/screenshots/journal.png` (pending)* | *`docs/screenshots/chat.png` (pending)* |

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router 7, Recharts, Lucide Icons, plain CSS |
| **Backend API** | Python 3.13, Flask 3 (app factory + Blueprints), Flask-CORS, `python-dotenv` |
| **Machine Learning** | scikit-learn (`RandomForestClassifier`), Pandas, NumPy, Joblib |
| **AI Chatbot** | Official Google Gen AI Python SDK (`google-genai`) |
| **Database** | SQLite via Python's built-in `sqlite3` (parameterized SQL, zero ORMs) |
| **Security & Quality** | Security headers, CORS allowlist, sliding-window rate limiter, `unittest` (50 tests), `npm audit`, `pip-audit` |

---

## Architecture

The project uses a clean **monorepo** separating UI, API, offline ML training, documentation, and tests:

```text
React + Vite Frontend (localhost:5173)
        │  HTTP / JSON (fetch)
        ▼
Flask REST API (127.0.0.1:5000)
  • Security headers, CORS allowlist, 1 MB payload cap, rate limiting
  • Layered: routes/ → services/ → database/
        ├──► Random Forest Pipeline (.joblib, loaded once at startup; zero DB writes)
        ├──► PHQ-9 & GAD-7 Server-Side Scorer (zero DB writes without consent)
        ├──► SQLite via built-in sqlite3 (writes ONLY with explicit consent: true)
        └──► Google Gemini API (server-side key only; safety guard runs first)
```

For full architectural details and consent-based request flows, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Deep Dive: Core Components

### 1. Random Forest Model (Informational Only — Not a Medical Diagnosis)
- **Dataset:** Publicly licensed **OSMI 2014 Mental Health in Tech Survey** (`survey.csv`, CC BY 4.0 / CC-BY-SA 4.0, Open Sourcing Mental Illness; `1,259` usable responses). The raw CSV and generated `.joblib` binary are excluded from Git; [backend/ml_models/model_metadata.json](backend/ml_models/model_metadata.json) documents the exact feature contract and metrics.
- **Leak-Free Pipeline:** Stateless row-wise cleaning (`Age` bounds `[18, 100]`, deterministic `Gender` normalization) followed by a stratified `80/20` split (`1,007` train / `252` test, `random_state=42`). Imputation and one-hot encoding are fitted strictly on the training split inside a scikit-learn `ColumnTransformer` + `Pipeline`.
- **Target & Meaning:** Estimates patterns associated with self-reported treatment seeking (`treatment`: `Yes`/`No`) from the historical 2014 workplace survey. **Outputs are strictly informational survey-pattern estimates (predicted category and estimated class probabilities) — never a clinical diagnosis.**
- **Held-Out Test Metrics (`osmi-rf-1.0.0`):**

| Metric | Score |
| :--- | :--- |
| 5-Fold CV Accuracy (Train split) | `81.83% ± 1.80%` |
| Test Accuracy | `80.95%` |
| Precision (`Yes` / Macro) | `79.41%` / `81.09%` |
| Recall (`Yes` / Macro) | `84.38%` / `80.90%` |
| F1-Score (`Yes` / Macro) | `81.82%` / `80.91%` |

*(Confusion matrix `['No', 'Yes']`: `[[96, 28], [20, 108]]`.)*

### 2. Validated PHQ-9 & GAD-7 Screening Tools
- Uses the exact standard public-domain wording, two-week timeframe, and `0–3` response scale (*Not at all* to *Nearly every day*).
- **PHQ-9 (0–27):** Minimal (`0–4`), Mild (`5–9`), Moderate (`10–14`), Moderately severe (`15–19`), Severe (`20–27`). Endorsing **question 9** (`> 0`) immediately displays compassionate urgent safety guidance and crisis helplines **independent of total score**.
- **GAD-7 (0–21):** Minimal (`0–4`), Mild (`5–9`), Moderate (`10–14`), Severe (`15–21`).
- Scores and severity categories are always computed **server-side**; client-supplied scores are rejected.

### 3. Google Gemini AI Integration
- Uses the official `google-genai` Python SDK behind `POST /api/chat`.
- **Requires your own API key:** Live AI replies only work when you provide your own `GEMINI_API_KEY` in `backend/.env`. The key is never exposed to React or the browser.
- **Safety-First Guardrail:** Deterministic self-harm/suicide pattern detection runs *before* any Gemini call (works even without an API key) and prioritizes urgent human support and regional crisis helplines.
- **Strict Isolation:** PHQ-9/GAD-7 answers, mood logs, private journal entries, and workplace survey records are **never** forwarded to Gemini.

---

## Installation & Running Locally

### Prerequisites
- Python `3.11+` (tested on `3.13.7`)
- Node.js `18+` and npm (tested on Node `v26.15.1` / npm `11.21.3`)
- Git

### 1. Clone & Set Up Backend

```powershell
git clone https://github.com/aryannbhandari29/mental-health-care.git
cd mental-health-care\backend

python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

*(On macOS / Linux, activate with `source .venv/bin/activate` and copy with `cp .env.example .env`.)*

*(Optional)* Add your own Gemini API key to `backend/.env` to enable live AI chat (leaving it blank keeps the app running honestly with `/api/chat/status` reporting `configured: false`):
```env
GEMINI_API_KEY=your_own_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 2. Download Dataset & Generate the Random Forest Model *(Required for `/api/predict` & ML tests)*

Because `survey.csv` and `mental_health_rf.joblib` are excluded from Git, regenerate the model once after cloning (all other features — dashboard, PHQ-9, GAD-7, mood tracker, journal, breathing, and chatbot safety guard — still start and work even without the `.joblib` file, with `POST /api/predict` gracefully returning `503 Service Unavailable`):

```powershell
cd ..
New-Item -ItemType Directory -Path "ml\data\raw" -Force | Out-Null
Invoke-WebRequest `
  -Uri "https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv" `
  -OutFile "ml\data\raw\survey.csv"
.\backend\.venv\Scripts\python.exe ml\train.py
```

*(See [ml/README.md](ml/README.md) for macOS/Linux commands, Figshare/OpenML archive references, and CC BY 4.0 licensing details.)*

### 3. Set Up Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

### 4. Start Both Servers

**Terminal 1 — Flask API (`http://127.0.0.1:5000`):**
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python run.py
```

**Terminal 2 — React + Vite (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

Visit `http://localhost:5173`.

---

## Testing & Verification Results

All automated tests and security audits were executed locally prior to publishing:

| Verification | Command | Result |
| :--- | :--- | :--- |
| **Backend Unit & Security Tests** | `.\backend\.venv\Scripts\python.exe -W default -m unittest discover -s tests -v` | **`50 / 50` passed** (`5.392s`) |
| **Production-Mode API Integration** | `ProductionConfig` (`debug=False`) smoke suite | **Passed** (headers, CORS, ML, PHQ-9/GAD-7, consent CRUD, chatbot safety & `503`) |
| **Frontend Production Build** | `cd frontend && npm run build` | **Passed** (`4.11s`, code-split; main entry `12.66 kB` / `4.49 kB` gzip) |
| **Frontend Dependency Audit** | `cd frontend && npm audit` | **`0` vulnerabilities** |
| **Python Dependency Audit** | `.\backend\.venv\Scripts\python.exe -m pip_audit -r backend\requirements.txt` | **`No known vulnerabilities found`** |
| **Headless Chrome E2E & Responsive** | Desktop `1440×900`, Tablet `768×1024`, Mobile `375×812` | **`33 / 33` route checks passed**, `0` console errors, `0` failed requests |

*(Note: Gemini API calls in automated tests are **mocked** because no live `GEMINI_API_KEY` is bundled with this repository.)*

---

## Privacy, Security & Limitations

- **Consent-Only Persistence:** Assessment predictions, screening scoring, and chat turns never save automatically. All write endpoints enforce strict boolean `consent: true` (`403` for `false`, `400` for missing/invalid).
- **No Browser Storage of Sensitive Data:** Static scans confirmed zero use of `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie` in `frontend/src/`.
- **Single-User Educational Scope:** Authentication and multi-user authorization are intentionally **not** implemented. Do not expose this server publicly without adding auth, TLS, encrypted storage (PostgreSQL or SQLCipher), and shared rate limiting (Redis/proxy).
- **SQLite Encryption:** Local SQLite files are plaintext at rest; protect with OS full-disk encryption or migrate to an encrypted database before production use.
- **Regex Safety Limits:** Keyword/pattern-based self-harm detection cannot recognize every indirect expression, metaphor, or typo; never rely on automated tools for emergency care.
- **Historical ML Dataset:** The OSMI 2014 survey mainly represents 2014 English-speaking tech workers and does not generalize clinically.

For the complete security audit, controls, and production deployment checklist, see [SECURITY.md](SECURITY.md) and [docs/DEPLOYMENT_CHECKLIST.md](docs/DEPLOYMENT_CHECKLIST.md).

---

## Project Structure

```text
mental-health-care/
├── backend/              # Flask API, sqlite3 layer, services, rate limiter, tests metadata
├── frontend/             # React + Vite + CSS client app (11 lazy-loaded pages)
├── ml/                   # Offline Random Forest training pipeline & dataset docs
├── docs/                 # ARCHITECTURE.md & DEPLOYMENT_CHECKLIST.md
├── tests/                # 50 automated backend tests (unittest)
├── SECURITY.md           # Security audit, privacy notes & deployment requirements
├── .gitignore            # Excludes .env, *.db, *.joblib, raw CSV, .venv, node_modules, dist
└── README.md
```

---

## License & Attribution

- **OSMI 2014 Mental Health in Tech Survey:** Open Sourcing Mental Illness (CC BY 4.0 / CC-BY-SA 4.0).
- **PHQ-9 & GAD-7:** Kroenke, Spitzer & Williams (2001); Spitzer, Kroenke, Williams & Löwe (2006) — public domain screening instruments.
