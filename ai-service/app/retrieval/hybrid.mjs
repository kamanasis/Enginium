import { DEFAULT_CONFIG } from '../config/settings.mjs';
import { keywordRetrieve } from './keyword.mjs';
import { semanticRetrieve } from './semantic.mjs';

/**
 * Hybrid retrieval combining BM25 keyword and dense semantic retrieval
 * via Reciprocal Rank Fusion (RRF), preserving both individual and fused scores.
 */
export async function hybridRetrieve({
  query,
  embedder,
  indexData,
  filters = {},
  config = DEFAULT_CONFIG.retrieval,
}) {
  const kwResults = keywordRetrieve({
    query,
    indexData,
    filters,
    topK: config.keywordTopK,
  });

  const semResults = await semanticRetrieve({
    query,
    embedder,
    indexData,
    filters,
    topK: config.semanticTopK,
  });

  const merged = new Map();
  const rrfK = config.rrfK ?? 60;
  const kwWeight = config.keywordWeight ?? 0.52;
  const semWeight = config.semanticWeight ?? 0.48;

  kwResults.forEach((item, idx) => {
    merged.set(item.chunk_id, {
      chunk_id: item.chunk_id,
      record: item.record,
      compatibility: item.compatibility,
      keyword_score: item.keyword_score,
      keyword_rank: idx + 1,
      semantic_score: 0,
      semantic_rank: null,
      fused_score: kwWeight / (rrfK + idx + 1),
    });
  });

  semResults.forEach((item, idx) => {
    const semRrf = semWeight / (rrfK + idx + 1);
    if (merged.has(item.chunk_id)) {
      const existing = merged.get(item.chunk_id);
      existing.semantic_score = item.semantic_score;
      existing.semantic_rank = idx + 1;
      existing.fused_score += semRrf;
    } else {
      merged.set(item.chunk_id, {
        chunk_id: item.chunk_id,
        record: item.record,
        compatibility: item.compatibility,
        keyword_score: 0,
        keyword_rank: null,
        semantic_score: item.semantic_score,
        semantic_rank: idx + 1,
        fused_score: semRrf,
      });
    }
  });

  const results = Array.from(merged.values()).map((row) => ({
    ...row,
    fused_score: Number(row.fused_score.toFixed(6)),
  }));

  results.sort((a, b) => b.fused_score - a.fused_score || a.chunk_id.localeCompare(b.chunk_id));
  return {
    results: results.slice(0, config.hybridTopK),
    keywordCount: kwResults.length,
    semanticCount: semResults.length,
  };
}
