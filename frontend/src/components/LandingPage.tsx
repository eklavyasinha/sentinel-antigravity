import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Bot, Cpu, Layers, Sparkles, Wrench } from 'lucide-react';
import { EditorialReveal, SENTINEL_EASE } from '../motion/primitives';
import { HeroAtmosphere } from './HeroAtmosphere';
import { ScrollDotAtmosphere } from './ScrollDotAtmosphere';
import type { ExecutionMode } from '../types/sentinel';

interface LandingPageProps {
  executionMode: ExecutionMode;
  agentCount: number;
  modelCount: number;
  onEnterWorkspace: (mode?: 'multi' | 'directory') => void;
}

const CAPABILITY_PREVIEW = [
  {
    id: 'orchestrate',
    label: 'Multi-Agent',
    badge: 'SUPERVISOR ORCHESTRATION',
    title: 'Dynamic Task Routing & Delegation',
    desc: 'Simple questions route directly without waste. Complex goals decompose into parallel and sequential stages across Research, Analysis, Coding, Planning, Data, and Reviewer agents.',
    highlights: [
      'Parallel execution for independent subtasks',
      'Scoped context handoffs across dependent stages',
      'Bounded delegation depth & cancellation controls',
    ],
  },
  {
    id: 'specialists',
    label: 'Specialists',
    badge: '10 BUILT-IN AGENTS + CUSTOM',
    title: 'Dedicated Individual Workspaces',
    desc: 'Chat directly with General Assistant, Research, Coding, Writing, Analysis, Planning, Data, Creative, or Reviewer—or build your own custom agent with tailored instructions.',
    highlights: [
      'Independent conversation history per workspace',
      'Per-agent model selection & system instructions',
      'Custom agents join Multi-Agent collaboration automatically',
    ],
  },
  {
    id: 'tools',
    label: 'Tools & Files',
    badge: 'PERMISSIONED EXECUTION',
    title: 'Grounded Tools & File Context',
    desc: 'Agents invoke real AST math, CSV/JSON analyzers, BM25 workspace retrieval, file readers, and artifact generators—strictly gated by each agent’s permissions.',
    highlights: [
      'Attach CSV, JSON, Markdown, TXT, or code files',
      'Honest mode reporting: HYBRID (Gemini), REPLAY, or RULES',
      'No fabricated web searches or unexecuted code claims',
    ],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  executionMode,
  agentCount,
  modelCount,
  onEnterWorkspace,
}) => {
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const [capIdx, setCapIdx] = useState(0);

  const { scrollYProgress: paperProgress } = useScroll({
    target: paperRef,
    offset: ['start end', 'start start'],
  });
  const paperRadius = useTransform(paperProgress, [0, 1], [34, 18]);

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

  const activeCap = CAPABILITY_PREVIEW[capIdx];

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
        <div className="max-w-[1100px] mx-auto px-6 h-[63px] flex items-center justify-between gap-5 text-[#FAF6EC]">
          <div className="flex items-center gap-3">
            <span className="font-serif text-xl tracking-tight text-white">Sentinel</span>
            <span className="text-[11px] font-mono text-slate-400">
              AI Workspace • {executionMode}
            </span>
          </div>
          <div className="flex justify-end items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterWorkspace('directory')}
              className="px-4 h-[38px] rounded-full text-[13px] font-medium text-slate-200 hover:text-white transition"
            >
              Agent Directory
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('multi')}
              className="px-[22px] h-[38px] rounded-full bg-[#FA0E1C] hover:bg-[#D90B17] text-white text-[13px] font-semibold transition"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 1 — FULL-VIEWPORT ATMOSPHERIC HERO (Restored Multi-Layer Animation & Sky/Water Palette) */}
      <section
        ref={heroRef}
        className="relative min-h-[100svh] flex flex-col justify-between overflow-hidden text-white"
        style={{
          background: 'linear-gradient(180deg, #2B5E92 0%, #194572 44%, #0B335B 74%, #00254D 100%)',
        }}
      >
        <HeroAtmosphere heroRef={heroRef} />

        {/* Top Bar */}
        <div className="relative z-10 max-w-6xl w-full mx-auto px-6 pt-8">
          <div className="flex items-center justify-between pb-6 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="font-serif text-2xl tracking-[-0.03em]">Sentinel</span>
              <span
                className="px-2.5 py-0.5 rounded-[5px] bg-[#FA0E1C] text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{ boxShadow: '0 4px 12px rgba(190, 10, 20, 0.35)' }}
              >
                {executionMode}
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => onEnterWorkspace('directory')}
                className="text-[#EAF4FB]/80 hover:text-white transition"
              >
                {agentCount} Agents
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace('multi')}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-medium transition"
              >
                Open Workspace
              </button>
            </div>
          </div>
        </div>

        {/* Center Hero Wordmark + Tagline + Red Pill CTA */}
        <div className="relative z-10 max-w-5xl mx-auto px-6 flex flex-col items-center text-center pb-16 sm:pb-24 pt-10">
          <motion.div
            initial={reduce ? undefined : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: SENTINEL_EASE }}
            className="space-y-6 flex flex-col items-center"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono uppercase tracking-[0.12em] text-[#EAF4FB]">
              <Sparkles className="w-3.5 h-3.5 text-[#FA0E1C]" />
              General-Purpose Multi-Agent AI Workspace
            </div>

            <h1 className="font-sans font-bold text-[clamp(44px,7.5vw,92px)] leading-[0.98] tracking-[-0.04em] text-white select-none drop-shadow-[0_8px_30px_rgba(0,0,0,0.22)]">
              One workspace.
              <br />
              Specialized intelligence<span className="text-[#FA0E1C]">.</span>
            </h1>
          </motion.div>

          <motion.p
            initial={reduce ? undefined : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.14, ease: SENTINEL_EASE }}
            className="font-serif font-normal text-[clamp(20px,2.4vw,28px)] leading-snug text-[#EAF4FB]/90 max-w-2xl mt-6"
            style={{ textShadow: '0 2px 20px rgba(0, 0, 0, 0.3)' }}
          >
            Chat directly with specialized AI agents, build custom workers, or delegate complex goals to an orchestrator that coordinates real tools and context.
          </motion.p>

          <motion.div
            initial={reduce ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.28, ease: SENTINEL_EASE }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <button
              type="button"
              onClick={() => onEnterWorkspace('multi')}
              className="inline-flex items-center gap-2.5 px-[34px] py-[18px] rounded-full bg-[#FA0E1C] hover:bg-[#E00C18] hover:scale-[1.04] active:scale-[0.99] text-white font-sans font-semibold text-[15px] transition-all duration-200"
              style={{ boxShadow: '0 8px 24px rgba(250, 14, 28, 0.35)' }}
            >
              Open Multi-Agent Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('directory')}
              className="inline-flex items-center gap-2 px-7 py-[18px] rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white font-medium text-[15px] transition"
            >
              Explore Agent Directory
            </button>
          </motion.div>
        </div>
      </section>

      {/* WARM CREAM PAPER SHEET RISING OVER THE DEEP WATER (#F4EFE4, rounded-t-[30px]) */}
      <div className="relative bg-[#00254D]">
        <motion.div
          ref={paperRef}
          style={reduce ? undefined : { borderTopLeftRadius: paperRadius, borderTopRightRadius: paperRadius }}
          className="relative bg-[#F4EFE4] text-[#1C1A17] rounded-t-[30px] overflow-hidden"
        >
          <ScrollDotAtmosphere containerRef={paperRef} />

          {/* ARCHITECTURE & CAPABILITY SWITCHER */}
          <section className="relative z-10 max-w-5xl mx-auto px-6 py-24 space-y-10">
            <div className="text-center space-y-5">
              <EditorialReveal>
                <h2 className="font-serif font-normal text-[clamp(44px,7.5vw,108px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17]">
                  Built for real work<span className="text-[#FA0E1C]">.</span>
                </h2>
              </EditorialReveal>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {CAPABILITY_PREVIEW.map((cap, idx) => (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => setCapIdx(idx)}
                    className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                      idx === capIdx
                        ? 'border-[#FA0E1C] bg-[#FA0E1C]/15 text-[#B8000C] font-semibold'
                        : 'border-black/10 bg-[#FBF8F1] hover:bg-[#EFE9DB] text-[#46423A]'
                    }`}
                  >
                    {cap.label}
                  </button>
                ))}
              </div>
            </div>

            <EditorialReveal delay={0.1}>
              <div className="mx-auto max-w-4xl rounded-[26px] bg-[#05192C] border border-black/15 p-6 sm:p-8 text-[#EAF4FB] shadow-xl">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeCap.id}
                    initial={reduce ? undefined : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: SENTINEL_EASE }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10 font-mono text-[11px]">
                      <span className="text-[#FA0E1C] font-semibold tracking-wider">{activeCap.badge}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[#EAF4FB]">
                        {agentCount} Agents • {modelCount} Gemini Models
                      </span>
                    </div>
                    <div className="py-6 grid md:grid-cols-12 gap-6 items-center">
                      <div className="md:col-span-7 space-y-3">
                        <h3 className="font-serif text-3xl sm:text-4xl text-white leading-tight">{activeCap.title}</h3>
                        <p className="text-sm text-[#EAF4FB]/80 leading-relaxed">{activeCap.desc}</p>
                      </div>
                      <div className="md:col-span-5 bg-[#01070E]/60 rounded-[16px] p-4 border border-white/10 space-y-2.5 text-xs font-mono">
                        {activeCap.highlights.map((item) => (
                          <div key={item} className="flex items-start gap-2 text-sky-300">
                            <span className="text-[#FA0E1C]">→</span>
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </EditorialReveal>
          </section>

          {/* PRINCIPLES (Preserved 4-Card Warm Editorial Grid) */}
          <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24 space-y-12">
            <EditorialReveal>
              <h2 className="font-serif font-normal text-[clamp(44px,7.5vw,108px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17]">
                Workspace principles<span className="text-[#FA0E1C]">.</span>
              </h2>
            </EditorialReveal>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-[18px]">
              {[
                {
                  icon: Bot,
                  title: 'Agents, models & tools.',
                  body: 'Clear separation between agent instructions, underlying Gemini models, and permission-checked tools.',
                },
                {
                  icon: Layers,
                  title: 'Dynamic delegation.',
                  body: 'Simple tasks stay lightweight; multi-domain tasks run parallel and dependent specialist stages.',
                },
                {
                  icon: Wrench,
                  title: 'Zero fabricated work.',
                  body: 'Real math, CSV/JSON analysis, file reading, and BM25 retrieval—never fake searches or code runs.',
                },
                {
                  icon: Cpu,
                  title: 'Honest execution.',
                  body: 'Transparently labels live HYBRID Gemini execution, REPLAY runs, or offline RULES fallback.',
                },
              ].map((card, idx) => {
                const Icon = card.icon;
                return (
                  <EditorialReveal key={card.title} delay={idx * 0.06}>
                    <motion.div
                      whileHover={reduce ? undefined : { y: -4, boxShadow: '0 16px 36px rgba(28, 26, 23, 0.08)' }}
                      transition={{ duration: 0.25, ease: SENTINEL_EASE }}
                      className="bg-[#FBF8F1] border border-black/[0.06] rounded-[22px] p-7 sm:p-8 min-h-[210px] h-full flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <Icon className="w-5 h-5 text-[#FA0E1C]" />
                        <h3 className="font-serif text-2xl text-[#1C1A17] leading-snug">{card.title}</h3>
                      </div>
                      <p className="text-sm text-[#46423A] leading-relaxed pt-4">{card.body}</p>
                    </motion.div>
                  </EditorialReveal>
                );
              })}
            </div>
          </section>
        </motion.div>
      </div>

      {/* SECTION 6 — CLEAN #0C0C0C FOOTER */}
      <footer className="bg-[#0C0C0C] text-[#FAF6EC] py-16 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-end justify-between gap-10">
          <nav className="flex flex-col gap-2.5 text-sm text-[#FAF6EC]/70">
            <button type="button" onClick={() => onEnterWorkspace('multi')} className="text-left hover:text-white transition">
              Multi-Agent Workspace
            </button>
            <button type="button" onClick={() => onEnterWorkspace('directory')} className="text-left hover:text-white transition">
              Agent Directory &amp; Builder
            </button>
          </nav>
          <div className="sm:text-right space-y-2">
            <div className="font-sans font-bold tracking-[-0.04em] text-3xl text-white">SENTINEL</div>
            <p className="text-xs text-[#FAF6EC]/50 max-w-sm">
              General-Purpose Multi-Agent AI Workspace
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
