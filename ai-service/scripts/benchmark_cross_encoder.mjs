import fs from 'node:fs';
import path from 'node:path';
import { AutoTokenizer, AutoModelForSequenceClassification } from '@huggingface/transformers';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, REPO_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { createEmbeddingProvider } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { hybridRetrieve } from '../app/retrieval/hybrid.mjs';
import { rerankCandidates } from '../app/ranking/reranker.mjs';

const cases = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'evaluation', 'retrieval_tests', 'retrieval_cases.json'), 'utf8'));
const embedder = createEmbeddingProvider(process.env);
const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);

const ceModelId = 'Xenova/ms-marco-MiniLM-L-6-v2';
const tLoad = performance.now();
const tokenizer = await AutoTokenizer.from_pretrained(ceModelId);
const ceModel = await AutoModelForSequenceClassification.from_pretrained(ceModelId, { dtype: 'q8' });
const ceLoadMs = Number((performance.now() - tLoad).toFixed(1));

function dedupByDoc(items, topK = 5) {
  const out = [];
  const seen = new Set();
  for (const it of items) {
    const d = it.record.metadata.document_id;
    if (!seen.has(d)) {
      seen.add(d);
      out.push(it);
    }
    if (out.length >= topK) break;
  }
  return out;
}

async function crossEncoderRerank(query, candidates, topK = 5) {
  if (candidates.length === 0) return [];
  const queries = candidates.map(() => query);
  const docs = candidates.map((c) => c.record.content.slice(0, 900));
  const inputs = tokenizer(queries, { text_pair: docs, padding: true, truncation: true });
  const { logits } = await ceModel(inputs);
  const scores = Array.from(logits.data);

  const scored = candidates.map((c, idx) => ({
    ...c,
    ce_score: Number((1 / (1 + Math.exp(-scores[idx]))).toFixed(6)),
    // Combine cross-encoder probability with hybrid fused rank + exact model compatibility
    rerank_score: Number((
      (1 / (1 + Math.exp(-scores[idx]))) * 0.75
      + c.fused_score * 10
      + (c.compatibility === 'exact_model' ? 0.05 : 0)
    ).toFixed(6)),
  }));
  scored.sort((a, b) => b.rerank_score - a.rerank_score || a.chunk_id.localeCompare(b.chunk_id));
  return dedupByDoc(scored, topK);
}

function evalMetrics(modeResults) {
  let sumR = 0, sumP5 = 0, sumPR = 0, sumMrr = 0, sumNdcg = 0, n = 0, compat = 0;
  for (const { c, docs } of modeResults) {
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
    recall_at_5: Number((sumR / n).toFixed(4)),
    precision_at_5: Number((sumP5 / n).toFixed(4)),
    precision_at_r: Number((sumPR / n).toFixed(4)),
    mrr: Number((sumMrr / n).toFixed(4)),
    ndcg_at_5: Number((sumNdcg / n).toFixed(4)),
    compat_accuracy: Number((compat / modeResults.length).toFixed(4)),
  };
}

const modeA = [], modeB = [], modeC = [];
const ceLatencies = [];

for (const c of cases) {
  const { results: cands } = await hybridRetrieve({
    query: c.input,
    embedder,
    indexData,
    filters: c.vehicle_context,
    config: DEFAULT_CONFIG.retrieval,
  });

  modeA.push({ c, docs: dedupByDoc(cands, 5).map((x) => x.record.metadata.document_id) });
  modeB.push({ c, docs: rerankCandidates({ query: c.input, candidates: cands, topK: 5 }).map((x) => x.record.metadata.document_id) });

  const t0 = performance.now();
  const ceTop = await crossEncoderRerank(c.input, cands, 5);
  ceLatencies.push(performance.now() - t0);
  modeC.push({ c, docs: ceTop.map((x) => x.record.metadata.document_id) });
}

ceLatencies.sort((a, b) => a - b);
console.log(JSON.stringify({
  ce_load_ms: ceLoadMs,
  ce_avg_rerank_ms: Number((ceLatencies.reduce((a, b) => a + b, 0) / ceLatencies.length).toFixed(2)),
  ce_p95_rerank_ms: Number(ceLatencies[Math.ceil(0.95 * ceLatencies.length) - 1].toFixed(2)),
  rss_mb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
  A_no_extra_rerank: evalMetrics(modeA),
  B_current_reranker: evalMetrics(modeB),
  C_cross_encoder_minilm_l6_v2: evalMetrics(modeC),
}, null, 2));
