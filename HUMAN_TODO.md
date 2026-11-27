# HUMAN_TODO — Optional Deployment & Live LLM Configuration

Everything needed to run and demonstrate SENTINEL locally works out of the box without any external API keys or credentials. Complete the steps below only if you want to enable live Gemini LLM mode or deploy publicly:

1. **Optional Live Gemini `HYBRID` Mode**:
   - Create `.env` from `.env.example` in `./sentinel-antigravity/`.
   - Set `GEMINI_API_KEY=<your-api-key>` (never commit `.env`).
   - Restart `./run.sh`; `/api/health` and the UI mode pill will update from `RULES` to `HYBRID` and record real responses into `backend/app/data/replay_cache.json`.

2. **Public Deployment (Render / Docker)**:
   - Push `./sentinel-antigravity/` to your GitHub repository.
   - On Render, create a **New Blueprint** (or Web Service) pointing to `render.yaml` / `Dockerfile`.
   - Health check path is `/api/health`. Optionally attach a persistent disk mounted at `/app/data` if you want SQLite session snapshots to persist across Render container restarts.
   - Verify live deployment using:
     ```bash
     SENTINEL_URL=https://your-service.onrender.com .venv/bin/python backend/scripts/smoke_test.py
     SENTINEL_URL=https://your-service.onrender.com .venv/bin/python backend/scripts/demo_check.py
     ```
