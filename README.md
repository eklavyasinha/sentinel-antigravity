# Sentinel — General-Purpose Multi-Agent AI Workspace

> **"One workspace. Specialized intelligence."**  
> **Chosen Problem Statement:** **PS10 — AgentVerse: The Multi-Agent Challenge**

---

## Hackathon Submission Deliverables

| Deliverable | Link / Location |
|---|---|
| **Chosen Problem Statement** | **PS10 — AgentVerse: The Multi-Agent Challenge** |
| **GitHub Repository** | https://github.com/eklavyasinha/sentinel-antigravity |
| **Presentation Deck (`.pptx`)** | [`SENTINEL_HACKATHON_DECK.pptx`](https://github.com/eklavyasinha/sentinel-antigravity/blob/main/SENTINEL_HACKATHON_DECK.pptx) |
| **Live Prototype (Render)** | `https://sentinel-workspace.onrender.com` *(configured via [`render.yaml`](./render.yaml); see Deployment section below)* |

---

## Problem & Solution

### The Problem
Most AI assistants rely on a single monolithic prompt to handle research, coding, data analysis, planning, writing, and review. That approach suffers from:
- **No genuine delegation or specialization** across distinct domains.
- **Opaque execution** where users cannot inspect which tools ran, what context was retrieved, or how conclusions were reached.
- **No composability** to create custom agents with scoped system instructions and tool permissions.

### The Solution: Sentinel
**Sentinel** is a general-purpose **Multi-Agent AI Workspace** where users can chat directly with individual specialist agents, create custom agents in an interactive **Agent Builder**, or delegate complex requests to a central **`WorkspaceOrchestrator`** that classifies intent, runs parallel and sequential specialist stages, passes structured handoff context, executes real permissioned tools, grounds responses with **BM25 RAG**, and streams results via **SSE**.

---

## Multi-Agent Architecture

```mermaid
flowchart TD
    U["User Request (Chat / File / Model Choice)"] --> ORCH["WorkspaceOrchestrator"]
    ORCH -->|"Simple query"| GEN["General Assistant"]
    ORCH -->|"Single specialist"| SPEC["Selected Specialist / Custom Agent"]
    ORCH -->|"Multi-domain goal"| S1["Stage 1 (Parallel ThreadPoolExecutor): Researcher / Knowledge Base / Analyst"]
    S1 -->|"Structured Handoffs + Shared Context"| S2["Stage 2: Writer / Planner / Coder"]
    S2 -->|"Critique & Quality Check"| REV["Stage 3: Reviewer Agent"]
    S1 & S2 & REV <-->|"BM25 Retrieval + Permissioned Execution"| TOOLS["9 Tools & BM25 RAG Retriever"]
    ORCH <-->|"Session-Isolated Persistence"| DB[("SQLite / Memory StateStore")]
    ORCH -->|"Real-Time Events"| SSE["SSE Stream (/api/chat/stream) -> React UI"]
```

### 10 Built-in Specialist Agents (+ Unlimited Custom Agents)
1. **General Assistant (`general`)** — Fast triage and everyday requests.
2. **Researcher (`research`)** — Synthesis, structured findings, and knowledge retrieval.
3. **Code Assistant (`coding`)** — Code generation, debugging, and opt-in Python sandbox execution.
4. **Writer (`writing`)** — Long-form drafting, editing, and structured documentation.
5. **Data Analyst (`analysis`)** — Quantitative reasoning, CSV analysis, and statistical summaries.
6. **Planner (`planning`)** — Multi-step execution plans, roadmaps, and task decomposition.
7. **Reviewer (`reviewer`)** — Quality critique, gap detection, and revision guidance.
8. **Creative Director (`creative`)** — Branding, ideation, and narrative concepts.
9. **Customer Success (`support`)** — Clear user-facing communication and troubleshooting.
10. **Knowledge Base (`knowledge`)** — BM25 document Q&A over workspace guides and uploaded files.

### 9 Permissioned Tools
- `calculator` — Safe AST mathematical expression evaluator
- `text_stats` — Word count, readability, reading time, top terms
- `json_formatter` — JSON validation and schema inspection
- `csv_analyzer` — Row/column parsing and numeric summary statistics
- `knowledge_search` — BM25 lexical retrieval across 6 workspace guides + uploaded files
- `read_attached_file` — Extracted content reader for uploaded files
- `create_artifact` — Persistent structured deliverables (reports, plans, code, markdown, JSON)
- `python_sandbox` — Opt-in isolated subprocess execution (requires explicit approval/setting)
- `web_search` — External web search (honestly marked unavailable unless `TAVILY_API_KEY` or `SERPER_API_KEY` is configured)

### Honest Execution Modes
- **`HYBRID`**: Live Gemini API (`google-genai` SDK, 8 supported models including `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.5-pro`) combined with deterministic tools and BM25 RAG.
- **`RULES`**: Zero-API-key deterministic multi-agent fallback — works out of the box without faking LLM calls.
- **`REPLAY`**: Genuine recorded LLM fixtures when present.

---

## Tech Stack

- **Backend**: Python 3.12, FastAPI, Pydantic v2, Uvicorn, `google-genai`, SQLite (`SQLiteStateStore` + `MemoryStateStore`), `ThreadPoolExecutor`, SSE streaming.
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons.
- **Deployment**: Multi-stage `Dockerfile` + `render.yaml`.

---

## Quick Start (Local)

### One-Command Start
```bash
git clone https://github.com/eklavyasinha/sentinel-antigravity.git
cd sentinel-antigravity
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

# 2. Frontend
npm --prefix frontend install
npm --prefix frontend run build
# or for dev HMR:
npm --prefix frontend run dev
```

### Environment Variables
Copy `.env.example` to `.env` if enabling live Gemini `HYBRID` mode:
```env
GEMINI_API_KEY=
SENTINEL_LLM_MODEL=gemini-4-hydrogen
SENTINEL_STORAGE_BACKEND=sqlite
SENTINEL_SQLITE_PATH=./data/sentinel.db
```

---

## Demo Prompts to Try
1. **Multi-Agent Pipeline**: *"Research the latest advances in multi-agent orchestration, analyze key trade-offs, and write a structured executive report."*
2. **Data Analysis**: Upload a `.csv` file and ask *"Analyze this CSV and summarize key statistics."*
3. **Individual Specialist**: Open **Code Assistant** and ask *"Write a Python binary search tree with unit tests."*
4. **Custom Agent Builder**: Create a custom agent with selected tools and test it directly or in Multi-Agent mode.

---

## Deployment on Render

This repository includes a production-ready [`Dockerfile`](./Dockerfile) and [`render.yaml`](./render.yaml):
1. Go to [render.com/new](https://render.com/new) -> **New Blueprint / Web Service**.
2. Connect GitHub repository **`eklavyasinha/sentinel-antigravity`** (Render auto-detects `render.yaml` -> service `sentinel-workspace`).
3. Set `GEMINI_API_KEY` (optional; runs in `RULES` mode without it) and deploy.
4. Verify `/api/health` returns `{"status":"ok","service":"sentinel-workspace"}`.
