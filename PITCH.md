# SENTINEL — Hackathon Pitch Deck & Speaker Notes (PS10: AgentVerse)

> **"When crisis strikes, intelligence must act."**  
> *Autonomous Multi-Agent Crisis Intelligence & Response Coordination System*

---

## Slide 1 — Title: SENTINEL
- **Visual**: Dark command-center hero showing Nova City flood topology, river surge, and 6-agent constellation.
- **Speaker Notes**:
  "Meet Sentinel — an autonomous multi-agent crisis intelligence and coordination simulation built for PS10 AgentVerse. When a major river surge strikes a city, a single monolithic prompt cannot safely triage incidents, calculate detour routes, prevent unit double-booking, verify shelter capacity, and adapt mid-crisis. Sentinel splits those responsibilities across six collaborating agents backed by a deterministic simulation core."

---

## Slide 2 — The Problem: Fragmented Crisis Decisions
- **Bullets**:
  - Floods disrupt roads, bridges, power substations, and shelters simultaneously.
  - Fragmented telemetry leads to scarce asset starvation (e.g., boats wasted on dry rescues), shelter overflows, and priority inversion.
  - A single LLM call hallucinates routes, misses capacity math, and lacks verifiable self-critique.
- **Speaker Notes**:
  "In a multi-district flood, data arrives from everywhere: stranded residents, failing generators, rising river gauges, and full shelters. Asking one generative model to 'make a dispatch plan' often produces plausible text with invalid routes, overbooked shelters, or double-booked vehicles."

---

## Slide 3 — Why Coordination Is Hard (Nova City Baseline Trap)
- **Visual**: Plan `v1` baseline greedy breakdown (`66/100 NEEDS_REVISION`).
- **Speaker Notes**:
  "To prove why coordination matters, we engineered Nova City backwards from real resource contention. When a naive greedy nearest-unit planner processes incidents sequentially, it sends scarce swiftwater boats to accessible medium calls, overflows Riverside Shelter past its 90-bed ceiling, wastes an ALS ambulance on a minor sprain, and leaves a critical deep-water incident completely uncovered."

---

## Slide 4 — The Solution: Deterministic Core + Agentic Intelligence
- **Bullets**:
  - **Deterministic Graph & Constraint Core**: Dijkstra routing, capacity checks, 100-pt rubric evaluator.
  - **6 Specialized Agents**: Command Orchestrator, Incident Triage, Resource Allocator, Route & Logistics, Knowledge & Comms, Evaluator/Critic.
  - **Mandatory Human Approval Gate**: No simulated dispatch fires without operator sign-off.
- **Speaker Notes**:
  "Sentinel pairs deterministic correctness with agentic planning. Agents never guess shortest paths—they invoke Dijkstra over the live Nova City graph. Every plan enters `PROPOSED` status and passes a 100-point rubric audit before a human operator authorizes simulated execution."

---

## Slide 5 — Multi-Agent Architecture & Orchestration
- **Visual**: 6-Agent Topology diagram (Orchestrator -> parallel Triage & Knowledge -> Allocator -> Evaluator critique loop -> Routing & Replan).
- **Speaker Notes**:
  "The Command Orchestrator inspects shared blackboard state, selects relevant agents dynamically, runs Triage and Knowledge retrieval in parallel, audits the initial baseline through the Evaluator, and triggers a constraint-aware replanning pass when the Evaluator issues a `revision_request`."

---

## Slide 6 — Structured Agent Communication & Validated Tools
- **Bullets**:
  - Typed `AgentMessage` records (`task_assignment`, `critique`, `revision_request`, `plan_proposal`).
  - 19 validated tools (`calculate_route`, `allocate_resources`, `evaluate_plan`, `retrieve_knowledge`, `inject_crisis_event`).
  - Honest execution-mode labels (`HYBRID`, `RULES`, `REPLAY`, `LLM`).
- **Speaker Notes**:
  "Our agents don't pass raw chat blobs or fake UI animations. Every delegation emits an inspectable `AgentMessage` linked to timed `ToolCallRecord`s, and the UI surfaces the exact execution mode—working out of the box in `RULES` mode without needing an API key, or upgrading to `HYBRID` when `GEMINI_API_KEY` is provided."

---

## Slide 7 — Honest Grounded RAG (BM25 over Simulated Reference Notes)
- **Bullets**:
  - 10 curated `SIMULATED_REFERENCE_NOTE` operational SOPs.
  - Chunking + BM25 lexical scoring (`DOC-01`..`DOC-10`) with matched terms and agent attribution.
  - Clear separation of retrieved evidence, agent inference, and uncertainty notes.
- **Speaker Notes**:
  "Rather than fabricating FEMA citations or faking embeddings, Sentinel implements a transparent BM25 retrieval pipeline over 10 labeled Simulated Reference Notes covering deep-water boat reservation, Bridge B3/B1 detours, and Riverside shelter limits."

---

## Slide 8 — Live Demo: Bridge B3 Blockage & Adaptive Replan
- **Visual**: Side-by-side Nova City Map showing ghost B3 routes vs new B1 detours & `U-EVAC-1 -> U-EVAC-3` reallocation.
- **Speaker Notes**:
  "In our live Guided Demo, once Plan v2 is approved and active, we inject a natural-language crisis: 'Bridge B3 is blocked and Riverside Shelter has reached capacity.' Sentinel's Event Engine invalidates ONLY the impacted assignments while keeping unaffected missions `ACTIVE`, routes Midland ambulances across North Bridge B1, reallocates Harbor View evacuation to a Harbor-side unit (`U-EVAC-3`), diverts shelters to Docklands/Metro, and returns Plan v3 to `PROPOSED` for fresh human approval."

---

## Slide 9 — Real-World Impact, Limitations & Authorized Future Integrations
- **Explicit Distinction**:
  - *Implemented Today*: Fictional Nova City simulation, Dijkstra graph routing, BM25 simulated SOP retrieval, optional Gemini `HYBRID` mode, human approval gate.
  - *Future Authorized Integrations*: Real-time meteorological & river-gauge feeds, municipal GIS road-closure telemetry, live hospital/shelter bed registries, CAD dispatch webhooks behind human command review.
- **Speaker Notes**:
  "Today Sentinel is strictly a simulation prototype. In a production deployment with authorized municipal partners, the exact same modular tool layer could bind to live river-gauge feeds, GIS road closures, and verified shelter bed APIs while keeping the human-in-the-loop approval gate mandatory."

---

## Slide 10 — Conclusion
- **Key Takeaway**: Autonomous planning + deterministic validation + real critique/replan + human oversight.
- **Tagline**: *"When crisis strikes, intelligence must act."*
- **Speaker Notes**:
  "Sentinel demonstrates how multi-agent systems move beyond single-turn generative text to verifiable, adaptable, human-governed coordination. Thank you."
