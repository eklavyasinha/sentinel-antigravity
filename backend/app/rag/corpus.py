from __future__ import annotations

from app.core.models import KnowledgeDocument

WORKSPACE_KNOWLEDGE_CORPUS: list[KnowledgeDocument] = [
    KnowledgeDocument(
        document_id="DOC-01",
        title="Structured Research & Evidence Synthesis Protocol",
        category="research",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["research", "sources", "citations", "evidence", "uncertainty", "comparison"],
        content=(
            "Effective research separates verified primary facts from inference and clearly states gaps when external web search is unavailable. "
            "Always decompose broad questions into sub-questions, compare multiple perspectives, cite concrete document or file references, "
            "and highlight remaining uncertainties or assumptions."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-02",
        title="Software Engineering & Code Review Best Practices",
        category="coding",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["code", "review", "debugging", "architecture", "refactoring", "testing", "security"],
        content=(
            "Code reviews should check correctness, edge cases, input validation, error handling, concurrency safety, and maintainability. "
            "Avoid claiming code was executed unless a sandbox execution actually ran and returned stdout/stderr. "
            "Recommend concrete unit tests and minimal, modular functions with clear failure modes."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-03",
        title="Quantitative & CSV Data Analysis Standards",
        category="data",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["csv", "data", "statistics", "metrics", "tables", "outliers", "analysis"],
        content=(
            "When analyzing structured datasets or CSV files, inspect row counts, column types, missing values, distributions, min/max bounds, and arithmetic means using deterministic tools. "
            "Present key findings in clean Markdown tables and distinguish observed sample metrics from broader hypotheses."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-04",
        title="Strategic Roadmaps & Project Planning Framework",
        category="planning",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["roadmap", "planning", "milestones", "dependencies", "risks", "priorities", "timeline"],
        content=(
            "Actionable project plans break goals into phased milestones with explicit deliverables, dependencies, effort priorities (P0/P1/P2), and risk mitigations. "
            "Sequence independent workstreams in parallel and gate dependent phases on measurable acceptance criteria."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-05",
        title="Technical & Executive Writing Guidelines",
        category="writing",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["writing", "editing", "summary", "report", "documentation", "tone", "clarity"],
        content=(
            "Clear writing leads with the bottom-line summary, uses scannable headings and concise bullet points, eliminates filler, and adapts tone to the target audience. "
            "Preserve factual accuracy when editing or summarizing source documents."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-06",
        title="Multi-Agent Delegation & Verification Governance",
        category="orchestration",
        source="Sentinel Workspace Knowledge Base",
        source_type="WORKSPACE_GUIDE",
        tags=["multi-agent", "orchestrator", "delegation", "handoff", "review", "permissions"],
        content=(
            "Route simple queries directly without unnecessary agent fan-out. Reserve multi-agent pipelines for tasks spanning distinct domains such as research, analysis, planning, coding, or independent critique. "
            "Respect per-agent tool permissions during handoffs and bound delegation depth and iteration counts."
        ),
    ),
]
