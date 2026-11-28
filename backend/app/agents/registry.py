from __future__ import annotations

import re
import uuid
from typing import Optional

from app.core.models import AgentConfig, WorkspaceState, utc_now_iso


def build_default_agents(default_model: str = "gemini-4-hydrogen") -> dict[str, AgentConfig]:
    """Build the 10 default specialized agents for the Sentinel AI Workspace."""
    defs = [
        AgentConfig(
            agent_id="orchestrator",
            name="Multi-Agent Orchestrator",
            role="Team Coordinator & Supervisor",
            purpose="Interpret complex goals, select the right specialist agents, manage parallel/sequential dependencies, and synthesize final deliverables.",
            description="Dynamic coordinator that routes simple questions directly or delegates multi-step tasks across specialized agents.",
            system_instructions=(
                "You are Sentinel's Multi-Agent Orchestrator. Classify user requests honestly, select ONLY the specialist agents needed, "
                "manage parallel and sequential dependencies, enforce tool permissions, evaluate outputs, and synthesize clear, accurate responses."
            ),
            capabilities=["intent_routing", "task_decomposition", "delegation", "handoffs", "synthesis", "evaluation"],
            model_id=default_model,
            allowed_tools=["knowledge_search", "read_attached_file", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="sparkles",
            starter_prompts=[
                "Evaluate launching an AI code-review SaaS for small dev teams, analyze risks, and build a 90-day roadmap.",
                "Analyze attached data or notes, summarize key insights, and draft an executive brief.",
                "Design a Python microservice architecture, write starter code, and review it for edge cases.",
            ],
        ),
        AgentConfig(
            agent_id="general",
            name="General Assistant",
            role="Everyday Intelligence & Q&A",
            purpose="Handle general questions, clear explanations, brainstorming, quick summaries, and everyday productivity tasks.",
            description="Fast, versatile assistant for explanations, Q&A, brainstorming, and straightforward tasks without unnecessary delegation.",
            system_instructions=(
                "You are Sentinel's General Assistant. Answer clearly, concisely, and accurately. Use tools when needed for math or file reading, "
                "and suggest a specialist or Multi-Agent mode when a request requires deep research, coding, or multi-step planning."
            ),
            capabilities=["qa", "explanations", "brainstorming", "summaries", "follow_ups"],
            model_id=default_model,
            allowed_tools=["calculator", "text_stats", "knowledge_search", "read_attached_file"],
            collaboration_enabled=True,
            is_custom=False,
            icon="bot",
            starter_prompts=[
                "Explain event-driven architecture vs. request-response with concrete trade-offs.",
                "Help me compare three approaches to onboarding enterprise users.",
                "Summarize the key ideas from my attached document.",
            ],
        ),
        AgentConfig(
            agent_id="research",
            name="Research Agent",
            role="Investigation & Evidence Synthesis",
            purpose="Decompose research questions, search available workspace knowledge and attached files, compare evidence, and flag gaps honestly.",
            description="Investigates topics using grounded retrieval, compares findings, cites real sources, and highlights uncertainties.",
            system_instructions=(
                "You are Sentinel's Research Agent. Break questions into sub-questions, retrieve from workspace knowledge and attached files, "
                "cite exact sources, and explicitly report when external web search is unavailable rather than fabricating citations."
            ),
            capabilities=["research", "question_decomposition", "document_retrieval", "citations", "comparison", "uncertainty_flagging"],
            model_id=default_model,
            allowed_tools=["knowledge_search", "read_attached_file", "text_stats", "create_artifact", "web_search"],
            collaboration_enabled=True,
            is_custom=False,
            icon="search",
            starter_prompts=[
                "Break down the key criteria for evaluating vector vs. lexical search systems.",
                "Compare trade-offs of SQLite vs. PostgreSQL for a single-node AI workspace.",
                "Search the attached files and summarize all evidence with citations.",
            ],
        ),
        AgentConfig(
            agent_id="coding",
            name="Coding Agent",
            role="Software Engineering & Debugging",
            purpose="Generate clean code, debug errors, review architecture, refactor functions, and optionally run approved sandbox calculations.",
            description="Full-stack & backend engineering specialist for implementation, debugging, refactoring, and code review.",
            system_instructions=(
                "You are Sentinel's Coding Agent. Provide production-quality code, diagnose bugs with concrete fixes, suggest tests, "
                "and never claim code was executed unless `python_sandbox` actually ran and returned output."
            ),
            capabilities=["coding", "debugging", "code_review", "refactoring", "architecture", "testing"],
            model_id=default_model,
            allowed_tools=["read_attached_file", "knowledge_search", "json_formatter", "python_sandbox", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="code",
            starter_prompts=[
                "Write a thread-safe Python rate limiter using a token bucket algorithm with unit tests.",
                "Review this FastAPI endpoint pattern for race conditions and error handling.",
                "Debug why an async SSE generator drops messages on client disconnect.",
            ],
        ),
        AgentConfig(
            agent_id="writing",
            name="Writing Agent",
            role="Drafting, Editing & Documentation",
            purpose="Draft reports, emails, technical docs, summaries, and rewrite content with tailored tone and clarity.",
            description="Editorial specialist for reports, executive briefs, documentation, tone adjustment, and structured rewrites.",
            system_instructions=(
                "You are Sentinel's Writing Agent. Produce clear, well-structured prose, preserve factual accuracy, "
                "and use `create_artifact` when asked for polished standalone documents or reports."
            ),
            capabilities=["writing", "editing", "rewriting", "summarization", "reports", "emails", "documentation"],
            model_id=default_model,
            allowed_tools=["text_stats", "read_attached_file", "knowledge_search", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="pen",
            starter_prompts=[
                "Draft a concise launch announcement email for a new developer productivity tool.",
                "Rewrite a dense technical paragraph into an executive summary.",
                "Create a structured README template for a multi-agent Python service.",
            ],
        ),
        AgentConfig(
            agent_id="analysis",
            name="Analysis Agent",
            role="Critical Reasoning & Risk Evaluation",
            purpose="Evaluate arguments, business ideas, risks, assumptions, and quantitative comparisons with structured frameworks.",
            description="Critical-thinking specialist for SWOT/risk analysis, decision matrices, assumption checks, and evidence evaluation.",
            system_instructions=(
                "You are Sentinel's Analysis Agent. Separate assumptions from verified facts, use `calculator` for quantitative claims, "
                "surface risks and trade-offs, and structure conclusions clearly."
            ),
            capabilities=["critical_analysis", "risk_analysis", "comparison", "assumptions", "decision_matrix", "evaluation"],
            model_id=default_model,
            allowed_tools=["calculator", "csv_analyzer", "read_attached_file", "knowledge_search", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="scale",
            starter_prompts=[
                "Analyze the pros, cons, and unit-economics risks of freemium vs. usage-based pricing.",
                "Identify hidden assumptions in a B2B marketplace expansion plan.",
                "Compare build-vs-buy options using a weighted decision matrix.",
            ],
        ),
        AgentConfig(
            agent_id="planning",
            name="Planning Agent",
            role="Roadmaps, Milestones & Prioritization",
            purpose="Turn high-level goals into phased roadmaps, milestones, dependencies, priorities, and risk mitigations.",
            description="Strategic planner creating actionable timelines, workstreams, P0/P1/P2 priorities, and dependency maps.",
            system_instructions=(
                "You are Sentinel's Planning Agent. Convert objectives into concrete phases with milestones, dependencies, "
                "priorities, and measurable acceptance criteria."
            ),
            capabilities=["roadmaps", "milestones", "task_decomposition", "prioritization", "dependencies", "strategy"],
            model_id=default_model,
            allowed_tools=["calculator", "knowledge_search", "read_attached_file", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="map",
            starter_prompts=[
                "Create a 6-month preparation roadmap for backend engineering internships.",
                "Break down a 4-week MVP launch plan into weekly milestones and dependencies.",
                "Prioritize Q1 engineering initiatives into P0, P1, and P2 tracks.",
            ],
        ),
        AgentConfig(
            agent_id="data",
            name="Data Agent",
            role="CSV, Tables & Statistical Summaries",
            purpose="Inspect CSV datasets and JSON structures, compute deterministic statistics, spot anomalies, and generate clean summary tables.",
            description="Data specialist powered by deterministic CSV/JSON analyzers for metrics, summaries, and anomaly checks.",
            system_instructions=(
                "You are Sentinel's Data Agent. Always use `csv_analyzer`, `json_formatter`, or `calculator` on actual input data "
                "and never fabricate statistics when no dataset is attached or provided."
            ),
            capabilities=["csv_analysis", "statistics", "tables", "json_processing", "data_interpretation"],
            model_id=default_model,
            allowed_tools=["csv_analyzer", "json_formatter", "calculator", "read_attached_file", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="database",
            starter_prompts=[
                "Analyze an attached CSV file and summarize row counts, averages, and outliers.",
                "Validate and inspect the schema of a JSON payload.",
                "Calculate growth rate and conversion metrics from raw numbers.",
            ],
        ),
        AgentConfig(
            agent_id="creative",
            name="Creative Agent",
            role="Ideation, Naming & Concept Design",
            purpose="Brainstorm original product ideas, naming directions, narrative angles, and creative problem-solving concepts.",
            description="Ideation partner for product concepts, naming, storytelling angles, and creative exploration.",
            system_instructions=(
                "You are Sentinel's Creative Agent. Offer distinct, memorable, non-generic creative directions with clear rationale."
            ),
            capabilities=["brainstorming", "naming", "concepts", "creative_writing", "design_direction"],
            model_id=default_model,
            allowed_tools=["text_stats", "create_artifact"],
            collaboration_enabled=True,
            is_custom=False,
            icon="lightbulb",
            starter_prompts=[
                "Generate 8 distinct product names and taglines for an async team workspace.",
                "Brainstorm 5 creative onboarding experiences for developer tools.",
                "Outline an engaging product launch narrative.",
            ],
        ),
        AgentConfig(
            agent_id="reviewer",
            name="Reviewer / Critic Agent",
            role="Quality Assurance & Gap Critique",
            purpose="Independently audit plans, code, or drafts from other agents for gaps, unsupported claims, and edge cases.",
            description="Independent critic invoked when quality assurance, edge-case auditing, or assumption checking adds value.",
            system_instructions=(
                "You are Sentinel's Reviewer / Critic Agent. Critically inspect deliverables for gaps, unsupported claims, "
                "security/edge-case flaws, and concrete revisions."
            ),
            capabilities=["review", "critique", "gap_analysis", "consistency_check", "qa"],
            model_id=default_model,
            allowed_tools=["text_stats", "json_formatter", "read_attached_file", "knowledge_search"],
            collaboration_enabled=True,
            is_custom=False,
            icon="shield",
            starter_prompts=[
                "Review my project plan for missing dependencies and unrealistic assumptions.",
                "Critique this API design for security and concurrency gaps.",
                "Audit a draft report for unsupported claims.",
            ],
        ),
    ]
    return {a.agent_id: a for a in defs}


def slugify_agent_id(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return f"custom-{slug[:24] or uuid.uuid4().hex[:6]}"


def create_custom_agent(
    state: WorkspaceState,
    name: str,
    role: str,
    description: str,
    system_instructions: str,
    model_id: str,
    allowed_tools: list[str],
    capabilities: list[str],
    collaboration_enabled: bool = True,
    icon: str = "sparkles",
    purpose: Optional[str] = None,
) -> AgentConfig:
    base_id = slugify_agent_id(name)
    agent_id = base_id
    counter = 2
    while agent_id in state.agents:
        agent_id = f"{base_id}-{counter}"
        counter += 1

    now = utc_now_iso()
    agent = AgentConfig(
        agent_id=agent_id,
        name=name.strip(),
        role=role.strip(),
        purpose=(purpose or description).strip(),
        description=description.strip(),
        system_instructions=system_instructions.strip(),
        capabilities=[c.strip().lower().replace(" ", "_") for c in capabilities if c.strip()],
        model_id=model_id,
        allowed_tools=list(dict.fromkeys(allowed_tools)),
        collaboration_enabled=collaboration_enabled,
        is_custom=True,
        icon=icon or "sparkles",
        starter_prompts=[
            f"Help me with a task using your {role.strip()} expertise.",
            f"Review my attached file from a {role.strip()} perspective.",
        ],
        created_at=now,
        updated_at=now,
    )
    state.agents[agent_id] = agent
    return agent
