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
    <div className="space-y-3.5">
      <div className="p-3 bg-[#F4EFE4]/75 border border-black/[0.07] rounded-[16px] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.08em] text-[#1C1A17] font-semibold flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#FA0E1C]" />
            Grounded Knowledge Retrieval
          </span>
          <span className="px-2 py-0.5 text-[9px] font-mono rounded-full bg-[#1C1A17] text-white">
            MODE: {retrievalMode.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex gap-1.5">
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Query simulated SOPs (e.g. Bridge B3 detour, Riverside shelter)..."
            className="flex-1 px-3 py-1.5 text-xs bg-[#FBF8F1] border border-black/[0.12] rounded-full text-[#1C1A17] placeholder:text-[#6F6A5E] focus:outline-none focus:border-[#FA0E1C]"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#1C1A17] hover:bg-black disabled:opacity-50 text-white rounded-full flex items-center gap-1 transition"
          >
            <Search className="w-3 h-3" />
            {searching ? '...' : 'Query'}
          </button>
        </form>
        <div className="text-[10px] text-[#6F6A5E]">
          Corpus: 10 curated <code className="text-[#1C1A17] font-mono">SIMULATED_REFERENCE_NOTE</code> notes.
        </div>
      </div>

      {briefing && (
        <div className="p-3 bg-[#F4EFE4]/75 border border-black/[0.07] rounded-[16px] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-mono uppercase tracking-[0.08em] text-[#1C1A17] font-semibold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#00254D]" />
              Knowledge Agent Briefing
            </span>
            <span className="px-2 py-0.5 text-[9px] font-mono bg-amber-500/15 text-amber-900 border border-amber-600/25 rounded-full">
              SIMULATED DRAFT
            </span>
          </div>

          <div className="p-2.5 rounded-[12px] bg-[#FBF8F1] border border-black/[0.06] text-[11px] text-[#1C1A17] leading-relaxed">
            <div className="text-[9.5px] font-mono text-[#00254D] font-bold mb-0.5">INTERNAL BRIEFING</div>
            {briefing.internal_briefing}
          </div>

          <div className="p-2.5 rounded-[12px] bg-[#FBF8F1] border border-black/[0.06] text-[11px] text-[#1C1A17] leading-relaxed">
            <div className="text-[9.5px] font-mono text-[#B8000C] font-bold mb-0.5">SIMULATED PUBLIC ADVISORY</div>
            {briefing.public_advisory_draft}
          </div>

          {briefing.uncertainty_notes.length > 0 && (
            <div className="text-[10.5px] text-[#6F6A5E] space-y-0.5">
              <div className="font-mono text-[#46423A] font-semibold">Uncertainty &amp; Limitations:</div>
              {briefing.uncertainty_notes.map((u, idx) => (
                <div key={idx}>• {u}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 max-h-[275px] overflow-y-auto pr-1">
        {chunks.length === 0 ? (
          <div className="p-5 text-center text-xs text-[#6F6A5E] border border-dashed border-black/15 rounded-[16px]">
            No chunks retrieved yet. Run Crisis Orchestration or query BM25 above.
          </div>
        ) : (
          [...chunks].reverse().map((chunk, idx) => (
            <div
              key={`${chunk.chunk_id}-${idx}`}
              className="p-2.5 rounded-[14px] bg-[#F4EFE4]/60 border border-black/[0.07] space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold text-[#00254D]">
                  {chunk.chunk_id} • {chunk.document_id}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-emerald-500/15 text-emerald-800">
                  BM25 {chunk.score}
                </span>
              </div>
              <div className="font-semibold text-[#1C1A17] text-[11.5px]">{chunk.title}</div>
              <div className="text-[10px] text-[#6F6A5E] font-mono">
                {chunk.source} • [{chunk.source_type}]
              </div>
              <p className="text-[11px] text-[#46423A] leading-relaxed">{chunk.text}</p>
              <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[9.5px] font-mono text-[#6F6A5E]">
                <span>Matched: {chunk.matched_terms.join(', ')}</span>
                {chunk.consumed_by_agent && (
                  <span className="inline-flex items-center gap-1 text-[#00254D] font-semibold">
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
