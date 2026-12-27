# PAANIPULSE Water Intelligence Engine — Pilot Deployment Guide

## Architecture
- **Frontend**: React 19 + Vite 8 + Tailwind CSS v4 (lazy-loaded route chunks).
- **Backend API**: Express (`server.ts`) with security headers, sliding-window rate limiting, concurrency cap (`MAX_CONCURRENT_WORKERS = 4`), payload/ID validation, and safe `spawn` invocation (`shell: false`).
- **ML Engine**: `ml/water_intelligence_engine.py`
  - Uses **Scikit-learn** (`DBSCAN`, `StandardScaler`, `IsolationForest`) + **NumPy** automatically when installed.
  - Falls back deterministically to pure-Python mathematical equivalents if third-party packages are unavailable, and reports the active runtime explicitly via `engineMode`.

## Enabling Full Scikit-learn Inference
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt
```

Verify engine health after boot:
```bash
curl -s http://localhost:3000/api/intelligence/health
```
Expected response when Scikit-learn is active:
```json
{
  "pythonAvailable": true,
  "sklearnAvailable": true,
  "engineMode": "python-sklearn",
  "safetyInvariant": "unverified_never_confirmed_leak"
}
```

## Non-Negotiable Safety Invariant
No unverified resident report (`fieldVerified !== true`) is ever classified as a confirmed water leakage. Reports mentioning leaks are strictly held as `Unverified Leak Claim` or `Corroborated Signal · Pending Field Check` until a field inspection is explicitly logged.

## Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```
