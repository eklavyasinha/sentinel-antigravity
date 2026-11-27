# SENTINEL — 2.5-Minute Live Demo Script

**Target Duration:** ~2 minutes 30 seconds  
**Default Mode:** Works completely without an external API key (`RULES` mode + `BM25` RAG).

---

### 0:00 – 0:20 | Landing Page & Problem Framing
1. Open Sentinel at `http://127.0.0.1:8000`.
2. Point out the explicit **FICTIONAL SIMULATION • NOVA CITY** badge, active **MODE** indicator, and animated Nova City flood preview map.
3. Click **Launch One-Click Guided Demo** (or click **Enter Command Center** and use the **Guided Demo** bar step-by-step for live narration).

### 0:20 – 0:55 | Nova City Setup, Orchestration & Baseline Critique (Plan v1 vs v2)
4. Show **Nova City** in the central map: 25 nodes, 3 districts (`Highland Ridge`, `Midtown Core`, `Harbor Ward`), 2 river crossings (**Bridge B3** and **Bridge B1**), 4 shelters (`Riverside` near capacity at `75/90`), 9 incidents, and 13 units.
5. Trigger **Step 2 (Run Crisis Orchestration)**:
   - Open the **Agents** tab: show the 6-agent topology graph lighting up with real `AgentMessage` counts and linked `ToolCallRecord` durations.
   - Open **RAG & SOPs**: show BM25 retrieval scoring (`DOC-01`..`DOC-04`) and the simulated briefing/advisory draft.
6. Trigger **Step 3 (Inspect Baseline Critique)**:
   - Switch to **Plan & Eval** and view **Plan v1** (`baseline_greedy`).
   - Highlight the genuine deterministic failures caught by the Evaluator (`NEEDS_REVISION`):
     - Critical deep-water incident `INC-07` was left **UNCOVERED** because greedy FIFO spent both swiftwater boats on medium road-accessible incidents.
     - `SH-RIVERSIDE` exceeded its 90-bed ceiling.
     - `U-AMB-1` (ALS Trauma) went to low-priority `INC-05` ahead of critical `INC-08`.
   - Switch to **Plan v2** (`constraint_aware`, **`100/100 APPROVED_PROPOSAL`**) showing all 9 incidents covered and multiple critical/high routes crossing **Bridge B3**.

### 0:55 – 1:45 | Approval, Bridge B3 Blockage & Adaptive Replan
7. Trigger **Step 4 (Approve Plan v2 Dispatch)**: Plan v2 transitions to `ACTIVE`.
8. Trigger **Step 5 (Inject B3 Blockage + Riverside Shelter Full)**:
   - Point out the natural-language injection: `"Bridge B3 is blocked and Riverside Shelter has reached capacity."`
   - Show on the map: **Bridge B3** flashes **BLOCKED**, impacted assignments crossing B3 or targeting Riverside become `INVALIDATED`, while unaffected assignments (`INC-01`, `INC-02`, `INC-05`, `INC-07`, `INC-09`) remain `ACTIVE`.
9. Trigger **Step 6 (Inspect Plan Diff v2 → v3)**:
   - Point out **Ghost Diff** routes on the map (amber dashed lines over closed B3) replaced by **North Bridge B1** detours (`U-AMB-1`, `U-HAZMAT-1`).
   - Point out the **unit reallocation**: `INC-03` switches from Midtown `U-EVAC-1` (now slow via B1) to Harbor-side **`U-EVAC-3`** (`N24`).
   - Point out the **shelter diversion**: `INC-04` shifts away from full `SH-RIVERSIDE` to an open shelter.

### 1:45 – 2:30 | Fresh Human Approval, Simulated Execution & Why Sentinel Is Agentic
10. Show that **Simulate Execution** is locked (`403` blocked) until fresh approval is granted on **Plan v3** (`PROPOSED`).
11. Trigger **Step 7 (Approve Revised Plan v3)** and **Step 8 (Simulate Execution)**:
    - All 9 simulated missions dispatch and resolve cleanly.
12. Open **Trace & Why** tab: summarize the live telemetry backing every agentic claim (Orchestrator DAG, structured messages, tool calls, BM25 chunks, Evaluator critique loop, adaptive replan, human approval gate), then click **Reset** if desired.
