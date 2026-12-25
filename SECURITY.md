# Security, Privacy & Deployment Guide — Mental Health Care

This document summarizes the security controls verified during **Milestone 10**, concrete vulnerabilities identified and remediated, remaining risks, and requirements before deploying beyond local development.

> **Important:** Passing automated tests does **not** prove an application is fully secure. This project is currently designed as a **single-user local educational application** and is **not** HIPAA-, GDPR-, or clinical-grade compliant without additional infrastructure and legal/security review.

---

## 1. Security Controls Implemented

| Area | Control Implemented |
| :--- | :--- |
| **Input Validation** | Strict server-side schema, type, range, length, and allowed-field validation on every API route (`/api/predict`, `/api/assessments`, `/api/screenings`, `/api/chat`, `/api/moods`, `/api/journal`, `/api/breathing`). Unexpected fields (including PII like `email`/`name` or spoofed scores) are rejected with `400 Bad Request`. |
| **SQL Injection Protection** | 100% parameterized `sqlite3` queries (`?` placeholders) across `assessment_repository.py`, `screening_repository.py`, and `wellness_repository.py`. Automated tests verify SQL-injection payloads are treated as literal text. |
| **Consent Enforcement** | Every data-storage endpoint (`POST /api/assessments`, `POST /api/screenings`, `POST /api/moods`, `POST /api/journal`, `PUT /api/journal/<id>`, `POST /api/breathing`) requires strict boolean `consent: true`. Missing/non-boolean consent returns `400`; `consent: false` returns `403` with zero database writes. |
| **Zero Automatic Persistence** | `POST /api/predict`, `POST /api/screenings/*/score`, and `POST /api/chat` never write to SQLite. |
| **Browser Storage Privacy** | Static scan confirmed **zero** use of `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie` in `frontend/src/`. Session-only results and chat history stay strictly in React memory. |
| **Gemini API Key Protection** | `GEMINI_API_KEY` is read exclusively by the Flask backend via environment variables / `backend/.env` (`python-dotenv` with `override=False`). It is never exposed in API responses, `/api/chat/status`, error payloads, or the React bundle. |
| **AI Data Minimization** | `/api/chat` strictly rejects unexpected fields (`phq9_answers`, `assessment_data`, etc.). Private journal entries, mood logs, and screening answers are never forwarded to Gemini automatically. |
| **Safety Handling** | PHQ-9 question 9 (`> 0`) triggers urgent, compassionate safety guidance independent of total score. The chatbot runs deterministic self-harm/suicide regex detection *before* calling Gemini (works even when `GEMINI_API_KEY` is unset) and never claims to be a therapist, doctor, or emergency service. |
| **CORS Restrictions** | Scoped to `/api/*`, explicit allowed origin list (default `http://localhost:5173`), wildcard `*` rejected at startup, restricted methods (`GET, POST, PUT, DELETE, OPTIONS`), restricted headers (`Content-Type, Accept`), and `supports_credentials=False`. |
| **HTTP Security Headers** | Applied to every response via `@app.after_request`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, plus `Cache-Control: no-store, max-age=0` and `Pragma: no-cache` on `/api/*`. |
| **Rate Limiting & Payload Cap** | Thread-safe sliding-window rate limiter on `POST /api/chat` (default `20/60s` per IP) and `POST /api/predict` (default `30/60s` per IP), returning `429` with `Retry-After` (and crisis helpline pointer on `/api/chat`). Global `MAX_CONTENT_LENGTH` caps request bodies at `1 MB` (`413`). |
| **Error Handling & Logging** | Standardized JSON error handlers avoid leaking stack traces, SQL errors, file paths, or private payloads. Database and unhandled error logs record exception class names only. |
| **Git Secret & Data Hygiene** | Verified `.gitignore` excludes `.env`, `backend/.env`, `frontend/.env`, `backend/instance/*.db`, `backend/ml_models/*.joblib`, and `ml/data/raw/survey.csv`. Static scan confirmed zero hardcoded API keys. |
| **Database Permissions** | POSIX deployments restrict SQLite file permissions to owner-only (`0600`) on connection open. |

