# SENTINEL — Known Issues & Limitations

1. **Simulated Data & Routing Only**:
   - Nova City (`25` nodes, `45` edges, `9` initial incidents, `13` units, `4` shelters) is a fictional flood simulation. Graph costs do not model real-world traffic, vehicle speed, or physical hydrography.
   - Sentinel must never be used for real emergency dispatch, public alerts, or operational triage.

2. **Persistence on Ephemeral Container Hosts**:
   - Local and containerized runs persist session snapshots to SQLite (`SENTINEL_SQLITE_PATH=./data/sentinel.db`).
   - On Render free tier or similar ephemeral container platforms without an attached persistent disk, SQLite state is reset whenever the service restarts or spins down.

3. **Execution Modes & API Keys**:
   - Out-of-the-box without `GEMINI_API_KEY`, Sentinel runs strictly in deterministic `RULES` mode so judges can run the full workflow and Guided Demo reliably with zero configuration.
   - No synthetic `REPLAY` fixtures are pre-shipped because non-fabricated replay fixtures can only be generated from an actual live Gemini API run.

4. **LLM Latency & Budget Caps**:
   - When `GEMINI_API_KEY` is configured (`HYBRID` mode), Sentinel caps LLM reasoning calls at 8 per initial workflow and 6 per replan (15s timeout, max 1 retry), falling back cleanly to `RULES` mode if quotas or timeouts occur.

5. **Natural-Language Event Scope**:
   - In offline `RULES` mode, natural-language event parsing maps text via deterministic entity/keyword matching to supported crisis primitives (`bridge_blocked`, `shelter_full`, `shelter_unavailable`, `unit_unavailable`, `flood_level_increased`, `additional_incident`, `road_blocked`). Unrecognized freeform sentences return a structured `400` guidance error rather than silently mutating state.
