import { expandQueryTokens } from '../retrieval/keyword.mjs';

/**
 * Multi-signal deterministic reranker (lightweight fallback when no neural cross-encoder
 * is deployed locally). Weighs fused score, exact component/title hits, vehicle compatibility,
 * and source verification tier. Safety classification is preserved separately and NEVER
 * suppressed by relevance ranking.
 */
export function rerankCandidates({ query, candidates, topK = 5 }) {
  const qTokens = expandQueryTokens(query);

  const reranked = candidates.map((cand) => {
    const meta = cand.record.metadata;
    const titleLower = String(meta.title || '').toLowerCase();
    const sectionLower = String(meta.section_title || '').toLowerCase();
    const compIds = (meta.components || []).map((c) => c.toLowerCase());

    let lexicalBoost = 0;
    for (const [tok, weight] of qTokens.entries()) {
      if (titleLower.includes(tok)) lexicalBoost += 0.004 * weight;
      if (sectionLower.includes(tok)) lexicalBoost += 0.002 * weight;
      if (compIds.some((c) => c.includes(tok))) lexicalBoost += 0.005 * weight;
    }

    const compatBoost = cand.compatibility === 'exact_model'
      ? 0.004
      : cand.compatibility === 'compatible_type'
        ? 0.002
        : 0;

    const sourceBoost = meta.verification_status === 'verified' ? 0.002 : 0;

    // Prioritize troubleshooting/safety for symptom queries, component/catalogue for "what/where"
    const qLower = String(query || '').toLowerCase();
    const isHazard = /\b(leak|leaking|fire|smoke|no brake|spongy|wobble|short circuit)\b/.test(qLower);
    const isSpecOrPart = /\b(what is|where is|oil grade|capacity|gap|pressure|spec)\b/.test(qLower);

    let intentBoost = 0;
    if (isHazard && meta.doc_kind === 'safety') intentBoost += 0.025;
    if (isSpecOrPart && (meta.doc_kind === 'vehicle_catalogue' || meta.doc_kind === 'component_knowledge')) {
      intentBoost += 0.004;
    }

    const rerankScore = Number((cand.fused_score + lexicalBoost + compatBoost + sourceBoost + intentBoost).toFixed(6));

    return {
      ...cand,
      rerank_score: rerankScore,
      safety_classification: meta.safety_classification,
    };
  });

  reranked.sort((a, b) => b.rerank_score - a.rerank_score || a.chunk_id.localeCompare(b.chunk_id));

  // Deduplicate by document_id first so top-K covers distinct relevant documents
  // before filling any remaining slots with secondary chunks.
  const selected = [];
  const seenDocs = new Set();
  const overflow = [];
  for (const item of reranked) {
    const docId = item.record?.metadata?.document_id;
    if (docId && !seenDocs.has(docId)) {
      seenDocs.add(docId);
      selected.push(item);
    } else {
      overflow.push(item);
    }
    if (selected.length >= topK) break;
  }
  while (selected.length < topK && overflow.length > 0) {
    selected.push(overflow.shift());
  }
  return selected.slice(0, topK);
}
