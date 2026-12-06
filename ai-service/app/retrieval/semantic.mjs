import { cosineSimilarity } from '../embeddings/provider.mjs';
import { filterRecordsByMetadata } from '../metadata/filter.mjs';

/**
 * Dense vector semantic retrieval with hard metadata pre-filtering.
 */
export async function semanticRetrieve({ query, embedder, indexData, filters = {}, topK = 15 }) {
  const compatible = filterRecordsByMetadata(indexData.records, filters);
  if (compatible.length === 0) return [];

  const queryVector = await embedder.embedQuery(query);
  const scored = compatible.map(({ record, compatibility }) => {
    const sim = cosineSimilarity(queryVector, record.vector);
    return {
      chunk_id: record.chunk_id,
      record,
      compatibility,
      semantic_score: Number(Math.max(0, sim).toFixed(6)),
    };
  });

  scored.sort((a, b) => b.semantic_score - a.semantic_score || a.chunk_id.localeCompare(b.chunk_id));
  return scored.slice(0, topK);
}
