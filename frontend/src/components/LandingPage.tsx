import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Cpu, GitBranch, ShieldAlert, ShieldCheck, Play } from 'lucide-react';
import type { ExecutionMode } from '../types/sentinel';

interface LandingPageProps {
  executionMode: ExecutionMode;
  onEnterCommandCenter: () => void;
  onLaunchGuidedDemo: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  executionMode,
  onEnterCommandCenter,
  onLaunchGuidedDemo,
}) => {
  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex flex-col justify-between overflow-x-hidden">
      {/* Top Bar */}
      <header className="border-b border-[#1B273A] bg-[#080E1A]/90 backdrop-blur px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center font-mono text-xs font-bold text-cyan-300">
            S
          </div>
          <div>
            <span className="font-semibold tracking-wider text-sm text-white">SENTINEL</span>
            <span className="ml-2 text-[11px] font-mono text-slate-400 hidden sm:inline">
              CRISIS INTELLIGENCE &amp; MULTI-AGENT COORDINATION
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-amber-500/15 border border-amber-500/40 text-amber-300">
            FICTIONAL SIMULATION • NOVA CITY
          </span>
          <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
            MODE: {executionMode}
          </span>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-7xl mx-auto w-full px-6 py-10 grid lg:grid-cols-12 gap-8 items-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 space-y-5"
        >
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#0E1726] border border-[#233248] text-[11px] font-mono text-cyan-300">
            <Cpu className="w-3.5 h-3.5" />
            PS10 AGENTVERSE • AUTONOMOUS MULTI-AGENT ARCHITECTURE
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1]">
            When crisis strikes,{' '}
            <span className="text-cyan-400">intelligence must act.</span>
          </h1>

          <p className="text-slate-300 text-base leading-relaxed max-w-xl">
            Sentinel coordinates six specialized AI agents over a live deterministic city graph to triage multi-district flood incidents, retrieve operational SOPs via BM25 RAG, compute Dijkstra detours, critique flawed plans, and adapt when bridges collapse—all behind a mandatory human approval gate.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onLaunchGuidedDemo}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-cyan-500 hover:bg-cyan-400 text-[#04101A] font-semibold text-sm transition shadow-lg shadow-cyan-500/20"
            >
              <Play className="w-4 h-4 fill-current" />
              Launch One-Click Guided Demo
            </button>
            <button
              type="button"
              onClick={onEnterCommandCenter}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#111927] hover:bg-[#192538] border border-[#2C3E5A] text-slate-100 font-medium text-sm transition"
            >
              Enter Command Center
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 4 Non-Negotiable Architecture Pillars */}
          <div className="grid grid-cols-2 gap-3 pt-3">
            {[
              { icon: Cpu, title: '6 Specialized Agents', text: 'Orchestrator, Triage, Allocator, Routing, Knowledge/RAG, Evaluator' },
              { icon: GitBranch, title: 'Critique & Replan Loop', text: 'Deterministic 100-pt rubric rejects baseline flaws & adapts to B3 failure' },
              { icon: BookOpen, title: 'Honest BM25 RAG', text: 'Grounded retrieval over curated simulated operational notes' },
              { icon: ShieldCheck, title: 'Human-in-the-Loop Gate', text: 'Simulated dispatch locked until explicit operator approval' },
            ].map((item) => (
              <div key={item.title} className="p-3 rounded bg-[#0B1220] border border-[#1E2B40]">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                  <item.icon className="w-3.5 h-3.5" />
                  {item.title}
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug">{item.text}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Animated Tactical Preview Visual */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55 }}
          className="lg:col-span-6 bg-[#080E1A] border border-[#233248] rounded-md p-3 shadow-2xl"
        >
          <div className="flex items-center justify-between px-2 pb-2 text-[10.5px] font-mono text-slate-400">
            <span className="text-cyan-300">NOVA CITY FLOOD TELEMETRY PREVIEW</span>
            <span>25 NODES • 45 EDGES • BRIDGES B1 / B3</span>
          </div>
          <svg viewBox="0 0 540 330" className="w-full h-auto bg-[#060A12] rounded border border-[#182336]">
            {/* River */}
            <path
              d="M 315 10 C 330 95, 300 185, 315 325"
              fill="none"
              stroke="#0B3B5E"
              strokeWidth="26"
            />
            <path
              d="M 315 10 C 330 95, 300 185, 315 325"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.35"
              strokeWidth="2"
              className="animate-route-flow"
            />

            {/* Flood zone */}
            <polygon points="360,210 510,205 515,305 350,305" fill="#0EA5E9" fillOpacity="0.16" stroke="#0EA5E9" strokeOpacity="0.4" strokeDasharray="4 4" />

            {/* Network links */}
            <line x1="110" y1="85" x2="220" y2="85" stroke="#1E2D44" strokeWidth="2" />
            <line x1="220" y1="85" x2="290" y2="75" stroke="#1E2D44" strokeWidth="2" />
            <line x1="290" y1="75" x2="355" y2="80" stroke="#38BDF8" strokeWidth="4" />
            <line x1="220" y1="165" x2="290" y2="165" stroke="#1E2D44" strokeWidth="2" />
            <line x1="290" y1="165" x2="355" y2="165" stroke="#EF4444" strokeWidth="4" strokeDasharray="4 4" />
            <line x1="220" y1="85" x2="220" y2="165" stroke="#1E2D44" strokeWidth="2" />
            <line x1="355" y1="80" x2="435" y2="120" stroke="#1E2D44" strokeWidth="2" />
            <line x1="355" y1="165" x2="435" y2="185" stroke="#1E2D44" strokeWidth="2" />
            <line x1="280" y1="255" x2="380" y2="265" stroke="#0284C7" strokeWidth="2" strokeDasharray="4 4" />

            {/* Ghost B3 Route */}
            <path d="M 220 165 L 290 165 L 355 165 L 435 185" fill="none" stroke="#F59E0B" strokeOpacity="0.55" strokeWidth="2.5" strokeDasharray="5 5" />

            {/* Animated B1 Detour Route */}
            <motion.path
              d="M 220 165 L 220 85 L 290 75 L 355 80 L 435 120 L 435 185"
              fill="none"
              stroke="#06B6D4"
              strokeWidth="3"
              className="animate-route-flow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, ease: 'easeInOut' }}
            />

            {/* Boat Route */}
            <motion.path
              d="M 280 255 L 380 265"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="3"
              className="animate-route-flow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, ease: 'easeInOut' }}
            />

            {/* Bridge labels */}
            <rect x="303" y="65" width="32" height="16" rx="2" fill="#0F172A" stroke="#38BDF8" />
            <text x="319" y="76" textAnchor="middle" className="fill-cyan-300 text-[9px] font-mono font-bold">B1</text>
            <rect x="303" y="157" width="32" height="16" rx="2" fill="#450A0A" stroke="#EF4444" />
            <text x="319" y="168" textAnchor="middle" className="fill-red-300 text-[9px] font-mono font-bold">B3 X</text>

            {/* Nodes */}
            {[
              { x: 110, y: 85, label: 'Summit Shelter', c: '#10B981' },
              { x: 220, y: 85, label: 'Nova General', c: '#EC4899' },
              { x: 220, y: 165, label: 'Civic Depot', c: '#6366F1' },
              { x: 435, y: 120, label: 'Riverside', c: '#F59E0B' },
              { x: 435, y: 185, label: 'St. Jude Care', c: '#EF4444' },
              { x: 380, y: 265, label: 'South Quay', c: '#EF4444' },
            ].map((pt) => (
              <g key={pt.label} transform={`translate(${pt.x}, ${pt.y})`}>
                {pt.c === '#EF4444' && (
                  <circle r="13" fill="none" stroke="#EF4444" strokeWidth="1.2" className="animate-ping-slow" />
                )}
                <circle r="6" fill={pt.c} stroke="#060A12" strokeWidth="1.5" />
                <text y="16" textAnchor="middle" className="fill-slate-300 text-[8.5px] font-mono">
                  {pt.label}
                </text>
              </g>
            ))}
          </svg>
        </motion.div>
      </main>

      {/* Simulation Disclosure Footer */}
      <footer className="border-t border-[#1B273A] bg-[#080E1A] px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <strong>Simulation Disclosure:</strong> Nova City, incidents, response units, routes, and reference notes are strictly fictional simulation artifacts. Not an operational emergency tool.
          </span>
          <span className="font-mono text-slate-500">FastAPI + React + TypeScript + BM25 RAG</span>
        </div>
      </footer>
    </div>
  );
};
