"""
Generate SENTINEL_HACKATHON_DECK.pptx
Polished, judge-ready slide deck for AgentVerse PS10 2026.
Run: .venv/bin/python scripts/make_pptx.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
import pptx.oxml.ns as ns
from lxml import etree

# ── Palette ──────────────────────────────────────────────────────────────────
OCEAN   = RGBColor(0x05, 0x19, 0x2C)
OCEAN2  = RGBColor(0x00, 0x25, 0x4D)
SKY     = RGBColor(0x2B, 0x5E, 0x92)
CREAM   = RGBColor(0xF4, 0xEF, 0xE4)
SAND    = RGBColor(0xEA, 0xE2, 0xD0)
CRIMSON = RGBColor(0xFA, 0x0E, 0x1C)
GOLD    = RGBColor(0xC8, 0xA9, 0x6E)
TEXT    = RGBColor(0x1A, 0x12, 0x08)
MUTED   = RGBColor(0x5A, 0x50, 0x3E)
WHITE   = RGBColor(0xFF, 0xFF, 0xFF)
DGREY   = RGBColor(0x0A, 0x0E, 0x17)
MIDBLUE = RGBColor(0x0D, 0x1B, 0x2A)
GREEN   = RGBColor(0x1A, 0x8A, 0x4A)
LIGHTBLUE = RGBColor(0xA0, 0xC4, 0xFF)

SLIDE_W = Inches(13.33)
SLIDE_H = Inches(7.5)

def new_prs():
    prs = Presentation()
    prs.slide_width  = SLIDE_W
    prs.slide_height = SLIDE_H
    return prs

def blank_layout(prs):
    return prs.slide_layouts[6]  # completely blank

def set_bg(slide, color: RGBColor):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color

def set_bg_gradient(slide, color1: RGBColor, color2: RGBColor):
    """Approximate gradient with solid background (pptx gradient is XML-heavy; use solid + accent strip)."""
    set_bg(slide, color1)

def add_rect(slide, l, t, w, h, fill: RGBColor, alpha=None):
    shape = slide.shapes.add_shape(1, l, t, w, h)  # MSO_SHAPE_TYPE.RECTANGLE
    shape.line.fill.background()
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    return shape

def add_text(slide, text, l, t, w, h,
             font_name="Calibri", font_size=18, bold=False, italic=False,
             color=WHITE, align=PP_ALIGN.LEFT, wrap=True, line_spacing=None):
    txb = slide.shapes.add_textbox(l, t, w, h)
    tf  = txb.text_frame
    tf.word_wrap = wrap
    p   = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name      = font_name
    run.font.size      = Pt(font_size)
    run.font.bold      = bold
    run.font.italic    = italic
    run.font.color.rgb = color
    if line_spacing:
        from pptx.util import Pt as Pt2
        p.line_spacing = line_spacing
    return txb

def add_para(slide, lines, l, t, w, h,
             font_name="Calibri", font_size=14, color=WHITE,
             line_spacing=1.3, bold_first=False):
    """Add a textbox with multiple paragraphs from a list of strings."""
    from pptx.util import Pt as Pt2
    txb = slide.shapes.add_textbox(l, t, w, h)
    tf  = txb.text_frame
    tf.word_wrap = True
    for i, line in enumerate(lines):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.space_before = Pt2(4)
        run = p.add_run()
        run.text = line
        run.font.name  = font_name
        run.font.size  = Pt2(font_size)
        run.font.color.rgb = color
        run.font.bold  = (bold_first and i == 0)
    return txb

# ═════════════════════════════════════════════════════════════════════════════
# SLIDES
# ═════════════════════════════════════════════════════════════════════════════
def slide_01_cover(prs):
    """COVER — deep ocean gradient, wordmark, tagline, stats row."""
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, OCEAN)

    # Gradient band (top-to-bottom color strip via rectangles)
    add_rect(sl, 0, 0, SLIDE_W, Inches(2.5), OCEAN2)
    add_rect(sl, 0, 0, SLIDE_W, Inches(0.6), RGBColor(0x2B, 0x5E, 0x92))

    # Gold left accent bar
    add_rect(sl, 0, Inches(1.5), Inches(0.08), Inches(4.5), GOLD)

    # Tag line above name
    add_text(sl, "PS10 · AgentVerse: The Multi-Agent Challenge · 2026",
             Inches(0.4), Inches(0.18), Inches(10), Inches(0.5),
             font_size=12, color=GOLD, italic=True)

    # Product name
    add_text(sl, "Sentinel",
             Inches(0.4), Inches(1.4), Inches(9), Inches(2.0),
             font_name="Georgia", font_size=80, bold=True, color=WHITE)

    # Tagline
    add_text(sl, "General-Purpose Multi-Agent AI Workspace",
             Inches(0.4), Inches(3.3), Inches(9), Inches(0.6),
             font_size=22, italic=True, color=GOLD)

    # Descriptor
    add_text(sl, "A unified AI workspace where users delegate complex tasks to a dynamically coordinated\n"
                 "team of specialized agents — with real orchestration, tool use, shared memory and transparent reasoning.",
             Inches(0.4), Inches(4.0), Inches(9), Inches(1.2),
             font_size=15, color=RGBColor(0xCC, 0xC8, 0xBE))

    # Stats row
    stats = [("10", "Specialist Agents"), ("9", "Callable Tools"),
             ("8", "Gemini Models"), ("∞", "Custom Agents")]
    for i, (num, lbl) in enumerate(stats):
        x = Inches(0.4 + i * 2.5)
        add_rect(sl, x, Inches(5.5), Inches(2.1), Inches(1.4),
                 RGBColor(0x0F, 0x2D, 0x4A))
        add_text(sl, num,  x + Inches(0.15), Inches(5.55), Inches(1.8), Inches(0.7),
                 font_name="Georgia", font_size=36, bold=True, color=GOLD)
        add_text(sl, lbl, x + Inches(0.15), Inches(6.2),  Inches(1.8), Inches(0.4),
                 font_size=11, color=RGBColor(0xAA, 0xA4, 0x98))

    # Slide number
    add_text(sl, "01", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44, 0x44, 0x55))

def slide_02_problem(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, CREAM)

    # Header band
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.5), OCEAN)
    add_text(sl, "THE PROBLEM", Inches(0.5), Inches(0.15), Inches(5), Inches(0.45),
             font_size=11, color=GOLD, italic=False, bold=True)
    add_text(sl, "Today's AI tools don't truly collaborate — they just chat.",
             Inches(0.5), Inches(0.55), Inches(11), Inches(0.8),
             font_name="Georgia", font_size=26, bold=True, color=WHITE)

    # 4 problem cards
    cards = [
        ("Single-Agent Bottleneck",
         "One model handles every task—coding, research, writing—with no specialisation, role boundaries or parallel execution."),
        ("No Real Delegation",
         "Most 'multi-agent' products are marketing. Tasks are not truly delegated; there is no handoff or measurable coordination."),
        ("Opaque Reasoning",
         "Users cannot see which agent ran what, what tools were called, what was retrieved, or why a decision was made."),
        ("Zero Composability",
         "You cannot build your own agents with custom personas, instruction sets and tool permissions inside a shared workspace."),
    ]
    positions = [(0.3, 1.7), (6.9, 1.7), (0.3, 4.3), (6.9, 4.3)]
    for (title, body), (lx, ly) in zip(cards, positions):
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.1), Inches(2.4),
                 RGBColor(0xE8, 0xE0, 0xCE))
        add_rect(sl, Inches(lx), Inches(ly), Inches(0.08), Inches(2.4), CRIMSON)
        add_text(sl, f"❌  {title}",
                 Inches(lx+0.18), Inches(ly+0.12), Inches(5.7), Inches(0.5),
                 font_size=14, bold=True, color=OCEAN)
        add_text(sl, body,
                 Inches(lx+0.18), Inches(ly+0.62), Inches(5.7), Inches(1.6),
                 font_size=12, color=MUTED, wrap=True)

    add_text(sl, "02", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=MUTED)

def slide_03_solution(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, MIDBLUE)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.5), OCEAN)
    add_text(sl, "THE SOLUTION", Inches(0.5), Inches(0.15), Inches(5), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "Sentinel — a genuine multi-agent workspace",
             Inches(0.5), Inches(0.52), Inches(11), Inches(0.9),
             font_name="Georgia", font_size=28, bold=True, color=WHITE)

    checks = [
        ("🧠", "Intelligent Orchestration",
         "Natural-language requests are classified, decomposed into sub-tasks and routed to the right specialists automatically."),
        ("🤝", "Real Agent Handoffs",
         "Each agent produces structured output that becomes shared context for the next agent in the pipeline."),
        ("🔧", "Actual Tool Execution",
         "Agents invoke calculators, CSV analysers, JSON formatters, BM25 knowledge search, Python sandbox and more."),
        ("🔍", "BM25 RAG",
         "Every agent query retrieves the most relevant knowledge chunks before generating a response."),
        ("🏗️", "Agent Builder",
         "Users create custom agents with names, personas, instruction sets and selected tool permissions."),
        ("📊", "Full Transparency",
         "Every tool call, agent invocation, handoff, artifact and memory item is visible in the Activity panel."),
    ]
    for i, (icon, title, body) in enumerate(checks):
        col = i % 2
        row = i // 2
        lx = 0.4 + col * 6.5
        ly = 1.65 + row * 1.9
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.0), Inches(1.75),
                 RGBColor(0x0A, 0x22, 0x38))
        add_rect(sl, Inches(lx), Inches(ly), Inches(0.07), Inches(1.75), GOLD)
        add_text(sl, f"{icon}  {title}",
                 Inches(lx+0.18), Inches(ly+0.12), Inches(5.5), Inches(0.45),
                 font_size=13, bold=True, color=GOLD)
        add_text(sl, body,
                 Inches(lx+0.18), Inches(ly+0.56), Inches(5.5), Inches(1.1),
                 font_size=11, color=RGBColor(0xBB, 0xB8, 0xB0), wrap=True)

    add_text(sl, "03", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_04_architecture(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, DGREY)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "SYSTEM ARCHITECTURE", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "How Sentinel orchestrates agents",
             Inches(0.5), Inches(0.48), Inches(10), Inches(0.75),
             font_name="Georgia", font_size=24, bold=True, color=WHITE)

    # Architecture diagram as styled boxes + arrows
    # Row 1: User Request
    add_rect(sl, Inches(4.4), Inches(1.45), Inches(4.5), Inches(0.65),
             RGBColor(0x1A, 0x3A, 0x5A))
    add_text(sl, "👤  User Request (natural language)",
             Inches(4.5), Inches(1.5), Inches(4.3), Inches(0.55),
             font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

    # Arrow down
    add_text(sl, "▼  classify() + decompose()",
             Inches(5.5), Inches(2.1), Inches(2.4), Inches(0.4),
             font_size=10, color=GOLD, align=PP_ALIGN.CENTER)

    # Row 2: Orchestrator
    add_rect(sl, Inches(3.0), Inches(2.5), Inches(7.3), Inches(1.0),
             RGBColor(0x7A, 0x07, 0x0E))
    add_text(sl, "🔴  ORCHESTRATOR  —  WorkspaceOrchestrator",
             Inches(3.1), Inches(2.56), Inches(7.1), Inches(0.4),
             font_size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(sl, "stage_1: [researcher, knowledge_base]  →  stage_2: [analyst]  →  stage_3: [writer]  →  stage_4: [reviewer]",
             Inches(3.1), Inches(2.96), Inches(7.1), Inches(0.4),
             font_size=10, color=RGBColor(0xFF, 0xBB, 0xBB), align=PP_ALIGN.CENTER)

    # Arrows to agents
    add_text(sl, "▼  parallel ThreadPoolExecutor  +  shared_context handoffs",
             Inches(3.5), Inches(3.52), Inches(6.3), Inches(0.4),
             font_size=10, color=GOLD, align=PP_ALIGN.CENTER)

    # Agent row
    agents_row = ["🔭 Researcher", "📊 Analyst", "✍️ Writer", "⚖️ Reviewer"]
    for i, ag in enumerate(agents_row):
        x = 0.5 + i * 3.1
        add_rect(sl, Inches(x), Inches(3.95), Inches(2.8), Inches(1.0),
                 RGBColor(0x0A, 0x22, 0x38))
        add_rect(sl, Inches(x), Inches(3.95), Inches(2.8), Inches(0.07), GOLD)
        add_text(sl, ag,
                 Inches(x+0.1), Inches(4.03), Inches(2.6), Inches(0.42),
                 font_size=12, bold=True, color=GOLD, align=PP_ALIGN.CENTER)
        add_text(sl, "RAG ctx + Tools",
                 Inches(x+0.1), Inches(4.47), Inches(2.6), Inches(0.42),
                 font_size=10, color=RGBColor(0x88,0x88,0x99), align=PP_ALIGN.CENTER)

    # Arrow down from agents
    add_text(sl, "▼  aggregated result  +  artifact",
             Inches(5.0), Inches(5.0), Inches(3.3), Inches(0.4),
             font_size=10, color=GOLD, align=PP_ALIGN.CENTER)

    # Shared layer
    add_rect(sl, Inches(0.4), Inches(5.42), Inches(12.5), Inches(0.75),
             RGBColor(0x0F, 0x2D, 0x4A))
    shared = "BM25 RAG Retriever   ·   ToolExecutor (9 tools)   ·   SQLite State Store   ·   Session Memory   ·   Artifact Registry"
    add_text(sl, shared, Inches(0.5), Inches(5.5), Inches(12.3), Inches(0.6),
             font_size=11, color=LIGHTBLUE, align=PP_ALIGN.CENTER)

    # SSE output
    add_rect(sl, Inches(4.4), Inches(6.3), Inches(4.5), Inches(0.65),
             RGBColor(0x1A, 0x3A, 0x5A))
    add_text(sl, "⚡  SSE Stream  →  Browser (React + Tailwind)",
             Inches(4.5), Inches(6.36), Inches(4.3), Inches(0.52),
             font_size=11, color=WHITE, align=PP_ALIGN.CENTER)

    add_text(sl, "04", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_05_agents(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, MIDBLUE)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "THE AGENT TEAM", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "10 Built-in Specialist Agents  +  Unlimited Custom Agents",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=22, bold=True, color=WHITE)

    agents = [
        ("🔭", "Researcher",        "Research synthesis · knowledge retrieval · citation",         RGBColor(0x2B,0x5E,0x92)),
        ("💻", "Code Assistant",    "Code generation · review · debugging · Python sandbox",       RGBColor(0x1A,0x6A,0x30)),
        ("✍️", "Writer",             "Long-form writing · copy · editing · structured docs",        RGBColor(0x7A,0x40,0x10)),
        ("📊", "Data Analyst",      "CSV analysis · statistics · insight extraction",              RGBColor(0x60,0x20,0x90)),
        ("🗺️", "Planner",           "Multi-step planning · scheduling · task decomposition",       RGBColor(0x7A,0x60,0x1A)),
        ("⚖️", "Reviewer",          "Quality evaluation · critique · improvement suggestions",     RGBColor(0x7A,0x07,0x0E)),
        ("🎨", "Creative Director", "Concepts · branding · ideation · storytelling",               RGBColor(0x2B,0x5E,0x92)),
        ("🤝", "Customer Success",  "Communication · support · user empathy",                      RGBColor(0x0A,0x60,0xAA)),
        ("📚", "Knowledge Base",    "RAG retrieval · document Q&A · summarisation",                RGBColor(0x20,0x70,0x50)),
        ("🌐", "General Assistant", "Broad tasks · triage · simple queries",                       RGBColor(0x40,0x40,0x90)),
    ]
    for i, (icon, name, desc, accent) in enumerate(agents):
        col = i % 2
        row = i // 2
        lx = 0.3 + col * 6.6
        ly = 1.42 + row * 1.18
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.2), Inches(1.05), RGBColor(0x0A,0x22,0x38))
        add_rect(sl, Inches(lx), Inches(ly), Inches(0.07), Inches(1.05), accent)
        # icon box
        add_rect(sl, Inches(lx+0.15), Inches(ly+0.18), Inches(0.6), Inches(0.6), accent)
        add_text(sl, icon, Inches(lx+0.15), Inches(ly+0.16), Inches(0.6), Inches(0.6),
                 font_size=18, align=PP_ALIGN.CENTER)
        add_text(sl, name, Inches(lx+0.88), Inches(ly+0.1), Inches(5.0), Inches(0.42),
                 font_size=13, bold=True, color=WHITE)
        add_text(sl, desc, Inches(lx+0.88), Inches(ly+0.52), Inches(5.1), Inches(0.42),
                 font_size=10, color=RGBColor(0x99,0x96,0x90))

    add_text(sl, "➕  Unlimited custom agents via the Agent Builder",
             Inches(0.3), Inches(7.1), Inches(10), Inches(0.35),
             font_size=11, color=GOLD, italic=True)
    add_text(sl, "05", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_06_tools(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, OCEAN)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), RGBColor(0x0A,0x0E,0x17))
    add_text(sl, "TOOL EXECUTION LAYER", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "Agents use real, callable tools — not hallucinated results",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=22, bold=True, color=WHITE)

    tools = [
        ("🧮", "Calculator",         "Safely evaluate math expressions.\nAgents compute without hallucinating numbers.",       False),
        ("📄", "Text Stats",         "Word count, readability score, character frequency.\nAgents assess their own outputs.",    False),
        ("🗂️", "JSON Formatter",    "Validates and pretty-prints JSON.\nUsed when processing structured data outputs.",         False),
        ("📊", "CSV Analyzer",       "Parses uploaded CSV: row/column counts,\nnumeric summary, missing values detection.",      False),
        ("🔍", "Knowledge Search",   "BM25 retrieval over 6 workspace knowledge\ndocuments + user-uploaded files. Top-k chunks.", False),
        ("📦", "Create Artifact",    "Agents save structured deliverables (reports,\ncode, plans) as persistent workspace artifacts.", False),
        ("🐍", "Python Sandbox",     "Execute pure-Python snippets in isolated\nsubprocess. Opt-in, requires approval.",           True),
        ("🌐", "Web Search",         "Live external search via Tavily/Serper API.\nRequires external key — honest reporting.",      True),
        ("📎", "Read Attached File", "Read extracted content from uploaded workspace\nfiles by file_id or filename.",              False),
    ]
    for i, (icon, name, desc, needs_key) in enumerate(tools):
        col = i % 3
        row = i // 3
        lx = 0.3 + col * 4.35
        ly = 1.42 + row * 1.95
        add_rect(sl, Inches(lx), Inches(ly), Inches(4.1), Inches(1.82),
                 RGBColor(0x0A,0x22,0x38))
        add_rect(sl, Inches(lx), Inches(ly), Inches(4.1), Inches(0.07), GOLD)
        add_text(sl, f"{icon}  {name}",
                 Inches(lx+0.15), Inches(ly+0.12), Inches(3.7), Inches(0.45),
                 font_size=13, bold=True, color=GOLD)
        add_text(sl, desc,
                 Inches(lx+0.15), Inches(ly+0.56), Inches(3.75), Inches(1.1),
                 font_size=10, color=RGBColor(0xAA,0xA8,0xA0), wrap=True)
        if needs_key:
            add_text(sl, "⚠ opt-in",
                     Inches(lx+2.8), Inches(ly+0.12), Inches(1.2), Inches(0.35),
                     font_size=9, color=CRIMSON, align=PP_ALIGN.RIGHT)

    add_text(sl, "06", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_07_workflow(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, DGREY)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "MULTI-AGENT WORKFLOW", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "What happens when you send a complex request",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=22, bold=True, color=WHITE)

    # Left: code-style prompt box
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(5.7),
             RGBColor(0x0A,0x14,0x1E))
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(0.07), GOLD)
    add_text(sl, "terminal",
             Inches(0.4), Inches(1.42), Inches(5.7), Inches(0.3),
             font_size=9, color=RGBColor(0x66,0x66,0x77))

    code_lines = [
        '# User request:',
        '"Research the top AI frameworks in 2026,',
        ' analyse trends and write a report."',
        '',
        '── Orchestrator classifies ─────────────',
        'task_type  = "multi_agent"',
        'stages = [',
        '  ["researcher", "knowledge_base"],  # parallel',
        '  ["data_analyst"],                  # handoff',
        '  ["writer"],                        # handoff',
        '  ["reviewer"],                      # evaluate',
        ']',
        '',
        '── Each agent ──────────────────────────',
        'rag_ctx    = retriever.search(q, k=3)',
        'tool_res   = tools.execute("csv_analyzer")',
        'response   = llm.generate(prompt + ctx)',
        'handoff    = shared_ctx.append(response)',
    ]
    add_para(sl, code_lines,
             Inches(0.45), Inches(1.78), Inches(5.65), Inches(5.1),
             font_name="Courier New", font_size=10,
             color=RGBColor(0xBB,0xDD,0xFF))

    # Right: execution stages
    stages = [
        ("01", "Classification",   "Orchestrator detects multi-domain;\nbuilds staged execution plan",    GOLD),
        ("02", "Stage 1 — Parallel", "Researcher + Knowledge Base run\nsimultaneously via ThreadPoolExecutor", SKY),
        ("03", "Stage 2 — Handoff", "Data Analyst receives merged context\nfrom Stage 1 agents",           GOLD),
        ("04", "Stage 3 — Synthesis", "Writer produces the report using\nhandoff summaries as context",     SKY),
        ("05", "Stage 4 — Review",  "Reviewer evaluates quality; feedback\nsaved to shared_context",       GOLD),
        ("06", "Artifact Output",   "Structured report saved as workspace\nartifact; SSE stream completes", GREEN),
    ]
    for i, (num, title, body, col) in enumerate(stages):
        ly = 1.4 + i * 1.0
        add_rect(sl, Inches(6.5), Inches(ly), Inches(6.5), Inches(0.9),
                 RGBColor(0x0A,0x1E,0x30))
        add_rect(sl, Inches(6.5), Inches(ly), Inches(0.55), Inches(0.9), col)
        add_text(sl, num,
                 Inches(6.5), Inches(ly+0.18), Inches(0.55), Inches(0.5),
                 font_size=14, bold=True, color=OCEAN, align=PP_ALIGN.CENTER)
        add_text(sl, title,
                 Inches(7.15), Inches(ly+0.08), Inches(5.6), Inches(0.38),
                 font_size=12, bold=True, color=WHITE)
        add_text(sl, body,
                 Inches(7.15), Inches(ly+0.46), Inches(5.6), Inches(0.38),
                 font_size=10, color=RGBColor(0x99,0x99,0xAA))

    add_text(sl, "07", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_08_features(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, MIDBLUE)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "KEY FEATURES", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "Everything that makes Sentinel real",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=24, bold=True, color=WHITE)

    feats = [
        ("💬", "Conversational Interface",
         "Multi-turn chat with SSE streaming, per-conversation agent assignment, model switching, file attachment, copy & download."),
        ("🗃️", "Shared Memory & Artifacts",
         "SQLite-persisted conversation history, memory items and artifacts. Agents reference prior results as shared context."),
        ("🏗️", "Agent Builder",
         "Create agents with custom name, persona, system prompt and selected tool permissions. Agents immediately appear in the roster."),
        ("🤖", "8 Gemini Models",
         "Gemini 4 Hydrogen · Neon · Argon · Carbon · 3.8 Flash · 3.5 Flash Lite · 2.5 Flash · 2.5 Pro. Per-request model selection."),
        ("📁", "File Upload & RAG",
         "Upload text/CSV files. BM25 retriever indexes them and surfaces relevant chunks in every agent response."),
        ("🔁", "Honest Mode Flags",
         "RULES (no key) · HYBRID (Gemini live) · REPLAY. Never fakes AI responses. Deterministic fallbacks are clearly labelled."),
    ]
    for i, (icon, title, body) in enumerate(feats):
        col = i % 2
        row = i // 2
        lx = 0.3 + col * 6.6
        ly = 1.42 + row * 1.95
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.2), Inches(1.82),
                 RGBColor(0x09,0x1E,0x32))
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.2), Inches(0.07), GOLD)
        add_text(sl, f"{icon}  {title}",
                 Inches(lx+0.18), Inches(ly+0.14), Inches(5.75), Inches(0.46),
                 font_size=13, bold=True, color=GOLD)
        add_text(sl, body,
                 Inches(lx+0.18), Inches(ly+0.6), Inches(5.75), Inches(1.1),
                 font_size=11, color=RGBColor(0xBB,0xB8,0xB0), wrap=True)

    add_text(sl, "08", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_09_requirements(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, CREAM)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "HACKATHON REQUIREMENTS  —  PS10 MAPPING", Inches(0.5), Inches(0.12),
             Inches(10), Inches(0.4), font_size=11, color=GOLD, bold=True)
    add_text(sl, "Every criterion, satisfied",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=24, bold=True, color=WHITE)

    reqs = [
        ("Multi-agent architecture",   "10+ specialized agents with distinct responsibilities, roles and instruction sets"),
        ("Central orchestrator",       "WorkspaceOrchestrator classifies, decomposes into stages, delegates and aggregates"),
        ("Agent communication",        "Structured handoff objects passed between pipeline stages as shared_context"),
        ("Shared memory",              "SQLite-backed conversation history, memory items and artifacts shared across agents"),
        ("Tool use",                   "9 real callable tools; agents invoke them during task execution"),
        ("Planning & execution",       "Orchestrator builds a staged execution plan per request type"),
        ("Evaluation",                 "Reviewer agent assesses quality and surfaces weaknesses in final output"),
        ("Improvement loop",           "Reviewer feedback included in subsequent agent context, enabling revision"),
        ("RAG",                        "BM25 over 6 workspace knowledge docs + user uploads; top-3 chunks per agent call"),
        ("Human-in-the-loop",         "Approval gate on python_sandbox and web_search via tool permission flags"),
        ("Streaming UI",               "SSE event stream (/api/chat/stream) delivers token-by-token responses to browser"),
        ("Agent configurability",      "Agent Builder: custom persona, instructions, tools; full CRUD API"),
    ]
    for i, (req, detail) in enumerate(reqs):
        col = i % 2
        row = i // 2
        lx = 0.3 + col * 6.6
        ly = 1.42 + row * 1.18
        add_rect(sl, Inches(lx), Inches(ly), Inches(6.2), Inches(1.05),
                 RGBColor(0xE5,0xDE,0xCB))
        add_rect(sl, Inches(lx), Inches(ly), Inches(0.07), Inches(1.05), GREEN)
        add_text(sl, f"✅  {req}",
                 Inches(lx+0.18), Inches(ly+0.08), Inches(5.8), Inches(0.42),
                 font_size=12, bold=True, color=OCEAN)
        add_text(sl, detail,
                 Inches(lx+0.18), Inches(ly+0.52), Inches(5.8), Inches(0.46),
                 font_size=10, color=MUTED, wrap=True)

    add_text(sl, "09", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=MUTED)

def slide_10_techstack(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, DGREY)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "TECHNOLOGY STACK", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "Built on proven, production-grade foundations",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=22, bold=True, color=WHITE)

    # Backend column
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(5.75),
             RGBColor(0x09,0x1E,0x32))
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(0.07), SKY)
    add_text(sl, "BACKEND", Inches(0.4), Inches(1.44), Inches(5.7), Inches(0.42),
             font_size=12, bold=True, color=SKY)
    be_rows = [
        ("🐍", "Python 3.12 · FastAPI 0.165",        "Async REST API, Pydantic 2.14 validation"),
        ("🤖", "google-genai 3.6.1 (Python SDK)",     "Gemini 4/3.8/3.5/2.5 · HttpOptions timeout"),
        ("🗄️", "SQLite · concurrent.futures",         "Persistent storage · parallel ThreadPoolExecutor"),
        ("📡", "SSE Streaming",                        "/api/chat/stream — real-time token delivery"),
        ("🔍", "BM25 RAG Retriever",                   "6 workspace knowledge docs + file uploads"),
        ("⚙️", "9 Callable Tools",                    "Calculator, CSV, JSON, search, sandbox, artifacts…"),
    ]
    for i, (icon, name, desc) in enumerate(be_rows):
        ly = 1.95 + i * 0.84
        add_text(sl, icon, Inches(0.45), Inches(ly), Inches(0.45), Inches(0.4),
                 font_size=16, align=PP_ALIGN.CENTER)
        add_text(sl, name, Inches(0.95), Inches(ly), Inches(4.95), Inches(0.38),
                 font_size=12, bold=True, color=WHITE)
        add_text(sl, desc, Inches(0.95), Inches(ly+0.4), Inches(4.95), Inches(0.38),
                 font_size=10, color=RGBColor(0x88,0x88,0x99))

    # Frontend column
    add_rect(sl, Inches(6.5), Inches(1.4), Inches(6.5), Inches(5.75),
             RGBColor(0x09,0x1E,0x32))
    add_rect(sl, Inches(6.5), Inches(1.4), Inches(6.5), Inches(0.07), GOLD)
    add_text(sl, "FRONTEND  &  DEPLOYMENT", Inches(6.6), Inches(1.44), Inches(6.3), Inches(0.42),
             font_size=12, bold=True, color=GOLD)
    fe_rows = [
        ("⚛️", "React 18 · TypeScript 5.6 · Vite 6",   "Component architecture · fast HMR build"),
        ("🎨", "Tailwind CSS 3.4 · Framer Motion 11",   "Design system · scroll-linked animation"),
        ("🖋️", "EB Garamond · Inter · JetBrains Mono", "Editorial typography system"),
        ("🐳", "Docker  (multi-stage node→python)",      "Frontend dist embedded in Python image"),
        ("☁️", "Render  (render.yaml)",                  "One-click deployment, free tier, health check"),
        ("🔑", "GEMINI_API_KEY (env)",                   "Secret env var — RULES mode without key"),
    ]
    for i, (icon, name, desc) in enumerate(fe_rows):
        ly = 1.95 + i * 0.84
        add_text(sl, icon, Inches(6.6), Inches(ly), Inches(0.45), Inches(0.4),
                 font_size=16, align=PP_ALIGN.CENTER)
        add_text(sl, name, Inches(7.1), Inches(ly), Inches(5.65), Inches(0.38),
                 font_size=12, bold=True, color=WHITE)
        add_text(sl, desc, Inches(7.1), Inches(ly+0.4), Inches(5.65), Inches(0.38),
                 font_size=10, color=RGBColor(0x88,0x88,0x99))

    add_text(sl, "10", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_11_demo(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, MIDBLUE)
    add_rect(sl, 0, 0, SLIDE_W, Inches(1.3), OCEAN)
    add_text(sl, "DEMO  &  SETUP", Inches(0.5), Inches(0.12), Inches(6), Inches(0.4),
             font_size=11, color=GOLD, bold=True)
    add_text(sl, "Up and running in 60 seconds",
             Inches(0.5), Inches(0.48), Inches(11), Inches(0.75),
             font_name="Georgia", font_size=24, bold=True, color=WHITE)

    # Setup steps
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(5.75),
             RGBColor(0x0A,0x14,0x1E))
    add_rect(sl, Inches(0.3), Inches(1.4), Inches(5.9), Inches(0.07), GOLD)
    add_text(sl, "QUICK START", Inches(0.4), Inches(1.44), Inches(5.7), Inches(0.42),
             font_size=11, bold=True, color=GOLD)
    setup = [
        "git clone github.com/eklavyasinha/sentinel-antigravity",
        "cd sentinel-antigravity",
        "",
        "python -m venv .venv && source .venv/bin/activate",
        "pip install -r backend/requirements.txt",
        "npm --prefix frontend install",
        "npm --prefix frontend run build",
        "",
        "# RULES mode — no API key needed:",
        "./run.sh",
        "# → http://127.0.0.1:8000",
        "",
        "# HYBRID mode — live Gemini responses:",
        "GEMINI_API_KEY=your_key ./run.sh",
    ]
    add_para(sl, setup,
             Inches(0.45), Inches(1.9), Inches(5.65), Inches(5.1),
             font_name="Courier New", font_size=10,
             color=RGBColor(0xBB,0xDD,0xFF))

    # Demo prompts
    add_rect(sl, Inches(6.5), Inches(1.4), Inches(6.5), Inches(5.75),
             RGBColor(0x09,0x1E,0x32))
    add_rect(sl, Inches(6.5), Inches(1.4), Inches(6.5), Inches(0.07), SKY)
    add_text(sl, "TRY THESE PROMPTS", Inches(6.6), Inches(1.44), Inches(6.3), Inches(0.42),
             font_size=11, bold=True, color=LIGHTBLUE)

    prompts = [
        ("Research + Write",
         '"Research the latest advances in LLM reasoning and write a 500-word summary."',
         "→ Researcher + Writer + Reviewer (3 agents)"),
        ("Data Analysis",
         '"Analyse this CSV and give me statistical insights." [attach file]',
         "→ Data Analyst + CSV Analyzer tool"),
        ("Code Generation",
         '"Write Python code for a binary search tree with unit tests."',
         "→ Code Assistant + Python Sandbox"),
        ("Planning",
         '"Create a detailed 30-day product launch plan."',
         "→ Planner + Reviewer (saves artifact)"),
    ]
    for i, (ptype, prompt, route) in enumerate(prompts):
        ly = 1.95 + i * 1.32
        add_rect(sl, Inches(6.6), Inches(ly), Inches(6.1), Inches(1.2),
                 RGBColor(0x0A,0x1E,0x30))
        add_text(sl, f"💬  {ptype}",
                 Inches(6.7), Inches(ly+0.1), Inches(5.9), Inches(0.38),
                 font_size=12, bold=True, color=WHITE)
        add_text(sl, prompt,
                 Inches(6.7), Inches(ly+0.46), Inches(5.9), Inches(0.42),
                 font_size=10, italic=True, color=RGBColor(0xAA,0xCC,0xFF))
        add_text(sl, route,
                 Inches(6.7), Inches(ly+0.86), Inches(5.9), Inches(0.3),
                 font_size=10, color=GOLD)

    add_text(sl, "11", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

def slide_12_closing(prs):
    sl = prs.slides.add_slide(blank_layout(prs))
    set_bg(sl, OCEAN)
    add_rect(sl, 0, 0, SLIDE_W, Inches(0.6), RGBColor(0x2B,0x5E,0x92))
    add_rect(sl, 0, 0, Inches(0.1), SLIDE_H, GOLD)

    # Center wordmark
    add_text(sl, "Sentinel",
             Inches(0.5), Inches(1.1), Inches(12.3), Inches(2.4),
             font_name="Georgia", font_size=96, bold=True,
             color=WHITE, align=PP_ALIGN.CENTER)
    add_text(sl, "Where agents think, collaborate, and deliver.",
             Inches(0.5), Inches(3.4), Inches(12.3), Inches(0.7),
             font_size=22, italic=True, color=GOLD, align=PP_ALIGN.CENTER)

    # Divider
    add_rect(sl, Inches(4.5), Inches(4.2), Inches(4.3), Inches(0.04), GOLD)

    # Links
    add_rect(sl, Inches(1.5), Inches(4.5), Inches(4.5), Inches(0.9),
             RGBColor(0x0A,0x22,0x38))
    add_text(sl, "🌐  Live Demo",
             Inches(1.6), Inches(4.56), Inches(4.3), Inches(0.38),
             font_size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(sl, "sentinel-workspace.onrender.com",
             Inches(1.6), Inches(4.94), Inches(4.3), Inches(0.38),
             font_size=11, color=GOLD, align=PP_ALIGN.CENTER)

    add_rect(sl, Inches(7.3), Inches(4.5), Inches(4.5), Inches(0.9),
             RGBColor(0x0A,0x22,0x38))
    add_text(sl, "📦  Source Code",
             Inches(7.4), Inches(4.56), Inches(4.3), Inches(0.38),
             font_size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(sl, "github.com/eklavyasinha/sentinel-antigravity",
             Inches(7.4), Inches(4.94), Inches(4.3), Inches(0.38),
             font_size=11, color=GOLD, align=PP_ALIGN.CENTER)

    # Tag pills row
    tags = ["FastAPI", "React", "Gemini API", "BM25", "SQLite", "Docker", "Render"]
    total_w = len(tags) * 1.55
    start_x = (13.33 - total_w) / 2
    for i, tag in enumerate(tags):
        x = start_x + i * 1.55
        add_rect(sl, Inches(x), Inches(5.7), Inches(1.42), Inches(0.42),
                 RGBColor(0x0F,0x2D,0x4A))
        add_text(sl, tag, Inches(x+0.05), Inches(5.72), Inches(1.32), Inches(0.38),
                 font_size=10, color=GOLD, align=PP_ALIGN.CENTER)

    # PS10 label
    add_text(sl, "AgentVerse PS10 · 2026  ·  Multi-Agent AI Workspace",
             Inches(2.0), Inches(6.5), Inches(9.3), Inches(0.5),
             font_size=12, italic=True, color=RGBColor(0x88,0x88,0x99),
             align=PP_ALIGN.CENTER)

    add_text(sl, "12", Inches(12.8), Inches(7.1), Inches(0.5), Inches(0.35),
             font_size=10, color=RGBColor(0x44,0x44,0x55))

# ═════════════════════════════════════════════════════════════════════════════
def main():
    out = os.path.join(os.path.dirname(os.path.dirname(__file__)),
                       "SENTINEL_HACKATHON_DECK.pptx")
    prs = new_prs()
    slide_01_cover(prs)
    slide_02_problem(prs)
    slide_03_solution(prs)
    slide_04_architecture(prs)
    slide_05_agents(prs)
    slide_06_tools(prs)
    slide_07_workflow(prs)
    slide_08_features(prs)
    slide_09_requirements(prs)
    slide_10_techstack(prs)
    slide_11_demo(prs)
    slide_12_closing(prs)
    prs.save(out)
    print(f"✅  Saved {len(prs.slides)} slides → {out}")
    size = os.path.getsize(out)
    print(f"    File size: {size:,} bytes ({size/1024:.1f} KB)")

if __name__ == "__main__":
    main()
