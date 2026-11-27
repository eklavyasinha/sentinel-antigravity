import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import { EditorialReveal, SENTINEL_EASE } from '../motion/primitives';
import { HeroAtmosphere } from './HeroAtmosphere';
import { StoryTimeline } from './StoryTimeline';
import type { ExecutionMode } from '../types/sentinel';

interface LandingPageProps {
  executionMode: ExecutionMode;
  onEnterCommandCenter: () => void;
  onLaunchGuidedDemo: () => void;
}

const CAPABILITY_TABS = [
  {
    id: 'triage',
    label: 'Triage',
    desc: 'Orders 9 multi-district flood incidents by life-safety acuity, vulnerability, and deep-water isolation—preventing low-priority calls from starving critical rescues.',
    badge: 'AGENT 02 • INCIDENT TRIAGE',
    highlight: 'INC-07 South Quay Submerged Ward (Priority 98) & INC-08 St. Jude Senior Care (Priority 95)',
    routeLabel: 'Strict Criticality Queue',
  },
  {
    id: 'allocate',
    label: 'Allocate',
    desc: 'Matches 13 simulated units without double-booking, reserving scarce swiftwater boats and ALS ambulances while tracking cumulative shelter bed ceilings.',
    badge: 'AGENT 03 • RESOURCE ALLOCATOR',
    highlight: 'Zero double-booking • Riverside Shelter held below 90-bed ceiling via Docklands & Metro routing',
    routeLabel: 'Constraint-Aware Match',
  },
  {
    id: 'route',
    label: 'Route',
    desc: 'Computes Dijkstra shortest paths across Nova City’s 25-node graph, honoring road vs. boat-only floodways and recalculating detours when spans collapse.',
    badge: 'AGENT 04 • ROUTE & LOGISTICS',
    highlight: 'Bridge B3 closure shifts Midtown ambulances to North Causeway B1 & Harbor-side U-EVAC-3',
    routeLabel: 'Dijkstra Graph Engine',
  },
  {
    id: 'retrieve',
    label: 'Retrieve',
    desc: 'Queries 10 curated operational reference notes via BM25 lexical scoring, attributing exact chunk citations and separating evidence from inference.',
    badge: 'AGENT 05 • BM25 KNOWLEDGE & COMMS',
    highlight: 'Grounded citations from DOC-01..DOC-10 (SIMULATED_REFERENCE_NOTE corpus)',
    routeLabel: 'BM25 Lexical RAG',
  },
  {
    id: 'critique',
    label: 'Critique',
    desc: 'Audits every proposed plan against a deterministic 100-point rubric—rejecting baseline flaws before any unit dispatches and verifying adapted revisions.',
    badge: 'AGENT 06 • EVALUATOR / CRITIC',
    highlight: 'Catches Baseline v1 flaws (61.7/100 NEEDS_REVISION) → triggers Plan v2 (100.0/100)',
    routeLabel: '100-Point Rubric Audit',
  },
  {
    id: 'approve',
    label: 'Approve',
    desc: 'Locks every proposed or event-revised plan in PROPOSED status until an authorized human operator signs off on simulated dispatch.',
    badge: 'GOVERNANCE • HUMAN COMMAND GATE',
    highlight: 'Execution strictly blocked (403) until operator authorizes latest PROPOSED plan',
    routeLabel: 'Human-in-the-Loop Gate',
  },
];

const SIMULATOR_EVENTS: Record<
  string,
  {
    label: string;
    trigger: string;
    impact: string;
    adaptation: string;
    preserved: string;
    scoreText: string;
  }
