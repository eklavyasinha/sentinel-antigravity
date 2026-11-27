# Sentinel — Assumptions & Architectural Decisions

1. **Fictional Simulation Boundary**:
   - Nova City, its 25-node topology, 45 edges, 9–10 incidents, 13 response units, 4 shelters, and 10 reference notes are entirely fictional and designed for emergency coordination simulation.
   - No real emergency services, dispatch feeds, routing APIs, or live traffic data are contacted. Graph edge weights represent abstract response cost units, not real-world driving minutes.

2. **Persistence & Deployment Environment**:
   - Session state defaults to SQLite (`./data/sentinel.db`) behind a modular `StateStore` interface with thread-safe per-session locks and in-memory fallback.
   - On ephemeral container platforms (e.g., Render free tier), local SQLite files do not survive container restarts/redeploys unless backed by a persistent disk or external database. This limitation is documented in `KNOWN_ISSUES.md` and `README.md`.

3. **LLM & Execution Mode Honesty**:
   - The system defaults to `RULES` mode when no `GEMINI_API_KEY` (or optional OpenAI-compatible key) is configured in environment variables.
   - When an API key is configured, Sentinel runs in `HYBRID` mode (live LLM structured reasoning for orchestration/triage/critique/NL event parsing paired with deterministic Dijkstra routing, tool execution, and rubric validators), bounded by a call budget (<= 8 calls/initial workflow, <= 6/replan, 15s timeout, max 1 retry).
   - `REPLAY` mode is only activated if actual recorded real LLM fixtures exist in `backend/app/data/replay_cache.json` with verified model and timestamp metadata; no synthetic replay fixtures are fabricated.

4. **Knowledge Corpus (RAG)**:
   - All 10 operational documents are synthetic `SIMULATED_REFERENCE_NOTE` records authored specifically for Nova City flood coordination—never falsely attributed to FEMA or real agencies.
   - Retrieval uses deterministic BM25 lexical scoring by default (`retrieval_mode: "bm25"`), ensuring transparent relevance scores and zero dependency on external embedding APIs.

5. **Single-Service Architecture**:
   - FastAPI serves both `/api/*` endpoints and the compiled Vite React bundle (`frontend/dist`) so local startup (`./run.sh`) and cloud deployment (Dockerfile / `render.yaml`) operate on a single origin with minimal CORS complexity.
