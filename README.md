# SENTINEL

> **"When crisis strikes, intelligence must act."**  
> **Autonomous Multi-Agent Crisis Intelligence & Response Coordination System** *(PS10 — AgentVerse Prototype)*

---

## Problem & Solution

Complex urban flood emergencies produce fragmented, rapidly shifting constraints across infrastructure, shelters, medical triage, and specialized rescue assets. A monolithic single-turn LLM prompt struggles to simultaneously maintain graph-accurate shortest paths, prevent unit double-booking, track cumulative shelter capacity, audit its own mistakes, and adapt mid-crisis.

**Sentinel** is an interactive conversational multi-agent system grounded inside a fictional **Nova City** flood simulation. It pairs a **100% deterministic graph, allocation, and 100-point rubric evaluation core** with **six specialized collaborating agents**, plan-driven `OrchestratorPlanDecision` stage delegation, structured `AgentMessage` communication, 19 validated tools, grounded **BM25 RAG** retrieval, session-scoped conversational memory, and a **mandatory human-in-the-loop approval gate**.

> [!IMPORTANT]
> **Simulation Disclosure:** Sentinel is an experimental multi-agent simulation prototype operating on fictional Nova City, simulated incidents, simulated units, simulated routes, and synthetic operational reference notes (`SIMULATED_REFERENCE_NOTE`). It never contacts real emergency services, sends real public alerts, or executes real-world dispatches.

---

## Key Features

- **25-Node / 45-Edge Nova City Graph**: 3 districts (`Highland Ridge D3`, `Midtown Core D2`, `Harbor Ward D1`), 2 river bridges (`B1`, `B3`), boat-only floodway (`E-SF1`), 3 flood zones, 2 hospitals, 3 depots, 4 shelters, 9 initial incidents, and 13 simulated units.
- **Genuine Baseline Failure & Critique Loop**:
  - Plan `v1` (`baseline_greedy`) runs FIFO nearest-capable-unit assignment and produces real measurable flaws (`INC-07` critical deep-water incident uncovered, `SH-RIVERSIDE` 90-bed capacity exceeded, `U-AMB-1` misassigned to low-acuity screening).
  - The Evaluator detects these deterministically and issues `NEEDS_REVISION`, triggering constraint-aware replanning into Plan `v2` (`100/100 APPROVED_PROPOSAL`).
- **Active-Plan Partial Invalidation & Adaptive Replan**:
  - Injecting **"Bridge B3 is blocked and Riverside Shelter has reached capacity"** invalidates ONLY impacted `ACTIVE` assignments, preserves unaffected `ACTIVE` assignments, recalculates detours over North Bridge `B1`, reallocates Harbor View evacuation from `U-EVAC-1` to Harbor-side `U-EVAC-3`, diverts evacuees away from full `SH-RIVERSIDE`, and creates Plan `v3` (`PROPOSED`).
- **Mandatory Human Approval Gate**: Simulated execution is strictly blocked (`403 HUMAN_APPROVAL_REQUIRED`) until an operator explicitly approves the latest `PROPOSED` plan version.
- **Honest Execution Modes**: Displays `RULES` (default zero-API-key deterministic workflow), `HYBRID` (live Gemini API structured reasoning + deterministic tools when `GEMINI_API_KEY` is configured), `REPLAY` (only if genuine recorded LLM fixtures exist), or `LLM`.
- **Conversational Multi-Agent Workspace (`POST /api/chat`)**: Ask natural-language questions, inject crises conversationally, request plan comparisons, inspect causal unit rationale, draft SOP briefings, and ask follow-up questions with preserved session memory.
- **One-Click Guided Demo & Quick Disruptions**: Built-in 8-step interactive Guided Demo alongside visual Nova City map and Human Approval Gate controls.

---

## Multi-Agent Architecture

```mermaid
flowchart TD
    OP["Human Operator / Crisis Injector"] -->|"Start Crisis / NL Event"| ORCH["1. Command Orchestrator"]
    ORCH -->|"Parallel Task Assignment"| TRI["2. Incident Triage Agent"]
    ORCH -->|"Parallel Task Assignment"| KNOW["5. Knowledge & Comms Agent"]
    KNOW <-->|"BM25 Query & Ranked Chunks"| RAG["BM25 Retriever (10 Simulated Notes)"]
    ORCH -->|"Delegate Allocation"| ALLOC["3. Resource Allocator"]
    ORCH -->|"Delegate Dijkstra Routing"| ROUTE["4. Route & Logistics Agent"]
    ALLOC <-->|"Shortest Paths & Constraints"| TOOLS["Validated Deterministic Tool Layer (19 Tools)"]
    ROUTE <--> TOOLS
    ORCH -->|"Submit Draft/Revised Plan"| EVAL["6. Evaluator / Critic Agent"]
    EVAL -->|"NEEDS_REVISION Critique"| ORCH
    EVAL -->|"APPROVED_PROPOSAL (100-pt Rubric)"| GATE{"Human Approval Gate"}
    GATE -->|"Approve Simulated Dispatch"| SIM["Simulated Execution Engine"]
    ORCH <-->|"Controlled Reads/Writes"| BB[("Session-Isolated Blackboard State (SQLite / Memory)")]
```

### Six Specialized Agents

