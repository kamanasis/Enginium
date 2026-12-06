import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, REPO_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { createEmbeddingProvider } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { hybridRetrieve } from '../app/retrieval/hybrid.mjs';

const cases = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'evaluation', 'retrieval_tests', 'retrieval_cases.json'), 'utf8'));
const embedder = createEmbeddingProvider(process.env);
const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);

const SYMPTOM_EXPANSIONS = [
  { pattern: /\b(too long to start|hard to start|cranks.*not start|won't start|not starting)\b/i, extra: 'starting battery spark-plug starter-motor' },
  { pattern: /\b(loses power|hesitates|misfires|sluggish)\b/i, extra: 'pickup misfire spark-plug air-filter ignition-coil' },
  { pattern: /\b(grinding|shudders|vibrates when moving)\b/i, extra: 'cvt v-belt variator-rollers centrifugal-clutch' },
  { pattern: /\b(overheating|unusually hot)\b/i, extra: 'overheat cooling-fan engine-oil cooling' },
  { pattern: /\b(brakes? feel loose|squealing|grinding.*brake)\b/i, extra: 'brake-pads front-brake-disc brake-inspection' },
  { pattern: /\b(oil grade|oil capacity)\b/i, extra: 'engine-oil maintenance oil check' },
];

function expandQueryControlled(query) {
  const q = String(query || '').trim();
  const additions = [];
  for (const rule of SYMPTOM_EXPANSIONS) {
    if (rule.pattern.test(q)) additions.push(rule.extra);
  }
  return additions.length > 0 ? `${q} ${additions.join(' ')}` : q;
}

function cleanRerank(query, candidates, topK = 5) {
  const qLower = query.toLowerCase();
  const isHazard = /\b(leak|leaking|fire|smoke|no brake|spongy|wobble|short circuit)\b/.test(qLower);

  const scored = candidates.map((c) => {
    const meta = c.record.metadata;
    const compatBoost = c.compatibility === 'exact_model' ? 0.0015 : c.compatibility === 'compatible_type' ? 0.0005 : 0;
    const srcBoost = meta.verification_status === 'verified' ? 0.0005 : 0;
    const hazardBoost = isHazard && meta.doc_kind === 'safety' ? 0.006 : 0;
    return {
      ...c,
      rerank_score: Number((c.fused_score + compatBoost + srcBoost + hazardBoost).toFixed(6)),
    };
  });
  scored.sort((a, b) => b.rerank_score - a.rerank_score || a.chunk_id.localeCompare(b.chunk_id));

  const out = [];
  const seen = new Set();
  for (const item of scored) {
    const d = item.record.metadata.document_id;
    if (!seen.has(d)) {
      seen.add(d);
      out.push(item);
    }
    if (out.length >= topK) break;
  }
  return out;
}

async function runExp({ label, retrievalConfig, useExpansion }) {
  let sumR = 0, sumP5 = 0, sumPR = 0, sumMrr = 0, sumNdcg = 0, n = 0, compat = 0;
  for (const c of cases) {
    const q = useExpansion ? expandQueryControlled(c.input) : c.input;
    const { results } = await hybridRetrieve({
      query: q,
      embedder,
      indexData,
      filters: c.vehicle_context,
      config: retrievalConfig,
    });
    const top5 = cleanRerank(c.input, results, 5);
    const docs = top5.map((x) => x.record.metadata.document_id);
    const leaked = docs.filter((d) => (c.expected_excluded || []).includes(d));
    if (leaked.length === 0) compat += 1;
    if (!c.expected_relevant?.length) continue;
    n += 1;
    const expSet = new Set(c.expected_relevant);
    const R = expSet.size;
    const hits = new Set(docs.filter((d) => expSet.has(d)));
    sumR += hits.size / R;
    sumP5 += docs.filter((d) => expSet.has(d)).length / 5;
    sumPR += docs.slice(0, R).filter((d) => expSet.has(d)).length / R;
    const first = docs.findIndex((d) => expSet.has(d));
    sumMrr += first >= 0 ? 1 / (first + 1) : 0;
    let dcg = 0, idcg = 0;
    const seen = new Set();
    docs.forEach((d, idx) => {
      if (expSet.has(d) && !seen.has(d)) { seen.add(d); dcg += 1 / Math.log2(idx + 2); }
    });
    for (let i = 0; i < Math.min(R, docs.length); i += 1) idcg += 1 / Math.log2(i + 2);
    sumNdcg += idcg > 0 ? dcg / idcg : 0;
  }
  return {
    experiment: label,
    recall_at_5: Number((sumR / n).toFixed(4)),
    precision_at_5: Number((sumP5 / n).toFixed(4)),
    precision_at_r: Number((sumPR / n).toFixed(4)),
    mrr: Number((sumMrr / n).toFixed(4)),
    ndcg_at_5: Number((sumNdcg / n).toFixed(4)),
    compat_accuracy: Number((compat / cases.length).toFixed(4)),
  };
}

const exp1 = await runExp({ label: 'Exp1_clean_rerank_top15', retrievalConfig: DEFAULT_CONFIG.retrieval, useExpansion: false });
const exp2 = await runExp({ label: 'Exp2_clean_rerank_top30', retrievalConfig: { ...DEFAULT_CONFIG.retrieval, keywordTopK: 30, semanticTopK: 30, hybridTopK: 30 }, useExpansion: false });
const exp3 = await runExp({ label: 'Exp3_top30_plus_symptom_expansion', retrievalConfig: { ...DEFAULT_CONFIG.retrieval, keywordTopK: 30, semanticTopK: 30, hybridTopK: 30 }, useExpansion: true });

console.log(JSON.stringify([exp1, exp2, exp3], null, 2));