> = {
  b3: {
    label: 'Bridge B3 becomes blocked by flood scour',
    trigger: 'Central River Bridge B3 (N14 ↔ N18) marked BLOCKED',
    impact: 'Invalidates Midtown→Harbor assignments crossing B3 (U-AMB-1, U-HAZMAT-1, U-EVAC-1).',
    adaptation: 'Detours ALS & Hazmat over North Bridge B1; reallocates INC-03 to Harbor-side U-EVAC-3.',
    preserved: '4 unaffected ACTIVE assignments remain locked without disruption.',
    scoreText: 'Plan v3 • 100.0/100 PROPOSED',
  },
  riverside: {
    label: 'Riverside Shelter reaches 90/90 capacity',
    trigger: 'SH-RIVERSIDE (N19) transitions to FULL (0 beds open)',
    impact: 'Invalidates assisted-living evacuation INC-04 targeting Riverside.',
    adaptation: 'Diverts 12 evacuees to Docklands Shelter (N24) with verified capacity.',
    preserved: 'All non-Riverside assignments remain ACTIVE.',
    scoreText: 'Plan v3 • 100.0/100 PROPOSED',
  },
  boat: {
    label: 'Swiftwater Boat U-BOAT-1 goes offline',
    trigger: 'U-BOAT-1 (N21) status transitions to UNAVAILABLE',
    impact: 'Frees Eastside Road Extraction INC-01 for reassignment.',
    adaptation: 'Reallocates INC-01 to Harbor High-Clearance Van U-EVAC-3 while keeping U-BOAT-2 on critical INC-07.',
    preserved: 'Critical water rescue INC-07 unaffected.',
    scoreText: 'Plan v3 • 100.0/100 PROPOSED',
  },
  surge: {
    label: 'Secondary flood surge incident at Eastside Basin',
    trigger: 'New critical water_rescue INC-10 injected at N22',
    impact: 'Re-invokes Triage + Allocator + Routing for newly stranded residents.',
    adaptation: 'Dispatches available swiftwater capacity while preserving active allocations.',
    preserved: 'Existing ACTIVE units remain on mission.',
    scoreText: 'Plan v3 • PROPOSED (Awaiting Approval)',
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  executionMode,
  onEnterCommandCenter,
  onLaunchGuidedDemo,
}) => {
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const [activeCapIdx, setActiveCapIdx] = useState(0);
  const [simKey, setSimKey] = useState<'b3' | 'riverside' | 'boat' | 'surge'>('b3');
  const [timelineFocus, setTimelineFocus] = useState<'v1' | 'v2'>('v1');

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const docH = document.documentElement.scrollHeight;
      const nearHero = y < 560;
      const nearFooter = y + window.innerHeight > docH - 680;
      setShowStickyCta(!nearHero && !nearFooter);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const activeCap = CAPABILITY_TABS[activeCapIdx];
  const activeSim = SIMULATOR_EVENTS[simKey];

  return (
    <div className="min-h-screen bg-[#F4EFE4] text-[#1C1A17]">
      {/* Reference-Inspired Sticky Top Bar (Hidden on Hero & Mobile <=760px, slides in mid-scroll) */}
      <div
        className={`hidden md:block fixed top-0 left-0 right-0 z-50 transition-transform duration-300 ease-out ${
          showStickyCta ? 'translate-y-0' : '-translate-y-full pointer-events-none'
        }`}
        style={{
          background: 'rgba(8, 10, 12, 0.92)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <div className="max-w-[1100px] mx-auto px-6 h-[63px] grid grid-cols-[1fr_auto_1fr] items-center gap-5">
          <div className="flex items-center gap-3">
            <span className="font-serif text-xl tracking-tight text-white">Sentinel</span>
            <span className="text-[11px] font-mono text-slate-400">Nova City • {executionMode}</span>
          </div>
          <div className="text-xs text-slate-300 font-sans tracking-wide">
            Autonomous Multi-Agent Crisis Coordination
          </div>
          <div className="flex justify-end items-center gap-2.5">
            <button
              type="button"
              onClick={onEnterCommandCenter}
              className="px-4 h-[38px] rounded-full text-[13px] font-medium text-slate-200 hover:text-white transition"
            >
              Command Center
            </button>
            <button
              type="button"
              onClick={onLaunchGuidedDemo}
              className="px-[22px] h-[38px] rounded-full bg-[#FA0E1C] hover:bg-[#D90B17] text-white text-[13px] font-semibold transition"
            >
              Launch Demo
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 1 — FULL-VIEWPORT ATMOSPHERIC HERO (Exact Composition + Living Multi-Layer Animation) */}
      <section
        ref={heroRef}
        className="relative min-h-[100svh] flex flex-col justify-between overflow-hidden text-white"
        style={{
          background: 'linear-gradient(180deg, #2B5E92 0%, #194572 44%, #0B335B 74%, #00254D 100%)',
        }}
      >
        <HeroAtmosphere heroRef={heroRef} />

        {/* Top Spacer */}
        <div className="pt-8 px-6 text-center relative z-10">
          <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#EAF4FB]/70">
            Nova City • Multi-Agent Flood Response Simulation
          </span>
        </div>

        {/* Center Hero Wordmark + Tagline + Red Pill CTA (Preserved Unchanged) */}
        <div className="relative z-10 max-w-5xl mx-auto px-6 flex flex-col items-center text-center pb-16 sm:pb-20">
          <motion.div
            initial={reduce ? undefined : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: SENTINEL_EASE }}
            className="relative inline-block mb-6"
          >
            <h1 className="font-sans font-bold tracking-[-0.045em] text-[clamp(56px,13vw,168px)] leading-[0.88] text-white select-none drop-shadow-[0_8px_30px_rgba(0,0,0,0.22)]">
              SENTINEL
            </h1>
            <span
              className="absolute -bottom-3 right-1 sm:right-2 px-[9px] pt-[5px] pb-[4px] rounded-[5px] bg-[#FA0E1C] text-white font-sans font-bold text-[11px] leading-none tracking-[0.06em] uppercase"
              style={{ boxShadow: '0 4px 12px rgba(190, 10, 20, 0.35)' }}
            >
              SIMULATION • {executionMode}
            </span>
          </motion.div>

          <motion.p
            initial={reduce ? undefined : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.14, ease: SENTINEL_EASE }}
            className="font-serif font-normal text-[clamp(24px,2.8vw,38px)] leading-[1.15] tracking-[-0.02em] text-white max-w-2xl mt-4"
            style={{ textShadow: '0 2px 20px rgba(0, 0, 0, 0.3)' }}
          >
            When crisis strikes, intelligence must act.
          </motion.p>

          <motion.div
            initial={reduce ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.28, ease: SENTINEL_EASE }}
            className="mt-9 flex flex-col items-center gap-4"
          >
            <button
              type="button"
              onClick={onLaunchGuidedDemo}
              className="inline-flex items-center gap-2.5 px-[34px] py-[18px] rounded-full bg-[#FA0E1C] hover:bg-[#E00C18] hover:scale-[1.04] active:scale-[0.99] text-white font-sans font-semibold text-[15px] transition-all duration-200"
              style={{ boxShadow: '0 4px 24px rgba(0, 0, 0, 0.22)' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Launch Guided Simulation
            </button>

            <div className="flex items-center gap-3 text-[13px] text-[#EAF4FB]/80 font-sans">
              <button
                type="button"
                onClick={onEnterCommandCenter}
                className="hover:text-white underline-offset-4 hover:underline transition"
              >
                Open Command Center
              </button>
              <span className="opacity-40">·</span>
              <a href="#intro-abyss" className="hover:text-white transition">
                How Sentinel works ↓
              </a>
            </div>
          </motion.div>
        </div>

        <div className="h-4" />
      </section>

      {/* SECTION 2 — SEAMLESS DEEP-OCEAN INTRO (#00254D → #05192C → #01070E) */}
      <section
        id="intro-abyss"
        className="relative text-[#EAF4FB] pt-[140px] sm:pt-[180px] pb-[130px] px-6"
        style={{
          background: 'linear-gradient(180deg, #00254D 0%, #05192C 58%, #01070E 100%)',
        }}
      >
        <div className="max-w-5xl mx-auto text-center space-y-10">
          <EditorialReveal>
            <h2 className="font-serif font-normal text-[clamp(48px,9.5vw,136px)] leading-[1.02] tracking-[-0.04em] text-[#EAF4FB]">
              A city in flood
              <br />
              demands coordinated
              <br />
              intelligence<span className="text-[#FA0E1C]">.</span>
            </h2>
          </EditorialReveal>

          <EditorialReveal delay={0.12}>
            <p className="mx-auto max-w-[600px] text-[17px] leading-[1.6] text-[#EAF4FB]/75 font-sans">
              Bridges collapse, shelters overflow, and swiftwater boats run scarce. A single prompt cannot route around severed spans, audit its own mistakes, and enforce shelter ceilings{' '}
              <span className="text-[#FA0E1C] font-medium">simultaneously.</span>
            </p>
          </EditorialReveal>

          <EditorialReveal delay={0.2}>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-mono tracking-[0.12em] uppercase text-[#EAF4FB]/55">
              <span>25-Node City Graph</span>
              <span>•</span>
              <span>Dijkstra Detour Engine</span>
              <span>•</span>
              <span>BM25 Grounded SOPs</span>
              <span>•</span>
              <span>100-Pt Deterministic Audit</span>
            </div>
          </EditorialReveal>

          <EditorialReveal delay={0.26}>
            <button
              type="button"
              onClick={onEnterCommandCenter}
              className="inline-flex items-center gap-2 px-[36px] py-[18px] rounded-full bg-[#FA0E1C] hover:bg-[#E00C18] hover:scale-[1.03] text-white font-sans font-semibold text-[15px] transition-all"
            >
              Enter Command Center
              <ArrowRight className="w-4 h-4" />
            </button>
          </EditorialReveal>
        </div>
      </section>

      {/* SECTION 3 — WARM CREAM PAPER SHEET RISING OVER THE DEEP WATER (#F4EFE4, rounded-t-[30px]) */}
      <div className="relative bg-[#01070E]">
        <div className="bg-[#F4EFE4] text-[#1C1A17] rounded-t-[30px] pb-20">
          {/* 3A: REBUILT FULL-HEIGHT SCROLL-DRIVEN STORY LINE */}
          <StoryTimeline
            timelineFocus={timelineFocus}
            onChangeTimelineFocus={setTimelineFocus}
          />

          {/* 3B: INTERACTIVE CAPABILITY PILLS + FRAMED DEEP-NAVY SHOWCASE */}
          <section className="max-w-5xl mx-auto px-6 py-20 text-center space-y-8">
            <EditorialReveal>
              <h2 className="font-serif font-normal text-[clamp(48px,9vw,130px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17]">
                A system built for
                <br />
                shifting realities<span className="text-[#FA0E1C]">.</span>
              </h2>
            </EditorialReveal>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {CAPABILITY_TABS.map((cap, idx) => {
                const active = idx === activeCapIdx;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => setActiveCapIdx(idx)}
                    className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                      active
                        ? 'border-[#FA0E1C] bg-[#FA0E1C]/15 text-[#B8000C] font-semibold'
                        : 'border-black/10 bg-[#FBF8F1] hover:bg-[#EFE9DB] text-[#46423A]'
                    }`}
                  >
                    {cap.label}
                  </button>
                );
              })}
            </div>

            <p className="mx-auto max-w-[600px] min-h-[64px] text-[17px] leading-[1.6] text-[#46423A]">
              {activeCap.desc}
            </p>

            <div className="mx-auto max-w-4xl rounded-[26px] bg-[#05192C] border border-black/15 p-5 sm:p-7 text-left text-[#EAF4FB] shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10 font-mono text-[11px]">
                <span className="text-[#FA0E1C] font-semibold tracking-wider">{activeCap.badge}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[#EAF4FB]">{activeCap.routeLabel}</span>
              </div>
              <div className="py-6 grid md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-7 space-y-3">
                  <div className="font-serif text-3xl sm:text-4xl text-white leading-tight">
                    {activeCap.label} Engine
                  </div>
                  <p className="text-sm text-[#EAF4FB]/80 leading-relaxed">{activeCap.highlight}</p>
                </div>
                <div className="md:col-span-5 bg-[#01070E]/60 rounded-[16px] p-4 border border-white/10 font-mono text-xs space-y-2">
                  <div className="text-[#EAF4FB]/50 uppercase text-[10px]">Verified Execution Contract</div>
                  <div className="text-sky-300">→ Deterministic graph &amp; capacity math</div>
                  <div className="text-emerald-300">→ Structured AgentMessage trace</div>
                  <div className="text-amber-300">→ Mode: {executionMode} (Zero API Key Ready)</div>
                </div>
              </div>
            </div>
          </section>

          {/* 3C: INTERACTIVE CRISIS BRANCHING SIMULATOR */}
          <section className="max-w-5xl mx-auto px-6 py-24 space-y-10">
            <div className="text-center space-y-4">
              <EditorialReveal>
                <h2 className="font-serif font-normal text-[clamp(46px,8.5vw,124px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17]">
                  Events strike.
                  <br />
                  Plans adapt<span className="text-[#FA0E1C]">.</span>
                </h2>
              </EditorialReveal>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FA0E1C] text-white text-[11px] font-bold tracking-[0.1em] uppercase">
                Interactive Preview
              </div>
            </div>

            <div className="grid md:grid-cols-[290px_1fr] gap-8 items-start">
              <div className="space-y-2.5">
                <div className="text-xs font-mono uppercase tracking-wider text-[#6F6A5E] pb-1">
                  Inject a Disruption
                </div>
                {(Object.keys(SIMULATOR_EVENTS) as ('b3' | 'riverside' | 'boat' | 'surge')[]).map((k) => {
                  const active = simKey === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSimKey(k)}
                      className={`w-full text-left px-4 py-3 rounded-[16px] text-sm border transition ${
                        active
                          ? 'bg-[#FA0E1C]/10 border-[#FA0E1C] text-[#B8000C] font-semibold'
                          : 'bg-[#FBF8F1] border-black/[0.08] hover:bg-[#EFE9DB] text-[#1C1A17]'
                      }`}
                    >
                      {SIMULATOR_EVENTS[k].label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSimKey('b3')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#6F6A5E] hover:text-[#1C1A17] pt-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset preview
                </button>
              </div>

              <div className="p-6 sm:p-8 rounded-[24px] bg-[#FBF8F1] border border-black/[0.08] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/[0.08]">
                  <span className="font-mono text-xs uppercase text-[#FA0E1C] font-semibold">
                    {activeSim.trigger}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#1C1A17] text-white font-mono text-[11px]">
                    {activeSim.scoreText}
                  </span>
                </div>

                <div className="grid sm:grid-cols-3 gap-4 text-sm">
                  <div className="p-4 rounded-[16px] bg-[#F4EFE4] border border-black/[0.06] space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-[#B8000C] font-bold">1. Impact Analysis</div>
                    <div className="text-[#1C1A17] leading-snug">{activeSim.impact}</div>
                  </div>
                  <div className="p-4 rounded-[16px] bg-[#F4EFE4] border border-black/[0.06] space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-[#00254D] font-bold">2. Agent Replan</div>
                    <div className="text-[#1C1A17] leading-snug">{activeSim.adaptation}</div>
                  </div>
                  <div className="p-4 rounded-[16px] bg-[#F4EFE4] border border-black/[0.06] space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-emerald-700 font-bold">3. Active Preserved</div>
                    <div className="text-[#1C1A17] leading-snug">{activeSim.preserved}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* SECTION 4 — DARK #141414 INTERRUPTION BAND */}
        <section className="bg-[#141414] text-white py-28 sm:py-36 px-6 text-center">
          <div className="max-w-5xl mx-auto space-y-10">
            <EditorialReveal>
              <h2 className="font-serif font-normal text-[clamp(52px,10vw,144px)] leading-[1.02] tracking-[-0.045em] text-white">
                Real tools.
                <br />
                Zero guesswork<span className="text-[#FA0E1C]">.</span>
              </h2>
            </EditorialReveal>

            <div className="grid sm:grid-cols-2 gap-10 max-w-2xl mx-auto pt-4 text-left sm:text-center">
              <div className="space-y-2">
                <div className="font-sans font-semibold text-lg text-white">Deterministic Core First</div>
                <p className="text-sm text-white/65 leading-relaxed">
                  Dijkstra graph paths, capacity math, and 100-point rubric auditing run cleanly offline in RULES mode without needing an API key.
                </p>
              </div>
              <div className="space-y-2">
                <div className="font-sans font-semibold text-lg text-white">Grounded &amp; Honest</div>
                <p className="text-sm text-white/65 leading-relaxed">
                  BM25 retrieval cites curated simulated reference notes explicitly and labels live HYBRID vs. RULES vs. REPLAY modes honestly.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onLaunchGuidedDemo}
                className="inline-flex items-center gap-2.5 px-[36px] py-[18px] rounded-full bg-[#FA0E1C] hover:bg-[#E00C18] hover:scale-[1.03] text-white font-sans font-semibold text-[15px] transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Launch Guided Simulation
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 5 — PRINCIPLES + CLOSING WIRE CTA */}
        <div className="bg-[#F4EFE4] text-[#1C1A17] pt-24 pb-24 px-6">
          <section className="max-w-6xl mx-auto space-y-12 pb-24">
            <EditorialReveal>
              <h2 className="font-serif font-normal text-[clamp(44px,7.5vw,114px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17]">
                Our principles<span className="text-[#FA0E1C]">.</span>
              </h2>
            </EditorialReveal>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-[18px]">
              {[
                {
                  title: 'Truth before polish.',
                  body: 'Every route, capacity calculation, and score is deterministically verified before hitting the UI.',
                },
                {
                  title: 'Critique every plan.',
                  body: 'Naive greedy plans expose real failures so the Evaluator forces constraint-aware improvement.',
                },
                {
                  title: 'Honest execution.',
                  body: 'Live HYBRID, RULES fallback, and recorded REPLAY modes are transparently labeled everywhere.',
                },
                {
                  title: 'Human authority.',
                  body: 'No simulated unit moves until an operator reviews the diff and explicitly approves dispatch.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="bg-[#FBF8F1] border border-black/[0.06] rounded-[22px] p-7 sm:p-8 min-h-[210px] flex flex-col justify-between"
                >
                  <h3 className="font-serif text-2xl text-[#1C1A17] leading-snug">{card.title}</h3>
                  <p className="text-sm text-[#46423A] leading-relaxed pt-4">{card.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="max-w-3xl mx-auto text-center space-y-7 pt-6">
            <div className="relative flex items-center justify-center py-4">
              <div className="w-full h-px bg-black/15" />
              <div className="absolute w-3.5 h-3.5 rounded-full bg-[#FA0E1C] ring-4 ring-[#F4EFE4]" />
            </div>

            <EditorialReveal>
              <h2 className="font-serif font-normal text-[clamp(34px,4.5vw,56px)] leading-[1.05] tracking-[-0.02em] text-[#1C1A17]">
                Ready to command Nova City<span className="text-[#FA0E1C]">?</span>
              </h2>
            </EditorialReveal>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={onEnterCommandCenter}
                className="px-[36px] py-[18px] rounded-full bg-[#FA0E1C] hover:bg-[#E00C18] hover:scale-[1.03] text-white font-sans font-semibold text-[15px] transition-all"
              >
                Enter Command Center
              </button>
              <button
                type="button"
                onClick={onLaunchGuidedDemo}
                className="px-[30px] py-[18px] rounded-full border border-black/15 bg-[#FBF8F1] hover:bg-[#EFE9DB] text-[#1C1A17] font-sans font-semibold text-[15px] transition-all"
              >
                Run Guided Demo
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* SECTION 6 — CLEAN #0C0C0C FOOTER */}
      <footer className="bg-[#0C0C0C] text-[#FAF6EC] py-16 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-end justify-between gap-10">
          <nav className="flex flex-col gap-2.5 text-sm text-[#FAF6EC]/70">
            <button type="button" onClick={onEnterCommandCenter} className="text-left hover:text-white transition">
              Command Center
            </button>
            <button type="button" onClick={onLaunchGuidedDemo} className="text-left hover:text-white transition">
              Guided Demo
            </button>
            <a href="#intro-abyss" className="hover:text-white transition">
              Architecture Overview
            </a>
          </nav>

          <div className="sm:text-right space-y-2">
            <div className="font-sans font-bold tracking-[-0.04em] text-3xl text-white">SENTINEL</div>
            <p className="text-xs text-[#FAF6EC]/50 max-w-sm">
              Fictional Nova City crisis coordination simulation. Not an operational emergency dispatch service.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