1. **Command Orchestrator (`orchestrator`)**: Forms dynamic task DAGs, selects relevant agents per workflow, executes parallel stages (`Triage` + `Knowledge` or `Routing` + `Knowledge`), handles critique loops, and proposes plans.
2. **Incident Triage (`triage`)**: Ranks severity, urgency, and population vulnerability (`St. Jude Senior Care`, submerged `South Quay Marsh`), citing retrieved SOPs.
3. **Resource Allocator (`allocator`)**: Runs baseline greedy (`v1`) and constraint-aware (`v2`/`v3`) allocation with specialty scarcity reservation, zero double-booking, and cumulative shelter accounting.
4. **Route & Logistics (`routing`)**: Executes Dijkstra shortest paths over live Nova City edges (`road` vs `boat`), computes alternative detours when bridges block, and detects unreachable destinations.
5. **Knowledge & Communication (`knowledge`)**: Runs BM25 lexical retrieval over 10 `SIMULATED_REFERENCE_NOTE` documents, attributes chunk IDs/scores, and produces clearly marked simulated briefings and public advisory drafts.
6. **Evaluator / Critic (`evaluator`)**: Audits plans across a deterministic 100-point rubric (`Incident Coverage 30`, `Route Feasibility 20`, `Resource Feasibility 15`, `Priority Alignment 15`, `Shelter Feasibility 10`, `Conflict Prevention 10`).

---

## RAG Pipeline & Knowledge Sources

- **Corpus**: 10 curated synthetic documents (`DOC-01`..`DOC-10`) in `backend/app/rag/corpus.py`, explicitly marked `SIMULATED_REFERENCE_NOTE`. No real-world agencies (such as FEMA) are claimed as sources.
- **Pipeline**: Sentence-window chunking -> Tokenization & stopword filtering -> Inverted index + IDF computation -> BM25 (`k1=1.5, b=0.75`) scoring -> Matched-term tracking -> Context assembly & agent attribution.
- **Default Retrieval Mode**: `bm25` (zero external embedding key required).

---

## LLM Integration, Fallback & Execution Modes

- **Provider**: Modular `LLMProvider` (`backend/app/llm/provider.py`) supporting the official `google-genai` SDK (`>= 3.5.0`, default model `gemini-4-hydrogen`) with Pydantic JSON schema `response_format`, 15s (`15000` ms `HttpOptions`) timeout, max 1 retry, thread-safe call budget caps (`<= 8` initial / `<= 6` replan), and SHA-256 request caching. `.env` is loaded prior to provider/storage initialization without overriding existing shell variables.
- **Fallback & Replay**: Missing `GEMINI_API_KEY`, network failure, or quota errors automatically fall back to deterministic `RULES` mode without crashing or losing state; genuine recorded live calls attach `ReplayMetadata` when replayed offline.
- **Mode Labels**: `HYBRID` (live LLM reasoning + deterministic validators), `RULES` (deterministic fallback), `REPLAY` (verified recorded live LLM outputs only — never fabricated).

---

## Tech Stack & PS10 Mapping

- **Backend**: Python 3.12, FastAPI, Pydantic v2, Uvicorn, SQLite (`SQLiteStateStore` + `MemoryStateStore`).
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons, custom SVG City Map & Agent Topology Graph.
- **AI Tooling Used During Build**: Antigravity IDE agentic engineering environment (Gemini 4 Hydrogen).
- **PS10 Mapping**: Multi-agent specialization (6 agents), structured `AgentMessage` bus, central orchestration & delegation, session-isolated shared blackboard, 19 deterministic tools, autonomous critique -> replan loop, human-in-the-loop oversight.

---

## Quick Start (Local)

### One-Command Start
```bash
chmod +x run.sh
./run.sh
```
Open **http://127.0.0.1:8000** in your browser.

### Manual Backend + Frontend Development
```bash
# 1. Backend
python3.12 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload --port 8000

# 2. Frontend (separate terminal for Vite HMR)
npm --prefix frontend install
npm --prefix frontend run dev
```

### Environment Variables
Copy `.env.example` to `.env` if enabling optional Gemini `HYBRID` mode:
```env
GEMINI_API_KEY=
SENTINEL_LLM_MODEL=gemini-4-hydrogen
SENTINEL_STORAGE_BACKEND=sqlite
SENTINEL_SQLITE_PATH=./data/sentinel.db
```

---

## Verification & Tests

```bash
# Unit & API test suite
PYTHONPATH=backend .venv/bin/pytest -v backend/tests

# Backend & SPA smoke check
PYTHONPATH=backend .venv/bin/python backend/scripts/smoke_test.py

# End-to-end demo trajectory check
PYTHONPATH=backend .venv/bin/python backend/scripts/demo_check.py

# Frontend TypeScript check & production build
npm --prefix frontend run build
```

---

## Deployment

Sentinel packages as a **single-service container** where FastAPI serves both `/api/*` and the compiled React `frontend/dist` bundle:
- `Dockerfile`: Multi-stage Node 22 + Python 3.12 build.
- `render.yaml`: Ready for Render Web Service deployment (`healthCheckPath: /api/health`).
- See [HUMAN_TODO.md](./HUMAN_TODO.md) for optional cloud deployment / API key steps, and [KNOWN_ISSUES.md](./KNOWN_ISSUES.md) for documented constraints.
