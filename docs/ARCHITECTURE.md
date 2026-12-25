# Architecture — Mental Health Care

This document explains how the **Mental Health Care** project is structured, what each layer is responsible for, and how the parts communicate.

> **Guiding principle:** Keep each concern clearly separated so the codebase stays easy to understand, test, debug, and extend as the project grows.

---

## 1. Why We Are Using a Monorepo

A **monorepo** places the frontend, backend, machine learning pipeline, documentation, and tests inside a single Git repository.

For this project, a monorepo is the right choice because:

- **Unified version history:** A single commit can update the API contract, ML metadata, frontend form, and docs together.
- **Simpler local workflow:** You only clone, branch, and manage one repository instead of coordinating multiple remotes.
- **Clear boundaries without overhead:** Separate top-level directories (`frontend/`, `backend/`, `ml/`, `docs/`, `tests/`) still keep dependencies and responsibilities cleanly isolated.
- **Easier learning:** You can inspect the entire system end-to-end in one workspace and see how every layer connects.

---

## 2. Frontend Responsibilities (`frontend/`)

**Stack:** React, Vite, JavaScript, CSS

The frontend is responsible for everything the user sees and interacts with in the browser:

- Rendering accessible, responsive pages and reusable UI components.
- Managing local UI state (form inputs, loading indicators, error messages, fetched records).
- Performing initial client-side input validation for fast user feedback.
- Sending HTTP requests and parsing JSON responses through a centralized API service module (keeping backend URLs out of UI components).
- Presenting informational ML results clearly alongside appropriate disclaimers and support resources.

**What the frontend must NOT do:**

- Never access the SQLite database directly.
- Never execute machine learning logic directly.
- Never trust client-side validation alone (the backend always re-validates).
- Never store secrets or server credentials.

---

## 3. Backend Responsibilities (`backend/`)

**Stack:** Python, Flask

The backend acts as the central coordinator and security boundary between the browser, the database, and the trained model:

- Exposing clean, versionable REST API endpoints (e.g., `/api/health`, `/api/assessments`).
- Accepting JSON requests, strictly validating types/ranges/required fields, and returning consistent JSON responses with proper HTTP status codes.
- Managing CORS rules in local development (or working behind Vite's dev proxy).
- Orchestrating application logic in a service layer separate from HTTP route handlers.
- Loading the pre-trained Random Forest artifact once and invoking predictions on validated input.
- Reading and writing structured records through the database layer.
- Handling unexpected errors gracefully without leaking sensitive stack traces to users.

**Planned internal layering (for future milestones):**

- `routes/` — HTTP request/response handling (Flask Blueprints).
- `services/` — Business logic and ML prediction wrapper.
- `database/` — SQLite connection lifecycle, schema initialization, and query functions.
- `utils/` — Validation helpers and standardized error formatting.

---

## 4. ML Training vs. Model Serving

Machine learning is intentionally split into two separate phases:

### A. Offline Training (`ml/`)

**Stack:** Python, Pandas, NumPy, scikit-learn (Random Forest)

- Conducted offline, completely outside the live web server.
- Includes dataset research (to be selected before Milestone 5), exploratory analysis, cleaning, handling missing values, feature encoding, and train/test splitting.
- Trains and evaluates a **Random Forest** model using reproducible scripts.
- Records evaluation metrics (e.g., accuracy, precision, recall, F1-score, confusion matrix) and dataset notes.
- Exports the trained model artifact (e.g., `.joblib`) along with a lightweight **metadata file** documenting the exact feature names, feature order, preprocessing expectations, target labels, and model version.

### B. Online Model Serving (`backend/`)

**Stack:** Python, Flask, scikit-learn (inference only), Pandas/NumPy

- Happens inside the Flask backend when a user submits an assessment.
- Loads the exported model artifact once when the server starts — **never retrains on incoming HTTP requests**.
- Validates and transforms a single incoming request into the exact feature order expected by the model metadata.
- Runs inference (`predict` and probability scores where appropriate) and returns structured, informational results.

**Why separate them?**

- Keeps API responses fast and predictable.
- Prevents raw datasets and experimentation code from polluting the production server.
- Lets you retrain, compare, and version models safely without changing backend route code.

---

## 5. Database Responsibilities

**Stack:** SQLite via Python's built-in `sqlite3` module (initially, no SQLAlchemy)

- Stores persistent application data (such as submitted assessments/check-ins, prediction outputs, model version used, and timestamps) **only after explicit user consent**, in a local file database excluded from Git.
- Assessment answers and predictions are **never persisted automatically** when a prediction is generated.
- Supports user data control: users must eventually have the ability to view and delete their saved records.
- Uses explicit SQL schemas and **parameterized queries** (`?` placeholders) to prevent SQL injection and help learn relational database fundamentals directly.
- Encapsulates all SQL inside a dedicated database module so route handlers and business logic remain clean.
- Keeping database access isolated makes it straightforward to migrate to an ORM or a client-server database (like PostgreSQL) in the future if requirements grow.

---

## 6. How the Components Communicate

```text
+-----------------------------------+
|  Frontend: React + Vite + CSS     |
|  (Browser, e.g. localhost:5173)   |
+-----------------+-----------------+
                  |
                  |  1. POST assessment (HTTP / JSON)
                  |  2. Informational result returned (no DB write)
                  |  3. Separate consent-based save / delete requests
                  v
+-----------------------------------+
|  Backend: Flask REST API          |
|  (Server, e.g. localhost:5000)    |
|  - Validates input                |
|  - Applies business logic         |
+--------+-----------------+--------+
         |                 |
         | In-memory call  | Parameterized SQL
         | (Pandas/NumPy)  | (built-in sqlite3,
         |                 |  ONLY after explicit
         |                 |  user consent or on
         |                 |  user view/delete)
         v                 v
+-----------------+  +-----------------+
| Random Forest   |  | SQLite Database |
| (Saved artifact |  | (Local .db file,|
|  loaded once)   |  |  ignored by Git)|
+-----------------+  +-----------------+
```

### Typical End-to-End Request Flow

1. A user submits a check-in/assessment form in the **React frontend**.
2. The frontend sends an HTTP `POST` request with a JSON payload to a **Flask** prediction endpoint (e.g., `/api/predict`).
3. **Flask** validates the payload against the expected schema and returns `400 Bad Request` if anything is missing or invalid.
4. The backend service formats the validated values into the exact feature order defined by the **ML metadata** (using Pandas/NumPy) and passes them to the loaded **Random Forest** model.
5. The model generates an informational result (predicted category and estimated class probabilities).
6. **Flask returns the result immediately to the frontend — nothing is written to SQLite automatically.**
7. Only if the user **explicitly consents** to saving the record does the frontend send a separate request (e.g., `POST /api/assessments`) to persist the assessment answers, prediction output, model version, and timestamp in **SQLite** using parameterized `sqlite3` queries, responding with `201 Created`.
8. Users can later retrieve their saved records (e.g., `GET /api/assessments`) and will eventually have the ability to delete them (e.g., `DELETE /api/assessments/<id>`).

---

## 7. Cross-Cutting Concerns

- **Tests (`tests/`):** Will hold automated tests verifying validation logic, database queries, API responses, and ML feature formatting as each milestone is built.
- **Configuration & Secrets:** Environment-specific values (ports, debug mode, database paths) will be configured via environment variables (with `.env` ignored by Git and `.env.example` committed as a template later).
- **Privacy & Ethics:** Real user data and sensitive datasets must never be committed to Git. `.gitignore` excludes local SQLite database files, raw/processed datasets, and generated model binaries.
