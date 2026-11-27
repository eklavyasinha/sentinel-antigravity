from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from typing import Optional

from app.core.models import KnowledgeDocument, RetrievedChunk
from app.rag.corpus import SIMULATED_KNOWLEDGE_CORPUS

TOKEN_RE = re.compile(r"[a-z0-9_]+")

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "into", "not", "only", "must", "can", "when", "than", "also", "have", "has",
    "should", "may", "all", "any", "such", "under", "note", "simulated", "reference",
}


def tokenize(text: str) -> list[str]:
    tokens = TOKEN_RE.findall(text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


@dataclass
class IndexedChunk:
    chunk_id: str
    document_id: str
    title: str
    source: str
    category: str
    source_type: str
    text: str
    tokens: list[str]
    tf: Counter[str]


class BM25Retriever:
    """
    Genuine lexical BM25 retriever over curated SIMULATED_REFERENCE_NOTE documents.
    Chunks documents cleanly, builds an inverted index + IDF table, and scores queries deterministically.
    """

    def __init__(
        self,
        documents: Optional[list[KnowledgeDocument]] = None,
        k1: float = 1.5,
        b: float = 0.75,
    ) -> None:
        self.documents = documents or SIMULATED_KNOWLEDGE_CORPUS
        self.k1 = k1
        self.b = b
        self.chunks: list[IndexedChunk] = []
        self.df: Counter[str] = Counter()
        self.avg_dl: float = 1.0
        self._build_index()

    def _chunk_document(self, doc: KnowledgeDocument) -> list[str]:
        # Split long notes into 2-sentence overlapping chunks for granular citation
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", doc.content.strip()) if s.strip()]
        if len(sentences) <= 2:
            return [doc.content.strip()]
        chunks: list[str] = []
        for idx in range(0, len(sentences), 2):
            piece = " ".join(sentences[idx : idx + 3])
            if piece:
                chunks.append(piece)
        return chunks

    def _build_index(self) -> None:
        self.chunks.clear()
        self.df.clear()
        total_len = 0
        for doc in self.documents:
            parts = self._chunk_document(doc)
            for idx, part in enumerate(parts, start=1):
                searchable = f"{doc.title} {' '.join(doc.tags)} {part}"
                tokens = tokenize(searchable)
                tf = Counter(tokens)
                self.chunks.append(
                    IndexedChunk(
                        chunk_id=f"{doc.document_id}-C{idx}",
                        document_id=doc.document_id,
                        title=doc.title,
                        source=doc.source,
                        category=doc.category,
                        source_type=doc.source_type,
                        text=part,
                        tokens=tokens,
                        tf=tf,
                    )
                )
                total_len += len(tokens)
                for term in set(tokens):
                    self.df[term] += 1
        self.avg_dl = total_len / len(self.chunks) if self.chunks else 1.0

    def query(
        self,
        query_text: str,
        top_k: int = 4,
        consumed_by_agent: Optional[str] = None,
    ) -> list[RetrievedChunk]:
        q_tokens = tokenize(query_text)
        if not q_tokens or not self.chunks:
            return []

        n_docs = len(self.chunks)
        scored: list[tuple[float, list[str], IndexedChunk]] = []

        for chunk in self.chunks:
            dl = len(chunk.tokens)
            score = 0.0
            matched: list[str] = []
            for term in set(q_tokens):
                freq = chunk.tf.get(term, 0)
                if freq == 0:
                    continue
                matched.append(term)
                df_t = self.df.get(term, 0)
                idf = math.log(1.0 + (n_docs - df_t + 0.5) / (df_t + 0.5))
                denom = freq + self.k1 * (1.0 - self.b + self.b * (dl / self.avg_dl))
                score += idf * ((freq * (self.k1 + 1.0)) / denom)

            if score > 0:
                scored.append((score, sorted(matched), chunk))

        scored.sort(key=lambda item: (-item[0], item[2].chunk_id))

        results: list[RetrievedChunk] = []
        for score, matched, chunk in scored[:top_k]:
            results.append(
                RetrievedChunk(
                    chunk_id=chunk.chunk_id,
                    document_id=chunk.document_id,
                    title=chunk.title,
                    source=chunk.source,
                    category=chunk.category,
                    source_type=chunk.source_type,  # type: ignore[arg-type]
                    text=chunk.text,
                    score=round(score, 3),
                    matched_terms=matched,
                    consumed_by_agent=consumed_by_agent,
                    query=query_text,
                    retrieval_mode="bm25",
                )
            )
        return results


_DEFAULT_RETRIEVER = BM25Retriever()


def get_retriever() -> BM25Retriever:
    return _DEFAULT_RETRIEVER