---

## 2. Audit Findings Fixed in Milestone 10

1. **`react-router` / `react-router-dom` vulnerabilities (`npm audit`: 1 high, 1 moderate):** Upgraded `react-router-dom` from `6.x` to `7.18.8` to resolve open-redirect, constructor-injection, and ReDoS advisories.
2. **Missing HTTP security headers & API `no-store` caching:** Added `@app.after_request` security headers and `Cache-Control: no-store` on `/api/*` in `backend/app/__init__.py`.
3. **Missing rate limiting on expensive/external endpoints:** Implemented `SlidingWindowRateLimiter` on `POST /api/chat` and `POST /api/predict`.
4. **Overly permissive CORS defaults:** Restricted CORS methods/headers, explicitly disabled credentials, and rejected wildcard `*` origins at app startup.
5. **Raw exception logging in `assessments.py` and `app/__init__.py`:** Replaced `logger.exception("...: %s", exc)` with exception-type-only logging (`type(exc).__name__`).
6. **SQLite file permissions on POSIX:** Added owner-only `0o600` chmod guard in `backend/app/database/connection.py`.

---

## 3. Remaining Risks & Limitations

- **No authentication or multi-user isolation:** Currently any local user or process with access to `http://127.0.0.1:5000` can read or delete all saved records in SQLite. **Do not expose this server publicly without adding strong authentication, session/token security, and per-user row-level authorization.**
- **SQLite is unencrypted at rest:** Local database files store mood notes, journal text, screenings, and survey answers in plaintext. Rely on OS full-disk encryption (BitLocker / FileVault / LUKS) or migrate to an encrypted database (e.g., SQLCipher / managed PostgreSQL with encryption at rest).
- **In-memory rate limiter is single-process only:** Multiple Gunicorn/WSGI workers do not share counters. Use Redis or reverse-proxy rate limiting (Nginx/Cloudflare) in production.
- **No `X-Forwarded-For` proxy trust handling:** Behind a reverse proxy, `request.remote_addr` will reflect the proxy IP unless configured explicitly via trusted proxy middleware (`ProxyFix`).
- **Regex-based self-harm detection has limits:** Pattern matching catches many explicit phrases but cannot understand every metaphor, typo, indirect expression, or non-English phrasing. The app must never be treated as a crisis monitoring or emergency system.
- **Third-party Gemini data handling:** When `GEMINI_API_KEY` is configured and a user sends a chat message, that message and current session chat history are transmitted to Google's Gemini API subject to Google's API terms and privacy policies.
- **Serialized ML artifact (`joblib`):** `joblib.load()` executes Python unpickling. Only load model files generated from your own trusted `ml/train.py` pipeline — never load untrusted `.joblib` files.
- **Python dependency vulnerability scanning:** Verified in Milestone 11 via `pip-audit 2.10.1 -r backend/requirements.txt` — **`No known vulnerabilities found`** (re-run regularly in CI to catch future advisories).
- **Frontend CSP & hosting headers:** The Flask CSP header protects API responses; your static frontend web server/CDN must also configure strict CSP, HSTS, and security headers when serving the built React app.

---

## 4. Production Deployment Checklist

1. Serve both frontend and backend strictly over **HTTPS/TLS** with HSTS enabled.
2. Run Flask behind a production WSGI server (e.g., `gunicorn` or `waitress`) with `FLASK_ENV=production` and `FLASK_DEBUG=false`.
3. Add **authentication and per-user authorization** before allowing remote or multi-user access.
4. Migrate from local SQLite to a managed, encrypted relational database (e.g., PostgreSQL) with automated encrypted backups and retention policies.
5. Move rate limiting to a shared store (Redis) or reverse proxy/WAF.
6. Set exact production `CORS_ORIGINS` (never `*`).
7. Manage `GEMINI_API_KEY` in a dedicated secrets manager and configure API billing/quota alerts.
8. Run `npm audit` and `pip-audit` regularly in CI to patch dependency vulnerabilities.
9. Obtain appropriate legal, privacy (e.g., GDPR/DPDP), and clinical-safety review before releasing to real users.
