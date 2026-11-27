# SENTINEL — Technical Specification (`SPEC.md`)

> **Autonomous Multi-Agent Crisis Intelligence & Response Coordination System**
> **Disclaimer:** Sentinel operates exclusively on a fictional city (Nova City) with simulated incidents, units, shelters, routes, and execution. It is a multi-agent simulation prototype, not an operational emergency dispatch tool.

---

## 1. Requirements & Non-Negotiables

1. **Deterministic Core First**: Graph routing, resource allocation, constraint checking, plan evaluation, event application, and session state are 100% deterministic and runnable/testable independent of UI or LLM.
2. **Real Structured Agent Architecture**: 6 distinct agents communicate via structured `AgentMessage` records on a shared blackboard state and invoke validated deterministic tools.
3. **Genuine Demo Trajectory**:
   - Baseline greedy FIFO allocator produces a real, measurable failure on the default Nova City flood scenario (uncovered critical incident `INC-07`, `SH-RIVERSIDE` shelter overflow, and priority mismatch on `INC-05`/`INC-08`).
   - Deterministic Evaluator detects these flaws and rejects Plan `v1` (`NEEDS_REVISION`).
   - Orchestrator triggers constraint-aware replanning to produce Plan `v2` (`PROPOSED`), using **Bridge B3** for multiple critical/high Harbor Ward assignments.
   - Human approves Plan `v2` (`ACTIVE`).
   - Escalation events (**Bridge B3 blocked**, **Riverside Shelter capacity reached**, plus optional **unit unavailable** / **new incident**) invalidate only affected `ACTIVE` assignments, preserve unaffected `ACTIVE` assignments, recalculate detours via **Bridge B1**, reallocate units (`U-EVAC-1` -> `U-EVAC-3` on Harbor side), divert shelters to `SH-DOCKLANDS`/`SH-METRO`, and produce Plan `v3` (`PROPOSED`).
   - Human inspects Plan Diff (`v2` vs `v3`) and clicks **Approve Simulated Dispatch** before simulated execution runs.
4. **Honest Execution Modes**:
   - `LLM`: Live configured model response generated dynamically.
   - `HYBRID`: Live model reasoning combined with deterministic tools/validators.
   - `RULES`: Deterministic fallback rules without live model calls.
   - `REPLAY`: Previously recorded real LLM responses replayed from response cache (only served if real recorded fixtures exist; never fabricated).
5. **Real RAG Pipeline**:
   - 10 curated operational reference documents explicitly labeled `SIMULATED_REFERENCE_NOTE`.
   - Chunking with metadata (`document_id`, `title`, `source`, `category`, `source_type`, `chunk_id`, `text`), BM25 lexical indexing and scoring, query formulation, ranked retrieval, context assembly, and explicit source attribution.
6. **Human Approval Gate**:
   - Consequential dispatch actions only execute in simulation after explicit human approval of the latest `PROPOSED` plan version.
7. **Single-Service Deployment**:
   - FastAPI backend serves REST endpoints under `/api/*` and the built React (`frontend/dist`) bundle at `/`.

---

## 2. Nova City Simulation Model

- **Coordinate Space**: `1000 x 620` SVG map space.
- **Districts (3)**:
  - `D3` Highland Ridge (West, elevated, nodes `N01`–`N06`)
  - `D2` Midtown Core (Central basin, nodes `N07`–`N15`)
  - `D1` Harbor Ward (East across Nova River, flood-prone, nodes `N16`–`N25`)
- **Nodes (25)**: `N01`..`N25`, covering junctions, 3 depots (`N03`, `N11`, `N21`), 2 hospitals (`N04`, `N10`), 4 shelters (`N02`, `N12`, `N19`, `N24`), critical infrastructure (`N06`, `N08`, `N20`, `N23`), and flood zones (`N15`, `N22`, `N25`).
- **Edges (45)**: Undirected weighted road/bridge/floodway segments, including:
  - `E-B3` (`N14` <-> `N18`): **Central River Bridge B3** (`cost: 3`, `is_bridge: true`, `bridge_id: "B3"`).
  - `E-B1` (`N09` <-> `N17`): **North Causeway Bridge B1** (`cost: 6`, `is_bridge: true`, `bridge_id: "B1"`).
  - `E-SF1` (`N15` <-> `N25`): **South Floodway** (`cost: 5`, `status: "flooded_boat_only"`, `allowed_modes: ["boat"]`).
- **Shelters (4)**:
  - `SH-RIVERSIDE` (`N19`): capacity `90`, occupied `75` (remaining `15`).
  - `SH-DOCKLANDS` (`N24`): capacity `140`, occupied `40` (remaining `100`).
  - `SH-METRO` (`N12`): capacity `120`, occupied `45` (remaining `75`).
  - `SH-SUMMIT` (`N02`): capacity `180`, occupied `60` (remaining `120`).
- **Incidents (9 initial)** & **Units (13 simulated)**.

---

## 3. Six Specialized Agents

