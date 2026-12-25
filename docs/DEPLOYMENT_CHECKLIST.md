# Deployment Checklist — Mental Health Care

Use this checklist before deploying **Mental Health Care** beyond local development.

> **Important:** Do **not** expose the current single-user local application publicly on the internet without completing the mandatory security items below (especially authentication, TLS, encrypted storage, and shared rate limiting).

---

## A. Pre-Deployment Code & Dependency Checks

- [ ] Run backend test suite: `.\backend\.venv\Scripts\python.exe -m unittest discover -s tests -v` (50/50 passing)
- [ ] Run Python vulnerability audit: `.\backend\.venv\Scripts\python.exe -m pip_audit -r backend\requirements.txt`
- [ ] Run frontend dependency audit: `cd frontend && npm audit` (`0` known vulnerabilities)
- [ ] Run frontend production build: `cd frontend && npm run build`
- [ ] Confirm `git status` contains no `.env`, `*.db`, `*.joblib`, or raw dataset files
- [ ] Verify `backend/ml_models/mental_health_rf.joblib` and `model_metadata.json` were generated from trusted `ml/train.py`

## B. Backend Configuration & Environment

- [ ] Set `FLASK_ENV=production`
- [ ] Set `FLASK_DEBUG=false`
- [ ] Set exact `CORS_ORIGINS=https://your-frontend-domain.example` (never `*`)
- [ ] Set `DATABASE_PATH` to a persistent, backed-up volume outside ephemeral container disks
- [ ] Set `GEMINI_API_KEY` via a secrets manager or platform environment variables (never commit to Git or place in `frontend/`)
- [ ] Set `GEMINI_MODEL` (default: `gemini-3.5-flash-lite`) and `GEMINI_TIMEOUT_SECONDS` (default: `25`)
- [ ] Set `RATE_LIMIT_ENABLED=true` and tune `CHAT_RATE_LIMIT_*` / `PREDICT_RATE_LIMIT_*`
- [ ] Run Flask behind a production WSGI server (e.g., `gunicorn` on Linux or `waitress` on Windows) — never Flask's dev server (`run.py`)
- [ ] Configure `ProxyFix` if running behind a reverse proxy so rate limiting sees real client IPs

## C. Frontend Hosting Configuration

- [ ] Set `VITE_API_BASE_URL=https://your-api-domain.example` at **build time** (no secrets in `VITE_*` variables!)
- [ ] Configure SPA fallback routing (`/*` → `/index.html`) so direct navigation to `/phq-9`, `/gad-7`, `/mood`, `/journal`, `/breathing`, `/chat`, `/history`, and `/about` works
- [ ] Serve `frontend/dist/` over HTTPS with HSTS and strict HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP)

## D. Security, Privacy & Data Storage

- [ ] Add **authentication and per-user row-level authorization** before enabling multi-user or remote access
- [ ] Migrate from local SQLite to a managed, encrypted relational database (e.g., PostgreSQL) for multi-worker reliability, backups, and encryption at rest (or enable full-disk encryption / SQLCipher for single-node setups)
- [ ] Move rate limiting to a shared store (Redis) or reverse-proxy/WAF layer for multi-worker deployments
- [ ] Confirm TLS/HTTPS is enforced end-to-end (frontend ↔ API ↔ database)
- [ ] Set up automated encrypted backups, retention policies, and account/record deletion workflows
- [ ] Configure Gemini API quota/billing alerts and review Google API data handling terms

## E. Post-Deployment Verification (With Test Account / Synthetic Data Only)

- [ ] Verify `GET /api/health` returns `200 OK` with `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`, and `Cache-Control: no-store`
- [ ] Verify `GET /api/chat/status` returns `configured: true` without exposing `GEMINI_API_KEY`
- [ ] Verify live `POST /api/chat` with a harmless test prompt and confirm safety guard intercepts crisis phrasing
- [ ] Verify `POST /api/predict` returns category, probabilities, model version, and `persisted: false`
- [ ] Verify PHQ-9 (including Q9 safety card) and GAD-7 score accurately and refuse saving when `consent: false`
- [ ] Verify Mood Tracker, Private Journal (create/edit/search/filter/delete), and Breathing Exercises work end-to-end
- [ ] Complete legal/privacy review (e.g., DPDP/GDPR) and clinical-safety disclaimer review before releasing to real users
