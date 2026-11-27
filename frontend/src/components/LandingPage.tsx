import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowDown, ArrowRight, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EditorialChapter, RevealLine, ScrollProgressRule, SENTINEL_EASE } from '../motion/primitives';
import type { ExecutionMode } from '../types/sentinel';

interface LandingPageProps {
  executionMode: ExecutionMode;
  onEnterCommandCenter: () => void;
  onLaunchGuidedDemo: () => void;
}

const AGENT_CHAPTER_ITEMS = [
  {
    id: 'orchestrator',
    code: '01',
    name: 'Command Orchestrator',
    role: 'Dynamic Task DAG & Coordination',
    detail: 'Inspects shared blackboard state, dispatches parallel workers, and manages replanning loops without hardcoded sequences.',
    tools: ['get_simulation_state', 'update_simulation_state'],
  },
  {
    id: 'triage',
    code: '02',
    name: 'Incident Triage',
    role: 'Acuity & Vulnerability Ranking',
    detail: 'Orders open emergencies by life-safety acuity, senior care vulnerability, and deep-water isolation.',
    tools: ['get_incidents', 'retrieve_knowledge'],
  },
  {
    id: 'allocator',
    code: '03',
    name: 'Resource Allocator',
    role: 'Constraint-Aware Unit Matching',
    detail: 'Reserves scarce swiftwater boats and ALS trauma units while tracking cumulative shelter bed ceilings.',
    tools: ['allocate_resources', 'check_shelter_capacity'],
  },
  {
    id: 'routing',
    code: '04',
    name: 'Route & Logistics',
    role: 'Dijkstra Shortest-Path Engine',
    detail: 'Computes road vs. boat paths over Nova City’s 25-node graph and recalculates detours when spans collapse.',
    tools: ['calculate_route', 'calculate_alternative_route'],
  },
  {
    id: 'knowledge',
    code: '05',
    name: 'Knowledge & Comms',
    role: 'BM25 Retrieval & Grounded Briefs',
    detail: 'Queries 10 curated simulated SOP notes via BM25 scoring and separates retrieved citations from inference.',
    tools: ['retrieve_knowledge'],
  },
  {
    id: 'evaluator',
    code: '06',
    name: 'Evaluator / Critic',
    role: '100-Point Deterministic Auditor',
    detail: 'Rejects flawed greedy baselines, flags capacity overflows or route blocks, and validates revised proposals.',
    tools: ['evaluate_plan', 'compare_plan_versions'],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  executionMode,
  onEnterCommandCenter,
  onLaunchGuidedDemo,
}) => {
  const heroRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const mapParallaxY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 56]);
  const mapOpacity = useTransform(scrollYProgress, [0, 0.9], [1, reduce ? 1 : 0.35]);

  const [selectedAgentIdx, setSelectedAgentIdx] = useState(0);
  const [adaptationPhase, setAdaptationPhase] = useState<'before' | 'after'>('after');

  const activeAgent = AGENT_CHAPTER_ITEMS[selectedAgentIdx];

  return (
    <div className="min-h-screen bg-[#05080F] text-[#EAE8E3] sentinel-atmosphere selection:bg-sky-400/25">
      <ScrollProgressRule />

      {/* Minimal Architectural Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05080F]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 rounded-sm border border-sky-400/50 bg-sky-400/10 flex items-center justify-center font-mono text-[11px] font-bold text-sky-300">
              S
            </div>
            <span className="font-display font-semibold tracking-[0.14em] text-sm text-[#EAE8E3]">
              SENTINEL
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 ml-2 text-[11px] font-mono text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              SIMULATION • {executionMode}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs text-slate-400">
            <a href="#story-crisis" className="hover:text-[#EAE8E3] transition-colors">
              01 Crisis
            </a>
            <a href="#story-intelligence" className="hover:text-[#EAE8E3] transition-colors">
              02 Agents
            </a>
            <a href="#story-adaptation" className="hover:text-[#EAE8E3] transition-colors">
              03 Adaptation
            </a>
            <a href="#story-governance" className="hover:text-[#EAE8E3] transition-colors">
              04 Governance
            </a>
          </nav>

          <button
            type="button"
            onClick={onEnterCommandCenter}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-sm border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-[#EAE8E3] transition"
          >
            Command Center
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* HERO CHAPTER */}
      <section ref={heroRef} className="relative min-h-[88vh] flex items-center border-b border-white/[0.06] overflow-hidden">
        <div className="max-w-6xl mx-auto w-full px-6 py-16 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-7 relative z-10">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, ease: SENTINEL_EASE }}
              className="inline-flex items-center gap-2.5 text-[11px] font-mono tracking-[0.16em] uppercase text-sky-300/90"
            >
              <span className="w-6 h-px bg-sky-400/60" />
              Nova City River Surge Simulation
            </motion.div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-[4.25rem] font-semibold leading-[1.03] tracking-[-0.03em] text-[#EAE8E3]">
              <RevealLine delay={0.05}>When crisis strikes,</RevealLine>
              <RevealLine delay={0.16}>
                intelligence must <span className="text-sky-400">act.</span>
              </RevealLine>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.28, ease: SENTINEL_EASE }}
              className="text-base sm:text-lg text-slate-300/90 leading-relaxed max-w-lg"
            >
              Six autonomous agents turn fragmented flood telemetry into Dijkstra-verified routes, constraint-checked allocations, and human-authorized action.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.38, ease: SENTINEL_EASE }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={onLaunchGuidedDemo}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-sm bg-[#EAE8E3] hover:bg-white text-[#05080F] font-semibold text-sm transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Launch Guided Simulation
              </button>
              <a
                href="#story-crisis"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-sm border border-white/15 hover:border-white/30 text-sm text-slate-200 transition"
              >
                Explore How It Works
                <ArrowDown className="w-3.5 h-3.5" />
              </a>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.52 }}
              className="pt-4 border-t border-white/[0.08] grid grid-cols-3 gap-6 max-w-md font-mono"
            >
              <div>
                <div className="text-lg font-semibold text-[#EAE8E3]">6</div>
                <div className="text-[10px] tracking-wider uppercase text-slate-400">Specialized Agents</div>
              </div>
              <div>
                <div className="text-lg font-semibold text-[#EAE8E3]">25 / 45</div>
                <div className="text-[10px] tracking-wider uppercase text-slate-400">Nodes / Segments</div>
              </div>
              <div>
                <div className="text-lg font-semibold text-sky-400">100-pt</div>
                <div className="text-[10px] tracking-wider uppercase text-slate-400">Rubric Validator</div>
              </div>
            </motion.div>
          </div>

          {/* Layered Architectural City Vista */}
          <motion.div
            style={{ y: mapParallaxY, opacity: mapOpacity }}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.18, ease: SENTINEL_EASE }}
            className="lg:col-span-6"
          >
            <div className="relative rounded-sm border border-white/[0.1] bg-[#080D18] p-3">
              <div className="flex items-center justify-between px-2 pb-2.5 border-b border-white/[0.06] text-[10px] font-mono text-slate-400 tracking-wider">
                <span className="text-sky-300">NOVA CITY OPERATIONAL TOPOLOGY</span>
                <span>BRIDGES B1 &amp; B3 • BM25 SOP GROUNDED</span>
              </div>

              <svg viewBox="0 0 560 360" className="w-full h-auto mt-2 bg-[#050912] rounded-sm">
                <defs>
                  <pattern id="hero-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="560" height="360" fill="url(#hero-grid)" />

                {/* District Outlines */}
                <rect x="20" y="24" width="145" height="312" fill="none" stroke="rgba(148,163,184,0.09)" strokeDasharray="3 4" />
                <rect x="178" y="24" width="140" height="312" fill="none" stroke="rgba(148,163,184,0.09)" strokeDasharray="3 4" />
                <rect x="352" y="24" width="188" height="312" fill="none" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
                <text x="30" y="42" className="fill-slate-500 text-[8.5px] font-mono tracking-widest">D3 HIGHLAND</text>
                <text x="188" y="42" className="fill-slate-500 text-[8.5px] font-mono tracking-widest">D2 MIDTOWN</text>
                <text x="362" y="42" className="fill-slate-500 text-[8.5px] font-mono tracking-widest">D1 HARBOR WARD</text>

                {/* Nova River */}
                <path d="M 335 12 C 346 110, 326 205, 336 350" fill="none" stroke="#0B324F" strokeWidth="24" />
                <path
                  d="M 335 12 C 346 110, 326 205, 336 350"
                  fill="none"
                  stroke="#38BDF8"
                  strokeOpacity="0.28"
                  strokeWidth="1.5"
                  className="animate-route-flow"
                />

                {/* Flood Basins */}
                <polygon
                  points="382,200 525,205 520,315 370,310"
                  fill="rgba(14,165,233,0.11)"
                  stroke="rgba(56,189,248,0.32)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />

                {/* Road Network */}
                <g stroke="#1E2C42" strokeWidth="1.6">
                  <line x1="88" y1="88" x2="225" y2="88" />
                  <line x1="88" y1="88" x2="88" y2="215" />
                  <line x1="88" y1="215" x2="225" y2="185" />
                  <line x1="225" y1="88" x2="225" y2="185" />
                  <line x1="225" y1="88" x2="305" y2="82" />
                  <line x1="225" y1="185" x2="305" y2="182" />
                  <line x1="368" y1="86" x2="455" y2="132" />
                  <line x1="368" y1="182" x2="455" y2="195" />
                  <line x1="455" y1="132" x2="455" y2="195" />
                  <line x1="280" y1="275" x2="405" y2="285" stroke="#0284C7" strokeDasharray="4 4" />
                </g>

                {/* Bridges */}
                <line x1="305" y1="82" x2="368" y2="86" stroke="#38BDF8" strokeWidth="3.5" />
                <line x1="305" y1="182" x2="368" y2="182" stroke="#EF4444" strokeWidth="3.5" strokeDasharray="4 4" />

                {/* Ghost Route over B3 vs Active Detour over B1 */}
                <path
                  d="M 225 185 L 305 182 L 368 182 L 455 195"
                  fill="none"
                  stroke="#F59E0B"
                  strokeOpacity="0.45"
                  strokeWidth="2.2"
                  strokeDasharray="5 5"
                />
                <path
                  d="M 225 185 L 225 88 L 305 82 L 368 86 L 455 132 L 455 195"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.6"
                  className="animate-route-flow"
                />
                <path
                  d="M 280 275 L 405 285"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.4"
                  className="animate-route-flow"
                />

                {/* Bridge Badges */}
                <rect x="320" y="73" width="30" height="16" rx="2" fill="#091322" stroke="#38BDF8" strokeWidth="1" />
                <text x="335" y="84" textAnchor="middle" className="fill-sky-300 text-[9px] font-mono font-bold">B1</text>

                <rect x="316" y="174" width="38" height="16" rx="2" fill="#320A0E" stroke="#EF4444" strokeWidth="1" />
                <text x="335" y="185" textAnchor="middle" className="fill-red-300 text-[8.5px] font-mono font-bold">B3 ✕</text>

                {/* Key Nodes */}
                {[
                  { x: 88, y: 88, label: 'Summit', c: '#10B981', pulse: false },
                  { x: 225, y: 88, label: 'Nova Gen', c: '#EAE8E3', pulse: false },
                  { x: 225, y: 185, label: 'Civic Depot', c: '#38BDF8', pulse: false },
                  { x: 455, y: 132, label: 'Riverside', c: '#F59E0B', pulse: false },
                  { x: 455, y: 195, label: 'St. Jude Care', c: '#EF4444', pulse: true },
                  { x: 405, y: 285, label: 'South Quay', c: '#EF4444', pulse: true },
                ].map((n) => (
                  <g key={n.label} transform={`translate(${n.x}, ${n.y})`}>
                    {n.pulse && (
                      <circle r="13" fill="none" stroke="#EF4444" strokeWidth="1.2" className="animate-ping-slow" />
                    )}
                    <circle r="5" fill={n.c} stroke="#05080F" strokeWidth="1.5" />
                    <text y="16" textAnchor="middle" className="fill-slate-300 text-[8.5px] font-mono">
                      {n.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </motion.div>
        </div>
      </section>

      {/* CHAPTER 01 — THE CRISIS */}
      <EditorialChapter id="story-crisis" className="py-24 sm:py-28 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="text-[11px] font-mono tracking-[0.16em] uppercase text-amber-400">
              01 / The Crisis Problem
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#EAE8E3] leading-tight">
              Naive greedy planning collapses under scarcity.
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              In Nova City’s flood scenario, processing incidents one-by-one by nearest distance silently breaks down. Our deterministic Evaluator catches three real constraint violations before any dispatch occurs.
            </p>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
            <div className="p-6 rounded-sm border border-red-500/25 bg-[#0A0E18] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-red-300">Baseline Greedy (v1)</span>
                <span className="font-mono text-lg font-bold text-red-400">61.7 / 100</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
                <li className="border-l-2 border-red-500/60 pl-3">
                  <strong className="text-white">Critical INC-07 Uncovered:</strong> Swiftwater boats were consumed on road-accessible medium calls.
                </li>
                <li className="border-l-2 border-red-500/60 pl-3">
                  <strong className="text-white">Shelter Overflow:</strong> Riverside Shelter pushed to 109 / 90 beds (+19 over capacity).
                </li>
                <li className="border-l-2 border-amber-500/60 pl-3">
                  <strong className="text-white">Priority Inversion:</strong> Closest ALS ambulance routed to a low-acuity sprain instead of St. Jude cardiac surge.
                </li>
              </ul>
            </div>

            <div className="p-6 rounded-sm border border-emerald-500/30 bg-[#08121B] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">Constraint-Aware (v2)</span>
                <span className="font-mono text-lg font-bold text-emerald-400">100.0 / 100</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
                <li className="border-l-2 border-emerald-500/60 pl-3">
                  <strong className="text-white">9 / 9 Incidents Covered:</strong> Boats reserved for submerged South Quay Marsh via floodway E-SF1.
                </li>
                <li className="border-l-2 border-emerald-500/60 pl-3">
                  <strong className="text-white">Cumulative Bed Accounting:</strong> Evacuees balanced across Riverside, Docklands, and Metro shelters.
                </li>
                <li className="border-l-2 border-emerald-500/60 pl-3">
                  <strong className="text-white">Acuity First:</strong> ALS trauma unit dispatched directly across Bridge B3 to critical senior care.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </EditorialChapter>

      {/* CHAPTER 02 — THE SIX AGENTS */}
      <EditorialChapter id="story-intelligence" className="py-24 sm:py-28 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 space-y-10">
          <div className="max-w-2xl space-y-3">
            <div className="text-[11px] font-mono tracking-[0.16em] uppercase text-sky-400">
              02 / Coordinated Intelligence
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#EAE8E3]">
              Six specialized agents. One shared blackboard.
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Select any agent to inspect its exact tools and responsibilities inside Sentinel’s orchestrated workflow.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {AGENT_CHAPTER_ITEMS.map((agent, idx) => {
                const active = idx === selectedAgentIdx;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => setSelectedAgentIdx(idx)}
                    className={`w-full text-left py-3.5 px-3 flex items-center justify-between transition ${
                      active ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span className={`font-mono text-xs ${active ? 'text-sky-400' : 'text-slate-500'}`}>
                        {agent.code}
                      </span>
                      <div>
                        <div className={`text-sm font-medium ${active ? 'text-white' : 'text-slate-300'}`}>
                          {agent.name}
                        </div>
                        <div className="text-[11px] text-slate-500">{agent.role}</div>
                      </div>
                    </div>
                    <ArrowRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        active ? 'text-sky-400 translate-x-0.5' : 'text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 p-7 rounded-sm border border-white/[0.1] bg-[#090E1A] space-y-5 min-h-[260px] flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-sky-400 uppercase tracking-widest">
                    AGENT {activeAgent.code} • {activeAgent.role}
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-sm bg-sky-400/10 text-sky-300 border border-sky-400/25">
                    STRUCTURED MESSAGING
                  </span>
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#EAE8E3]">{activeAgent.name}</h3>
                <p className="text-slate-300 text-sm leading-relaxed">{activeAgent.detail}</p>
              </div>

              <div className="pt-4 border-t border-white/[0.07] space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  Validated Deterministic Tools
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeAgent.tools.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 text-xs font-mono rounded-sm bg-[#0E1626] border border-white/[0.08] text-emerald-300"
                    >
                      {t}()
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </EditorialChapter>

      {/* CHAPTER 03 — THE ADAPTATION */}
      <EditorialChapter id="story-adaptation" className="py-24 sm:py-28 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="text-[11px] font-mono tracking-[0.16em] uppercase text-crimsonalert">
              03 / Mid-Crisis Adaptation
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#EAE8E3] leading-tight">
              When Bridge B3 collapses, unaffected missions stay active.
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Injecting a natural-language escalation invalidates only the routes and shelters impacted by Bridge B3 closure and Riverside capacity—never wiping valid assignments.
            </p>

            <div className="inline-flex border border-white/[0.12] rounded-sm p-1 bg-[#090F1B]">
              <button
                type="button"
                onClick={() => setAdaptationPhase('before')}
                className={`px-3.5 py-1.5 text-xs font-mono rounded-sm transition ${
                  adaptationPhase === 'before' ? 'bg-[#EAE8E3] text-[#05080F] font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Plan v2 (B3 Open)
              </button>
              <button
                type="button"
                onClick={() => setAdaptationPhase('after')}
                className={`px-3.5 py-1.5 text-xs font-mono rounded-sm transition ${
                  adaptationPhase === 'after' ? 'bg-sky-400 text-[#05080F] font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Plan v3 (B3 Blocked)
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 p-6 rounded-sm border border-white/[0.1] bg-[#080E1A] space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <span className="text-slate-400">
                {adaptationPhase === 'before' ? 'ACTIVE DISPATCH • PLAN v2' : 'ADAPTIVE REPLAN • PLAN v3 (PROPOSED)'}
              </span>
              <span className={adaptationPhase === 'before' ? 'text-emerald-400' : 'text-sky-400'}>
                {adaptationPhase === 'before' ? 'B3 OPEN (COST 3)' : 'B3 BLOCKED • 4 PRESERVED ACTIVE'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex justify-between py-2 border-b border-white/[0.05]">
                <span className="text-slate-300">INC-08 St. Jude Cardiac</span>
                <span className="text-sky-300">
                  {adaptationPhase === 'before' ? 'U-AMB-1 via B3 (cost 10)' : 'U-AMB-1 detoured via B1 (cost 17)'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/[0.05]">
                <span className="text-slate-300">INC-03 Harbor View Evac</span>
                <span className={adaptationPhase === 'before' ? 'text-sky-300' : 'text-amber-300'}>
                  {adaptationPhase === 'before' ? 'U-EVAC-1 via B3 (cost 6)' : 'Reallocated → U-EVAC-3 Harbor (cost 8)'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/[0.05]">
                <span className="text-slate-300">INC-04 Assisted Living</span>
                <span className={adaptationPhase === 'before' ? 'text-sky-300' : 'text-emerald-300'}>
                  {adaptationPhase === 'before' ? 'Shelter → SH-RIVERSIDE' : 'Diverted → SH-DOCKLANDS'}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-300">INC-07 South Quay Boat</span>
                <span className="text-emerald-400">U-BOAT-2 • Unchanged (ACTIVE)</span>
              </div>
            </div>
          </div>
        </div>
      </EditorialChapter>

      {/* CHAPTER 04 — HUMAN GOVERNANCE & LAUNCH */}
      <EditorialChapter id="story-governance" className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-6 text-center space-y-6">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono tracking-[0.16em] uppercase text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            04 / Human Authority
          </div>
          <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-[#EAE8E3]">
            Autonomous reasoning. Explicit human command.
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">
            Every generated and revised plan pauses in <code className="text-sky-300 font-mono">PROPOSED</code> status behind a deterministic human approval gate before simulated execution runs.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={onLaunchGuidedDemo}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-sm bg-[#EAE8E3] hover:bg-white text-[#05080F] font-semibold text-sm transition"
            >
              <Play className="w-4 h-4 fill-current" />
              Run Full Guided Demo
            </button>
            <button
              type="button"
              onClick={onEnterCommandCenter}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-sm border border-white/15 hover:border-white/30 text-sm text-[#EAE8E3] transition"
            >
              Enter Command Center
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </EditorialChapter>

      {/* Clean Disclosure Footer */}
      <footer className="border-t border-white/[0.07] py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400/80" />
            Simulation Prototype Only: Nova City, incidents, units, shelters, and BM25 reference notes are fictional.
          </span>
          <span className="font-mono">FastAPI • React • TypeScript • Framer Motion</span>
        </div>
      </footer>
    </div>
  );
};
