let _cePromise = null;

async function getCrossEncoder(modelId = 'Xenova/ms-marco-MiniLM-L-6-v2') {
  if (!_cePromise) {
    _cePromise = (async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification } = await import('@huggingface/transformers');
      const tokenizer = await AutoTokenizer.from_pretrained(modelId);
      const model = await AutoModelForSequenceClassification.from_pretrained(modelId, { dtype: 'q8' });
      return { tokenizer, model };
    })().catch((err) => {
      _cePromise = null;
      throw err;
    });
  }
  return _cePromise;
}

function deduplicateByDocument(items, topK) {
  const selected = [];
  const seenDocs = new Set();
  const overflow = [];
  for (const item of items) {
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

/**
 * Ranks hybrid RRF candidates using gentle compatibility/verification/hazard signals
 * without overwriting BGE semantic + BM25 RRF ordering. Safety classifications are
 * preserved independently and never suppressed.
 */
export function rerankCandidates({ query, candidates, topK = 5 }) {
  const qLower = String(query || '').toLowerCase();
  const isHazard = /\b(leak|leaking|fire|smoke|no brake|spongy|wobble|short circuit)\b/.test(qLower);

  const reranked = candidates.map((cand) => {
    const meta = cand.record.metadata;
    const compatBoost = cand.compatibility === 'exact_model'
      ? 0.0015
      : cand.compatibility === 'compatible_type'
        ? 0.0005
        : 0;
    const sourceBoost = meta.verification_status === 'verified' ? 0.0005 : 0;
    const hazardBoost = isHazard && meta.doc_kind === 'safety' ? 0.006 : 0;

    const rerankScore = Number((cand.fused_score + compatBoost + sourceBoost + hazardBoost).toFixed(6));
    return {
      ...cand,
      rerank_score: rerankScore,
      safety_classification: meta.safety_classification,
    };
  });

  reranked.sort((a, b) => b.rerank_score - a.rerank_score || a.chunk_id.localeCompare(b.chunk_id));
  return deduplicateByDocument(reranked, topK);
}

/**
 * Optional neural cross-encoder reranker (Xenova/ms-marco-MiniLM-L-6-v2) with safe
 * fallback to deterministic RRF reranking on load/inference failure.
 */
export async function rerankWithOptionalCrossEncoder({
  query,
  candidates,
  topK = 5,
  mode = process.env.ENGINIUM_RERANKER_MODE || 'hybrid_rrf',
}) {
  if (mode !== 'cross_encoder' || candidates.length === 0) {
    return rerankCandidates({ query, candidates, topK });
  }
  try {
    const { tokenizer, model } = await getCrossEncoder();
    const bounded = candidates.slice(0, 15);
    const queries = bounded.map(() => query);
    const docs = bounded.map((c) => c.record.content.slice(0, 900));
    const inputs = tokenizer(queries, { text_pair: docs, padding: true, truncation: true });
    const { logits } = await model(inputs);
    const scores = Array.from(logits.data);

    const scored = bounded.map((c, idx) => {
      const prob = 1 / (1 + Math.exp(-scores[idx]));
      const compatBoost = c.compatibility === 'exact_model' ? 0.05 : 0;
      return {
        ...c,
        ce_score: Number(prob.toFixed(6)),
        rerank_score: Number((prob * 0.75 + c.fused_score * 10 + compatBoost).toFixed(6)),
        safety_classification: c.record.metadata.safety_classification,
      };
    });
    scored.sort((a, b) => b.rerank_score - a.rerank_score || a.chunk_id.localeCompare(b.chunk_id));
    return deduplicateByDocument(scored, topK);
  } catch {
    return rerankCandidates({ query, candidates, topK });
  }
}