1. **Command Orchestrator (`orchestrator`)**:
   - Inspects simulation state, selects relevant agents dynamically based on the request (initial crisis, escalation event, knowledge query, etc.), determines task DAG/dependencies, executes independent stages concurrently where safe, consolidates outputs, invokes Evaluator, triggers replanning when rejected, and produces `PROPOSED` plan.
2. **Incident Triage (`triage`)**:
   - Analyzes active incidents, ranks severity/urgency/vulnerability (e.g., senior care, submerged wards, hazmat proximity), retrieves triage reference notes via RAG, and outputs structured priority ordering.
3. **Resource Allocator (`allocator`)**:
   - Runs either `baseline_greedy` (FIFO nearest-capable-unit without scarcity reservation or cumulative shelter accounting) or `constraint_aware` (priority-ordered, scarcity-preserving, shelter-capacity-enforcing, non-double-booking assignment).
4. **Route & Logistics (`routing`)**:
   - Runs Dijkstra shortest-path over the live Nova City graph respecting edge status (`open`, `blocked`, `flooded_boat_only`) and unit transport mode (`road` vs `boat`), calculates alternative detours, flags unreachable destinations, and quantifies route delta.
5. **Knowledge & Communication (`knowledge`)**:
   - Formulates RAG queries, executes BM25 retrieval over the simulated reference corpus, ranks chunks, cites document/chunk IDs, separates retrieved evidence from inference, and drafts **simulated** internal briefings and public announcements.
6. **Evaluator / Critic (`evaluator`)**:
   - Runs deterministic validators across 6 rubric dimensions (total 100 pts):
     - Incident Coverage (`30`)
     - Route Feasibility (`20`)
     - Resource Feasibility (`15`)
     - Priority Alignment (`15`)
     - Shelter Feasibility (`10`)
     - Conflict Prevention (`10`)
   - Outputs structured `critique_items`, `warnings`, score breakdown, and verdict (`APPROVED_PROPOSAL` vs `NEEDS_REVISION`).

---

## 4. Shared Blackboard State & Persistence

Each `session_id` has isolated `SimulationState`:
- `session_id`, `scenario_id`, `execution_mode`, `retrieval_mode`
- `city_graph` (nodes, edges, flood_zones, districts)
- `incidents`, `resources`, `shelters`
- `plan_versions` (ordered list of `PlanVersion`: `v1`, `v2`, `v3`...) and `active_plan_id`
- `evaluations`, `messages` (`AgentMessage[]`), `tool_calls` (`ToolCallRecord[]`), `retrieved_chunks` (`RetrievedEvidence[]`), `events` (`EventLogEntry[]`)
- `approval_records`, `execution_ticks`
- Storage abstraction: `StateStore` interface with `SQLiteStateStore` (default, persisted to `./data/sentinel.db`) and `MemoryStateStore` (for isolated tests or ephemeral fallback).

---

## 5. Deterministic Tool Layer

All state reads/mutations go through validated tool handlers that emit `ToolCallRecord` trace entries:
- `get_simulation_state`, `get_incidents`, `get_resources`, `get_shelters`, `get_city_graph`, `get_road_status`
- `calculate_route`, `calculate_alternative_route`
- `allocate_resources`, `validate_assignments`, `check_shelter_capacity`
- `update_simulation_state`, `inject_crisis_event`, `evaluate_plan`
- `retrieve_knowledge`, `create_plan_version`, `compare_plan_versions`
- `simulate_approved_execution`, `reset_simulation`

---

## 6. REST API Endpoints

All endpoints accept `session_id` (query/header/body, defaulting to `"default"`):
- `GET /api/health`
- `POST /api/scenario/init`
- `GET /api/scenario/state`
- `POST /api/workflow/run`
- `POST /api/events/inject`
- `GET /api/events`
- `GET /api/agents`
- `GET /api/agent-messages`
- `GET /api/plan`
- `GET /api/plan/history`
- `GET /api/plan/diff`
- `POST /api/plan/approve`
- `POST /api/simulation/execute`
- `POST /api/simulation/reset`
- `POST /api/knowledge/query`
- `GET /api/knowledge/documents`
- `POST /api/demo/step` (optional helper or UI drives sequence cleanly through real endpoints!)

---

## 7. Acceptance Criteria

- [ ] `pytest` suite verifies routing, blocked bridges, boat-only floodways, allocation baseline failure vs constraint-aware fix, double-booking prevention, shelter capacity enforcement, evaluator rubric accuracy, `ACTIVE` plan partial invalidation, human approval gate, simulated execution, reset, and session isolation.
- [ ] Guided demo completes end-to-end with zero external API keys in `RULES` mode (or `REPLAY`/`HYBRID`/`LLM` when configured).
- [ ] Frontend builds cleanly with `tsc --noEmit` and `vite build`, connects to live backend API, renders interactive SVG Nova City map, agent topology graph, RAG evidence panel, plan diff comparison, approval gate, and event-driven animations.
