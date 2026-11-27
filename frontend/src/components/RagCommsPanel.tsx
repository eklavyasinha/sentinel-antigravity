import React, { useState } from 'react';
import { BookOpen, FileText, Search, Sparkles } from 'lucide-react';
import type { RetrievedChunk, SimulationBriefing } from '../types/sentinel';

interface RagCommsPanelProps {
  chunks: RetrievedChunk[];
  briefing: SimulationBriefing | null;
  retrievalMode: string;
  onQueryKnowledge: (query: string) => Promise<void>;
}

export const RagCommsPanel: React.FC<RagCommsPanelProps> = ({
  chunks,
  briefing,
  retrievalMode,
  onQueryKnowledge,
}) => {
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    try {
      await onQueryKnowledge(queryText.trim());
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="p-2.5 bg-[#070C17] border border-white/[0.1] rounded-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-sky-300 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            Grounded Knowledge Retrieval
          </span>
          <span className="px-1.5 py-0.5 text-[9px] font-mono rounded-sm bg-sky-400/15 text-sky-300 border border-sky-400/30">
            MODE: {retrievalMode.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex gap-1.5">
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Query simulated SOPs (e.g. Bridge B3 detour, Riverside shelter)..."
            className="flex-1 px-2.5 py-1.5 text-xs bg-[#05080F] border border-white/[0.1] rounded-sm text-[#EAE8E3] placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-2.5 py-1.5 text-xs font-semibold bg-[#EAE8E3] hover:bg-white disabled:opacity-50 text-[#05080F] rounded-sm flex items-center gap-1 transition"
          >
            <Search className="w-3.5 h-3.5" />
            {searching ? '...' : 'Query'}
          </button>
        </form>
        <div className="text-[10px] text-slate-400">
          Corpus: 10 curated <code className="text-sky-300">SIMULATED_REFERENCE_NOTE</code> documents (zero fabricated external sources).
        </div>
      </div>

      {briefing && (
        <div className="p-2.5 bg-[#070C17] border border-white/[0.1] rounded-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-emerald-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              Knowledge Agent Briefing
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded-sm">
              SIMULATED DRAFT • NOT SENT
            </span>
          </div>

          <div className="p-2.5 rounded-sm bg-[#090F1D] border border-white/[0.06] text-[11px] text-slate-200 leading-relaxed">
            <div className="text-[9.5px] font-mono text-sky-300 mb-0.5">INTERNAL BRIEFING</div>
            {briefing.internal_briefing}
          </div>

          <div className="p-2.5 rounded-sm bg-[#090F1D] border border-white/[0.06] text-[11px] text-slate-200 leading-relaxed">
            <div className="text-[9.5px] font-mono text-amber-300 mb-0.5">SIMULATED PUBLIC ADVISORY</div>
            {briefing.public_advisory_draft}
          </div>

          {briefing.uncertainty_notes.length > 0 && (
            <div className="text-[10px] text-slate-400 space-y-0.5">
              <div className="font-mono text-slate-300">Uncertainty &amp; Limitations:</div>
              {briefing.uncertainty_notes.map((u, idx) => (
                <div key={idx}>• {u}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5 max-h-[275px] overflow-y-auto pr-1">
        {chunks.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-400 border border-dashed border-white/[0.1] rounded-sm">
            No chunks retrieved yet. Run Crisis Orchestration or submit a BM25 query above.
          </div>
        ) : (
          [...chunks].reverse().map((chunk, idx) => (
            <div
              key={`${chunk.chunk_id}-${idx}`}
              className="p-2.5 rounded-sm bg-[#090F1D] border border-white/[0.08] space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold text-sky-300">
                  {chunk.chunk_id} • {chunk.document_id}
                </span>
                <span className="px-1.5 py-0.5 rounded-sm text-[9px] font-mono bg-emerald-500/15 text-emerald-300">
                  BM25 {chunk.score}
                </span>
              </div>
              <div className="font-semibold text-[#EAE8E3] text-[11.5px]">{chunk.title}</div>
              <div className="text-[10px] text-slate-400 font-mono">
                {chunk.source} • [{chunk.source_type}]
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{chunk.text}</p>
              <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[9.5px] font-mono text-slate-400">
                <span>Matched: {chunk.matched_terms.join(', ')}</span>
                {chunk.consumed_by_agent && (
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <Sparkles className="w-2.5 h-2.5" />
                    Agent: {chunk.consumed_by_agent}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
