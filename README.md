# Mental Health Care

**Your Personal Mental Wellness Companion**

A full-stack mental wellness web application built with **React**, **Vite**, **Flask**, **SQLite**, **scikit-learn**, and the **Google Gemini API**. It combines validated mental health screening tools, daily mood and journaling workflows, guided breathing exercises, a historical workplace survey model, and a consent-gated personalized AI wellness companion in a calm, responsive interface.

![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.4-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.x-000000?logo=flask&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-sqlite3-003B57?logo=sqlite&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-1.10-F7931E?logo=scikitlearn&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-google--genai-8E75B2?logo=google&logoColor=white)
![Tests](https://img.shields.io/badge/Backend_Tests-56%2F56_Passing-2EB85C)

> **Important Notice:** This project is built for **educational, self-reflection, and portfolio demonstration purposes only — not for clinical use**. PHQ-9 and GAD-7 are screening tools, not medical diagnoses. The workplace survey machine learning model estimates historical treatment-seeking patterns, and AI-generated responses are not a substitute for professional mental healthcare or emergency services. If you are in immediate distress, contact local emergency services or visit [findahelpline.com](https://findahelpline.com/).

---

## Table of Contents

- [Application Overview](#application-overview)
- [Application Screenshots](#application-screenshots)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Machine Learning](#machine-learning)
- [AI Support & Personalization](#ai-support--personalization)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [Privacy and Security](#privacy-and-security)
- [Testing & Verification](#testing--verification)
- [Limitations and Disclaimer](#limitations-and-disclaimer)
- [Future Improvements](#future-improvements)
- [Author & Attribution](#author--attribution)

---

## Application Overview

**Mental Health Care** provides students and individuals with a calm, unified workspace to reflect on their day-to-day wellbeing while keeping full control over what information is stored or shared.

- **Problem addressed:** Mental wellness resources are often fragmented across disconnected forms, static questionnaires, and generic chatbots that lack context or clear privacy controls.
- **Who benefits:** Students, learners, and individuals seeking structured self-reflection, mood pattern awareness, calming exercises, and gentle conversational support — as well as reviewers evaluating clean full-stack architecture and responsible AI/ML practices.
- **Role of Machine Learning:** A leak-free **scikit-learn Random Forest** pipeline analyzes the historical **OSMI 2014 Mental Health in Tech Survey** to estimate treatment-seeking patterns as an optional workplace survey tool (separate from PHQ-9 and GAD-7).
- **Role of Generative AI:** The **Google Gemini** backend integration acts as a warm, safety-first wellness companion that can incorporate a user's authoritative saved PHQ-9, GAD-7, workplace survey, mood history, and *explicitly consented* journal excerpts to offer context-aware, non-diagnostic support.

---

## Application Screenshots

All screenshots below were captured directly from the running application (`1280×820`) using isolated synthetic demonstration data. No real personal data, credentials, or API keys are included.

### Dashboard & Daily Overview

![Dashboard overview showing live saved counts, weekly wellness progress, and quick actions](docs/screenshots/dashboard.png)

*Unified dashboard presenting real saved screening totals, 7-day average mood, journal and breathing counts, weekly activity progress, quick navigation tiles, and recent activity.*

### Validated Screening Assessments (PHQ-9 & GAD-7)

| PHQ-9 Depression Screening | GAD-7 Anxiety Screening |
| :---: | :---: |
| ![PHQ-9 two-week questionnaire with progress bar and pill answer cards](docs/screenshots/phq9-assessment.png) | ![GAD-7 two-week questionnaire with progress bar and pill answer cards](docs/screenshots/gad7-assessment.png) |

*Standard two-week PHQ-9 (0–27) and GAD-7 (0–21) questionnaires scored server-side with color-coded result summaries, range charts, and immediate urgent safety guidance when PHQ-9 item 9 is endorsed.*

### Mood Tracking, Journaling & Breathing Exercises

| Mood Tracker Trends & Monthly Calendar | Private Journal |
| :---: | :---: |
| ![Mood tracker showing 30-day trend area chart and color-coded monthly calendar](docs/screenshots/mood-tracker.png) | ![Private journal showing emotion filter, search, and left-bordered reflection cards](docs/screenshots/journal.png) |

![Guided box breathing exercise showing the expanding breathing circle mid-inhale](docs/screenshots/breathing-exercises.png)

*Daily mood check-ins with trends and monthly calendar views, a searchable/editable private journal (excluded from Gemini unless explicitly consented), and animated Box (`4-4-4-4`), `4-7-8`, and Deep (`4-2-6`) breathing timers.*

### AI Support, Analytics & History

| Personalized AI Support | Wellness Reports & Analytics |
| :---: | :---: |
| ![AI Support interface showing personalization banner, privacy button, and starter prompts](docs/screenshots/ai-support.png) | ![Wellness reports showing mood trend, activity breakdown bar chart, and screening line chart](docs/screenshots/reports.png) |

*AI Support includes an unobtrusive personalization banner, per-category sharing toggles, explicit journal consent, optional student sign-in, and delete-all controls. Reports visualize only real saved records using Recharts.*

### Workplace Survey, Saved History & Model Transparency

| Workplace Wellness Survey | History & Progress |
| :---: | :---: |
| ![Four-step optional workplace wellness survey form](docs/screenshots/workplace-survey.png) | ![History and progress page with five category tabs and delete controls](docs/screenshots/assessment-history.png) |

![Model Information page displaying OSMI 2014 evaluation metrics and confusion matrix](docs/screenshots/model-info.png)

*The optional 4-step OSMI survey and its evaluation methodology are kept cleanly separated from clinical screenings.*

---

## Features

| Feature | Route | Description |
| :--- | :--- | :--- |
| **Dashboard** | `/` | Greeting, 4 real-data summary stat cards, weekly wellness activity progress bar, 2×3 Quick Actions grid, and chronological recent activity. |
| **AI Support** | `/chat` | Google Gemini-powered wellness companion with dynamic personalized context injection, region-aware crisis resources, deterministic self-harm safety guard, starter prompts, typing indicator, optional gentle screening links, and a **Personalization & Privacy** modal. |
| **PHQ-9 Screening** | `/phq-9` | Validated 9-question two-week depression screening (`0–27`) with server-side scoring, severity bands, range chart, explicit consent-to-save, and immediate urgent safety guidance whenever item 9 is `> 0`. |
| **GAD-7 Screening** | `/gad-7` | Validated 7-question two-week anxiety screening (`0–21`) with server-side scoring, severity bands, range chart, and explicit consent-to-save. |
| **Mood Tracker** | `/mood` | 5 quick mood cards (mapped to `9/7/5/3/1`) plus exact `1–10` score chips, multi-select emotion tags, optional notes, `7D`/`30D`/`All` Recharts `AreaChart`, interactive monthly mood calendar, and delete controls. |
| **Breathing Exercises** | `/breathing` | Animated breathing circle supporting Box (`4-4-4-4`), `4-7-8`, and Deep (`4-2-6`) rhythms with configurable cycles, Start/Pause/Resume/Reset controls, and consent-gated session history. |
| **Journal** | `/journal` | Distraction-free editor with titles, timestamps, emotion tags, search, emotion filtering, edit, and two-step delete. Strictly excluded from AI personalization unless explicitly opted in. |
| **History & Progress** | `/history` | Unified 5-tab view (`Assessments`, `Mood`, `Journal`, `Breathing`, `Workplace Survey`) with expandable response details and two-step deletion. |
| **Reports** | `/reports` | Real-data analytics featuring 30-day mood average/trend chart, activity breakdown bar chart, PHQ-9 vs. GAD-7 longitudinal line chart, and frequent emotion summary. |
| **Workplace Survey & Results** | `/assessment`, `/results` | Optional 22-feature 4-step survey backed by the trained Random Forest pipeline, displaying predicted category and estimated class probabilities with donut and bar charts. |
| **Model Information** | `/model-info` (alias `/about`) | Transparent overview of the OSMI 2014 dataset, hold-out metrics, confusion matrix, known limitations, and crisis resources. |
| **Optional Student Auth** | Modal inside `/chat` | Lightweight email/password registration, sign-in, and sign-out (`scrypt` password hashing + SHA-256 hashed Bearer tokens) enabling strict multi-student data isolation. Default local mode works immediately without forcing login. |

---

## Technology Stack

Verified directly against [frontend/package.json](frontend/package.json) and [backend/requirements.txt](backend/requirements.txt):

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `6.4`, React Router `7.18.8`, Recharts `2.15`, Lucide React `0.469`, HTML, CSS (`Outfit` font), JavaScript (ES modules) |
| **Backend API** | Python `3.13`, Flask `3.x` (application factory + Blueprints), Flask-CORS, `python-dotenv` |
| **Database** | SQLite via Python's built-in `sqlite3` (parameterized SQL queries, safe schema migration, zero ORMs) |
| **Machine Learning** | scikit-learn (`RandomForestClassifier`), Pandas, NumPy, Joblib |
| **Generative AI** | Google Gemini API via the official `google-genai` Python SDK |
| **Auth & Security** | Standard library `hashlib.scrypt`, `hmac.compare_digest`, `secrets`, SHA-256 hashed session tokens, sliding-window rate limiter, HTTP security headers |
| **Testing** | Python `unittest` (`56` automated tests), headless Chrome CDP E2E verification, `npm run build` |

---

## System Architecture

The application is organized as a modular monorepo with strict separation between routing, business logic, persistence, ML inference, and AI context assembly:

```mermaid
flowchart LR
    UI["React + Vite Frontend<br/>(localhost:5173)"] -->|"HTTP / JSON + optional Bearer token"| API["Flask REST API<br/>(127.0.0.1:5000)<br/>CORS · Security Headers · Rate Limiting"]

    API --> AUTH["Student Auth Service<br/>(scrypt + hashed sessions)"]
    API --> SCR["Screening Service<br/>(PHQ-9 / GAD-7 server scoring)"]
    API --> WELL["Wellness Service<br/>(Mood · Journal · Breathing)"]
    API --> PRED["Prediction Service<br/>(Random Forest .joblib)"]
    API --> CHAT["Chatbot Service<br/>(Safety Guard → Context → Gemini)"]

    CHAT --> CTX["AI Context Engine<br/>(Consent checks before queries)"]
    AUTH --> DB[("SQLite (sqlite3)<br/>student_id-scoped tables")]
    SCR --> DB
    WELL --> DB
    CTX --> DB

    CHAT -->|"Safety-checked + consented context"| GEMINI["Google Gemini API<br/>(backend API key only)"]
    ML["Offline Training Pipeline<br/>(ml/train.py)"] -.->|"Generates .joblib + metadata"| PRED
```

For deeper architectural details and data flows, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Machine Learning

- **Training script:** [ml/train.py](ml/train.py)
- **Saved metadata:** [backend/ml_models/model_metadata.json](backend/ml_models/model_metadata.json)
- **Dataset:** **OSMI 2014 Mental Health in Tech Survey** (`survey.csv`, Open Sourcing Mental Illness, CC BY 4.0 / CC-BY-SA 4.0). `1,259` usable responses (`637` `Yes`, `622` `No`). Four non-feature columns (`Timestamp`, `Country`, `state`, `comments`) are dropped.
- **Preprocessing (leak-free):**
  - Stateless row-wise cleaning only before splitting (`Age` constrained to `[18, 100]`, deterministic `Gender` normalization to `female` / `male` / `other`, missing strings mapped cleanly to `None`).
  - Stratified `80/20` split (`1,007` training rows / `252` test rows, `random_state=42`).
  - `ColumnTransformer` fitted strictly on the training set:
    - Numeric (`Age`): median imputation.
    - Optional categorical (`self_employed`, `work_interfere`): constant `"Unknown"` imputation + `OneHotEncoder(handle_unknown="ignore")`.
    - Remaining categorical features: most-frequent imputation + `OneHotEncoder(handle_unknown="ignore")`.
- **Classifier:** `RandomForestClassifier(n_estimators=200, min_samples_leaf=2, class_weight="balanced", random_state=42, n_jobs=-1)`.
- **Verified Evaluation Metrics (`model_version: osmi-rf-1.0.0`):**

| Metric | Value |
| :--- | :--- |
| 5-Fold Cross-Validation Accuracy (train split) | `81.83% ± 1.80%` |
| Held-Out Test Accuracy (`n = 252`) | `80.95%` |
| Precision (`Yes` / Macro) | `79.41%` / `81.09%` |
| Recall (`Yes` / Macro) | `84.38%` / `80.90%` |
| F1-Score (`Yes` / Macro) | `81.82%` / `80.91%` |

**Confusion Matrix** (rows = Actual, columns = Predicted):

| Actual \ Predicted | No | Yes |
| :--- | :---: | :---: |
| **No** | `96` | `28` |
| **Yes** | `20` | `108` |

> **Scope Warning:** This model estimates historical workplace treatment-seeking patterns from a 2014 tech-worker survey. It is **not** a clinical diagnostic system and must never be treated as equivalent to PHQ-9, GAD-7, or professional evaluation.

*Note:* Both `ml/data/raw/survey.csv` and `backend/ml_models/mental_health_rf.joblib` are `.gitignore`d. Regenerate the binary locally using the setup steps below or see [ml/README.md](ml/README.md).

---

## AI Support & Personalization

Implemented in [backend/app/services/chatbot_service.py](backend/app/services/chatbot_service.py) and [backend/app/services/ai_context_service.py](backend/app/services/ai_context_service.py):

1. **Safety Guard Runs First:** Deterministic self-harm and suicide-risk pattern detection executes *before* database retrieval or Gemini calls. When triggered, it immediately returns compassionate safety guidance and region-prioritized crisis helplines (works even when `GEMINI_API_KEY` is unset).
2. **Authoritative Backend Context Retrieval:** On every normal message, the backend resolves the authenticated `student_id`, checks `ai_privacy_preferences`, and queries only enabled categories belonging to that student:
   - **PHQ-9 & GAD-7:** Latest total score, severity, all individual item responses, date, recency (`<= 14 days` vs. `OLDER`), safety flag, and up to 2 prior results.
   - **Workplace Survey:** Latest pattern category and key responses, explicitly labeled non-diagnostic OSMI 2014 context.
   - **Mood History:** Up to 14 recent entries (average, min–max, trend, top emotions, and truncated notes).
   - **Private Journal:** **Strictly disabled by default (`share_journal = 0`).** Entries are queried and sent *only* after explicit opt-in consent (`journal_consent: true`, recorded with `journal_consent_at`).
   - **Conversation Continuity:** Uses the validated bounded `history` window (max `20` turns / `16,000` characters). Conversations are **not** silently persisted to SQLite (`persisted: false`).
3. **No Spoofing or Fabrication:** Client-supplied assessment/score fields sent to `POST /api/chat` are rejected with `400 Bad Request`. Unavailable or disabled categories are explicitly marked so Gemini does not invent data.
4. **Context-Aware Assessment Hints:** When persistent depressive or anxious cues appear and the relevant screening has not been completed within the last 14 days, the backend returns gentle optional link suggestions (`/phq-9`, `/gad-7`). Casual stress mentions do not trigger recommendations.
5. **Privacy Modal in UI:** Clicking **Personalization & Privacy** on `/chat` lets the user toggle each category, provide explicit Journal consent, optionally register/sign in to an isolated student account, or permanently delete all saved records (`DELETE /api/my-data`).

---

## Project Structure

```text
mental-health-care/
├── backend/
│   ├── app/
│   │   ├── database/               # sqlite3 connection, schema migration & student-scoped repositories
│   │   ├── routes/                 # Flask Blueprints (health, auth, assessments, predictions, screenings, chatbot, wellness)
│   │   ├── services/               # Business logic, AI context engine, Gemini service, auth, ML serving
│   │   ├── utils/                  # Sliding-window in-memory rate limiter
│   │   ├── __init__.py             # Flask application factory, CORS, headers & error handlers
│   │   └── config.py               # Environment-driven config classes
│   ├── ml_models/
│   │   └── model_metadata.json     # Model feature contract & verified evaluation metrics (.joblib is git-ignored)
│   ├── .env.example
│   ├── requirements.txt
│   └── run.py
├── frontend/
│   ├── src/
│   │   ├── components/             # TopNav, Footer, ScreeningFlow, ProbabilityCharts, SafetySupportCard, Modal, etc.
│   │   ├── config/                 # assessmentSchema.js, screeningDefinitions.js, wellnessConfig.js
│   │   ├── pages/                  # Home, Chat, PHQ-9, GAD-7, Mood, Breathing, Journal, History, Reports, Assessment, Results, ModelInfo
│   │   ├── services/api.js         # Typed fetch client with optional in-memory Bearer token
│   │   ├── styles/global.css       # Unified design system
│   │   ├── App.jsx                 # Route definitions & lazy loading
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── ml/
│   ├── train.py                    # Reproducible OSMI 2014 Random Forest training pipeline
│   └── README.md                   # Dataset source & CC BY 4.0 license details
├── docs/
│   ├── screenshots/                # Genuine running-app screenshots embedded in this README
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT_CHECKLIST.md
├── tests/                          # 56 automated backend tests (unittest)
├── SECURITY.md
├── .gitignore
└── README.md
```

*(Note: `frontend/src/components/Navbar.jsx`, `frontend/src/components/DisclaimerBanner.jsx`, and `frontend/src/pages/AboutPage.jsx` exist in the repository as unimported legacy files.)*

---

## Installation and Setup

Instructions below target **Windows PowerShell** (tested on Python `3.13.7` and Node.js `v26.15.1`).

### Prerequisites
- **Python 3.11+**
- **Node.js 18+** and **npm**
- **Git**
- *(Optional)* A **Google Gemini API key** for live AI replies

### 1. Clone the Repository

```powershell
git clone https://github.com/aryannbhandari29/mental-health-care.git
cd mental-health-care
```

### 2. Backend Setup (Terminal 1)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` if you want live AI replies (never commit `.env`):
```env
GEMINI_API_KEY=your_own_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

*(Optional)* Download the OSMI 2014 dataset and train the Random Forest model so `POST /api/predict` and ML tests work (the database initializes automatically on startup via `init_db()`):

```powershell
cd ..
New-Item -ItemType Directory -Path "ml\data\raw" -Force | Out-Null
Invoke-WebRequest `
  -Uri "https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv" `
  -OutFile "ml\data\raw\survey.csv"
.\backend\.venv\Scripts\python.exe ml\train.py
```

Start the Flask API (`http://127.0.0.1:5000`):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python run.py
```

### 3. Frontend Setup (Terminal 2)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Environment Variables

### Backend (`backend/.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `FLASK_ENV` | `development` | Configuration profile (`development`, `testing`, `production`) |
| `FLASK_DEBUG` | `true` | Enables Flask debug mode in development |
| `FLASK_HOST` | `127.0.0.1` | Bind address |
| `FLASK_PORT` | `5000` | Backend server port |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed origins (wildcard `*` is rejected) |
| `DATABASE_PATH` | `instance/mental_health.db` | Optional SQLite file path |
| `MODEL_PATH` | `ml_models/mental_health_rf.joblib` | Optional trained pipeline path |
| `MODEL_METADATA_PATH` | `ml_models/model_metadata.json` | Optional model metadata path |
| `GEMINI_API_KEY` | *(blank)* | Backend-only Gemini API key (leave blank to keep setup honest) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Configurable Gemini model ID |
| `GEMINI_TIMEOUT_SECONDS` | `25` | Upstream request timeout |
| `RATE_LIMIT_ENABLED` | `true` | Enables sliding-window in-memory rate limiting |
| `CHAT_RATE_LIMIT_REQUESTS` | `20` | Max `/api/chat` requests per window |
| `CHAT_RATE_LIMIT_WINDOW_SECONDS` | `60` | Chat rate-limit window |
| `PREDICT_RATE_LIMIT_REQUESTS` | `30` | Max `/api/predict` requests per window |
| `PREDICT_RATE_LIMIT_WINDOW_SECONDS` | `60` | Predict rate-limit window |
| `AUTH_REQUIRED` | `false` | Optional config (`config.py`): when `true`, rejects unauthenticated requests with `401` |

### Frontend (`frontend/.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:5000` | Base URL for the Flask REST API |

---

## API Documentation

All routes are served under `/api`. When `Authorization: Bearer <token>` is provided, requests are strictly scoped to that authenticated student (`401` on invalid/expired tokens). When omitted and `AUTH_REQUIRED=false`, requests scope to the `'local'` profile.

| Method | Endpoint | Purpose | Auth / Consent Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check | Public |
| `POST` | `/api/auth/register` | Register student & issue Bearer token | Public |
| `POST` | `/api/auth/login` | Authenticate student & issue Bearer token | Public |
| `POST` | `/api/auth/logout` | Revoke active Bearer session | Optional token |
| `GET` | `/api/auth/me` | Active student profile metadata | Scoped by token / local |
| `POST` | `/api/predict` | Run OSMI 2014 Random Forest survey estimate | Rate-limited; never persists |
| `GET` / `POST` | `/api/assessments` | List or save workplace survey records | `POST` requires `consent: true` |
| `DELETE` | `/api/assessments/<id>` | Delete a saved workplace survey record | Scoped to `student_id` |
| `GET` | `/api/screenings/questions/<type>` | Get exact PHQ-9 (`phq9`) or GAD-7 (`gad7`) definitions | Public |
| `POST` | `/api/screenings/phq9/score` | Score PHQ-9 server-side (no DB write) | Public |
| `POST` | `/api/screenings/gad7/score` | Score GAD-7 server-side (no DB write) | Public |
| `GET` / `POST` | `/api/screenings` | List or save validated screenings | `POST` requires `consent: true` |
| `DELETE` | `/api/screenings/<id>` | Delete a saved screening record | Scoped to `student_id` |
| `GET` | `/api/wellness/emotions` | List supported emotion tags | Public |
| `GET` | `/api/wellness/summary` | 7-day wellness dashboard summary | Scoped to `student_id` |
| `GET` / `POST` | `/api/moods` | List mood entries/stats or create entry | `POST` requires `consent: true` |
| `DELETE` | `/api/moods/<id>` | Delete a mood entry | Scoped to `student_id` |
| `GET` / `POST` | `/api/journal` | Search/filter or create journal entry | `POST` requires `consent: true` |
| `PUT` / `DELETE` | `/api/journal/<id>` | Update or delete a journal entry | `PUT` requires `consent: true`; scoped |
| `GET` / `POST` | `/api/breathing` | List or save completed breathing sessions | `POST` requires `consent: true` |
| `DELETE` | `/api/breathing/<id>` | Delete a breathing session | Scoped to `student_id` |
| `GET` | `/api/chat/status` | Safe Gemini config status (never exposes key) | Public |
| `POST` | `/api/chat` | Personalized AI chat turn | Rate-limited; safety-first; `persisted: false` |
| `GET` / `PUT` | `/api/ai-privacy` | View/update AI data-sharing toggles & counts | Enabling `share_journal` requires `journal_consent: true` (`403` otherwise) |
| `DELETE` | `/api/my-data` | Permanently delete all saved records for active student | Resets `share_journal` to `0` |

---

## Privacy and Security

- **Explicit Opt-In Persistence:** All write endpoints reject missing/invalid consent (`400`) or `consent: false` (`403`).
- **Consent-Gated AI Context:** `share_journal` defaults to `0` (OFF). Enabling journal sharing requires explicit `journal_consent: true`. Unpermitted tables are never queried when assembling Gemini context.
- **Student Data Isolation:** Every user-scoped table includes `student_id` (with automatic idempotent migration for legacy databases), and every read, update, and delete filters by `WHERE student_id = ?`.
- **No Sensitive Browser Storage:** Auth tokens live only in memory in `frontend/src/services/api.js`. Assessments, moods, journals, and chat messages are never written to `localStorage`, `sessionStorage`, or cookies.
- **API Hardening:** Parameterized SQL queries throughout, strict CORS allowlist (no wildcard `*`), `1 MB` payload cap, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`, `Cache-Control: no-store` on `/api/*`), sliding-window rate limiting on `/api/chat` and `/api/predict`, and safe exception-type-only logging.

See [SECURITY.md](SECURITY.md) and [docs/DEPLOYMENT_CHECKLIST.md](docs/DEPLOYMENT_CHECKLIST.md) for production requirements and limitations.

---

## Testing & Verification

| Check | Command | Latest Result |
| :--- | :--- | :--- |
| **Backend unit, security, isolation & AI context tests** | `.\backend\.venv\Scripts\python.exe -W default -m unittest discover -s tests -v` | **`56 / 56` passed** (`10.575s`) |
| **Frontend production build** | `cd frontend; npm run build` | **Passed** (`2.76s`, code-split) |
| **Headless Chrome E2E verification** | Isolated build + temp SQLite DB across all 12 active routes | **Passed** (`0` console errors, `0` page exceptions, `0` failed requests) |

*(Note: Gemini API calls are mocked in automated unit tests so the suite runs without live API credentials.)*

---

## Limitations and Disclaimer

- **Not Medical Advice or Diagnosis:** PHQ-9 and GAD-7 are screening instruments for self-reflection only. Do not use this application to diagnose, treat, or manage any medical or mental health condition.
- **AI Safety Boundaries:** Pattern-based self-harm detection cannot catch every indirect expression or metaphor. Gemini responses are AI-generated and must never replace qualified human care or emergency services.
- **Historical ML Dataset:** The OSMI 2014 survey reflects mostly English-speaking 2014 technology workers and does not represent the general population or current clinical standards.
- **Local Single-Process Defaults:** `AUTH_REQUIRED` defaults to `false` for convenient local demo use, auth tokens stay in memory (reset on page reload), rate limiting is in-memory per process, and local SQLite files are unencrypted at rest.

---

## Future Improvements

- Persistent secure sessions using `HttpOnly; Secure; SameSite=Lax` cookies.
- Migrating storage to encrypted PostgreSQL or SQLCipher with Redis-backed distributed rate limiting.
- Encrypted export/download of personal wellness reports (PDF/CSV).
- Optional consented multi-turn chat history persistence with automatic retention expiry.
- Expanded automated frontend component tests (Vitest / React Testing Library).

---

## Author & Attribution

- **Project:** Mental Health Care
- **Repository:** [github.com/aryannbhandari29/mental-health-care](https://github.com/aryannbhandari29/mental-health-care)
- **Screening Instruments:** PHQ-9 (Kroenke, Spitzer & Williams, 2001) and GAD-7 (Spitzer, Kroenke, Williams & Löwe, 2006) — public domain.
- **ML Dataset:** OSMI 2014 Mental Health in Tech Survey — Open Sourcing Mental Illness (CC BY 4.0 / CC-BY-SA 4.0).
