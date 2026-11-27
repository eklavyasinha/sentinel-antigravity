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
      {/* Live BM25 Retrieval Bar */}
      <div className="p-2.5 bg-[#080E1A] border border-[#233248] rounded-md space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            Grounded Knowledge Retrieval
          </span>
          <span className="px-1.5 py-0.5 text-[9px] font-mono rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            MODE: {retrievalMode.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex gap-1.5">
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Query simulated SOPs (e.g. Bridge B3 detour, Riverside shelter)..."
            className="flex-1 px-2.5 py-1.5 text-xs bg-[#060A12] border border-[#233248] rounded text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-2.5 py-1.5 text-xs font-medium bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded flex items-center gap-1"
          >
            <Search className="w-3.5 h-3.5" />
            {searching ? '...' : 'Query'}
          </button>
        </form>
        <div className="text-[10px] text-slate-400">
          Corpus: 10 curated <code className="text-cyan-300">SIMULATED_REFERENCE_NOTE</code> documents (zero fabricated external citations).
        </div>
      </div>

      {/* Simulated Operations Briefing & Public Advisory */}
      {briefing && (
        <div className="p-2.5 bg-[#080E1A] border border-[#233248] rounded-md space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              Knowledge Agent Briefing
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
              SIMULATED DRAFT • NOT SENT
            </span>
          </div>

          <div className="p-2 rounded bg-[#0C1423] border border-[#1E2B40] text-[11px] text-slate-200 leading-relaxed">
            <div className="text-[9.5px] font-mono text-cyan-300 mb-0.5">INTERNAL BRIEFING</div>
            {briefing.internal_briefing}
          </div>

          <div className="p-2 rounded bg-[#0C1423] border border-[#1E2B40] text-[11px] text-slate-200 leading-relaxed">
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

      {/* Retrieved Evidence Chunks */}
      <div className="space-y-2 max-h-[275px] overflow-y-auto pr-1">
        {chunks.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400 border border-dashed border-[#233248] rounded">
            No chunks retrieved yet. Run Crisis Orchestration or submit a BM25 query above.
          </div>
        ) : (
          [...chunks].reverse().map((chunk, idx) => (
            <div
              key={`${chunk.chunk_id}-${idx}`}
              className="p-2.5 rounded bg-[#0B1220] border border-[#233248] space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold text-cyan-300">
                  {chunk.chunk_id} • {chunk.document_id}
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-300">
                  BM25 {chunk.score}
                </span>
              </div>
              <div className="font-semibold text-slate-100 text-[11.5px]">{chunk.title}</div>
              <div className="text-[10px] text-slate-400 font-mono">
                {chunk.source} • [{chunk.source_type}]
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{chunk.text}</p>
              <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[9.5px] font-mono text-slate-400">
                <span>Matched: {chunk.matched_terms.join(', ')}</span>
                {chunk.consumed_by_agent && (
                  <span className="inline-flex items-center gap-1 text-cyan-300">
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
