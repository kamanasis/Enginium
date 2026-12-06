import { tokenizeKeywordText } from '../indexing/store.mjs';
import { filterRecordsByMetadata } from '../metadata/filter.mjs';

const KEYWORD_SYNONYMS = {
  cvt: ['variator', 'v-belt', 'centrifugal-clutch', 'clutch-bell', 'belt', 'rollers'],
  scooter: ['activa', 'cvt', 'variator', 'v-belt', 'cbs'],
  grinding: ['noise', 'squeal', 'worn', 'shudder', 'rattle', 'clutch', 'brake'],
  accelerating: ['pickup', 'acceleration', 'throttle', 'take-off'],
  rattle: ['knock', 'tapping', 'tick', 'chain', 'valves-tappets', 'variator'],
  start: ['starting', 'crank', 'battery', 'spark-plug', 'starter-motor'],
  crank: ['start', 'starter', 'battery'],
  misfire: ['hesitation', 'pickup', 'spark-plug', 'ignition-coil', 'misfires'],
  misfires: ['misfire', 'hesitation', 'pickup', 'spark-plug', 'ignition-coil'],
  hesitates: ['hesitation', 'misfire', 'pickup', 'sluggish'],
  dim: ['flicker', 'headlight', 'battery', 'stator', 'regulator-rectifier'],
  spongy: ['soft', 'brake', 'fluid', 'hydraulic', 'brake-pads', 'saf-brake-failure'],
  overheat: ['heat', 'hot', 'cooling', 'engine-oil', 'cooling-fan', 'overheating'],
  efi: ['throttle-body', 'fuel-pump', 'carburetor-fi'],
  petrol: ['fuel', 'leak', 'leaks', 'saf-fuel-leaks'],
  leaking: ['leak', 'leaks', 'drip', 'dripping', 'fuel', 'oil'],
  leak: ['leaking', 'leaks', 'dripping', 'fuel', 'oil'],
  smoke: ['fire', 'flames', 'burning', 'saf-smoke-fire'],
};

export function expandQueryTokens(query) {
  const baseTokens = tokenizeKeywordText(query);
  const expanded = new Map();
  for (const tok of baseTokens) {
    expanded.set(tok, 1.0);
    if (KEYWORD_SYNONYMS[tok]) {
      for (const syn of KEYWORD_SYNONYMS[tok]) {
        if (!expanded.has(syn)) expanded.set(syn, 0.55);
      }
    }
  }
  return expanded;
}

/**
 * BM25 keyword retrieval with mechanical synonym expansion and hard metadata pre-filtering.
 */
export function keywordRetrieve({ query, indexData, filters = {}, topK = 15 }) {
  const compatible = filterRecordsByMetadata(indexData.records, filters);
  const compatibleMap = new Map(compatible.map((item) => [item.record.chunk_id, item]));

  const bm25Docs = indexData.bm25.docs.filter((d) => compatibleMap.has(d.chunk_id));
  const N = Math.max(1, indexData.bm25.docs.length);
  const avgdl = Math.max(1, indexData.bm25.avgDocLength || 1);
  const k1 = 1.5;
  const b = 0.75;

  const queryTerms = expandQueryTokens(query);
  const scored = [];

  for (const doc of bm25Docs) {
    let score = 0;
    for (const [term, qWeight] of queryTerms.entries()) {
      const tf = doc.tf[term] || 0;
      if (tf === 0) continue;
      const df = indexData.bm25.docFreq[term] || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (doc.length / avgdl));
      score += qWeight * idf * ((tf * (k1 + 1)) / denom);
    }
    if (score > 0) {
      const item = compatibleMap.get(doc.chunk_id);
      scored.push({
        chunk_id: doc.chunk_id,
        record: item.record,
        compatibility: item.compatibility,
        keyword_score: Number(score.toFixed(6)),
      });
    }
  }

  scored.sort((a, bRow) => bRow.keyword_score - a.keyword_score || a.chunk_id.localeCompare(bRow.chunk_id));
  return scored.slice(0, topK);
}
