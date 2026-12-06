import fs from 'node:fs';
import path from 'node:path';
import { AI_SERVICE_ROOT, DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { retrieveEvidencePackage } from '../app/context/assembler.mjs';

const questions = JSON.parse(fs.readFileSync(path.join(AI_SERVICE_ROOT, 'evaluation', 'retrieval_questions.json'), 'utf8'));
const expectedMap = JSON.parse(fs.readFileSync(path.join(AI_SERVICE_ROOT, 'evaluation', 'expected_relevant_documents.json'), 'utf8'));
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));

const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
const store = new PersistentIndexStore(STORAGE_ROOT);
const indexData = store.load(embedder);

function computeNdcg(retrievedDocIds, expectedSet) {
  let dcg = 0;
  const seen = new Set();
  retrievedDocIds.forEach((docId, idx) => {
    if (expectedSet.has(docId) && !seen.has(docId)) {
      seen.add(docId);
      dcg += 1 / Math.log2(idx + 2);
    }
  });
  let idcg = 0;
  const idealHits = Math.min(expectedSet.size, retrievedDocIds.length);
  for (let i = 0; i < idealHits; i += 1) {
    idcg += 1 / Math.log2(i + 2);
  }
  return idcg === 0 ? 0 : dcg / idcg;
}

const perQuery = [];
let sumRecall = 0;
let sumPrecision = 0;
let sumMrr = 0;
let sumNdcg = 0;
let evidenceQueryCount = 0;
let compatCorrect = 0;
let citationTotal = 0;
let citationValid = 0;
let behaviorMatches = 0;

for (const q of questions) {
  const exp = expectedMap[q.id];
  const pkg = await retrieveEvidencePackage({
    query: q.query,
    vehicleContext: q.vehicle_context,
    embedder,
    indexData,
    sourceRegistryMap,
    config: DEFAULT_CONFIG.retrieval,
  });

  const behaviorMatched = pkg.retrieval_status === exp.expected_behavior;
  if (behaviorMatched) behaviorMatches += 1;

  const retrievedDocIds = pkg.evidence.map((e) => e.document_id);
  const excludedSet = new Set(exp.expected_excluded_doc_ids || []);
  const leakedExcluded = retrievedDocIds.filter((id) => excludedSet.has(id));
  if (leakedExcluded.length === 0) compatCorrect += 1;

  for (const ev of pkg.evidence) {
    citationTotal += 1;
    if (ev.citation?.source_id && ev.citation?.document_id && ev.citation?.file_path?.startsWith('knowledge/')) {
      citationValid += 1;
    }
  }

  let recall = null;
  let precision = null;
  let mrr = null;
  let ndcg = null;

  if (exp.expected_behavior === 'evidence_found') {
    evidenceQueryCount += 1;
    const expectedSet = new Set(exp.expected_relevant_doc_ids);
    const uniqueRetrievedRelevant = new Set(retrievedDocIds.filter((id) => expectedSet.has(id)));
    recall = expectedSet.size > 0 ? uniqueRetrievedRelevant.size / expectedSet.size : 0;
    const relevantSlots = retrievedDocIds.filter((id) => expectedSet.has(id)).length;
    precision = retrievedDocIds.length > 0 ? relevantSlots / retrievedDocIds.length : 0;

    const firstHitIdx = retrievedDocIds.findIndex((id) => expectedSet.has(id));
    mrr = firstHitIdx >= 0 ? 1 / (firstHitIdx + 1) : 0;
    ndcg = computeNdcg(retrievedDocIds, expectedSet);

    sumRecall += recall;
    sumPrecision += precision;
    sumMrr += mrr;
    sumNdcg += ndcg;
  }

  perQuery.push({
    id: q.id,
    category: q.category,
    expected_behavior: exp.expected_behavior,
    actual_behavior: pkg.retrieval_status,
    behavior_matched: behaviorMatched,
    retrieved_doc_ids: retrievedDocIds,
    leaked_excluded_ids: leakedExcluded,
    recall_at_5: recall !== null ? Number(recall.toFixed(4)) : null,
    precision_at_5: precision !== null ? Number(precision.toFixed(4)) : null,
    mrr: mrr !== null ? Number(mrr.toFixed(4)) : null,
    ndcg_at_5: ndcg !== null ? Number(ndcg.toFixed(4)) : null,
    latency_ms: pkg.latency_ms,
  });
}

const latencies = perQuery.map((r) => r.latency_ms);
const avgLatency = latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length);

const report = {
  evaluation_date: '2026-11-30',
  embedding_model: indexData.manifest.embedding,
  total_questions: questions.length,
  evidence_questions: evidenceQueryCount,
  metrics: {
    recall_at_5: Number((sumRecall / Math.max(1, evidenceQueryCount)).toFixed(4)),
    precision_at_5: Number((sumPrecision / Math.max(1, evidenceQueryCount)).toFixed(4)),
    mrr: Number((sumMrr / Math.max(1, evidenceQueryCount)).toFixed(4)),
    ndcg_at_5: Number((sumNdcg / Math.max(1, evidenceQueryCount)).toFixed(4)),
    vehicle_compatibility_accuracy: Number((compatCorrect / questions.length).toFixed(4)),
    behavior_match_rate: Number((behaviorMatches / questions.length).toFixed(4)),
    citation_traceability_rate: citationTotal > 0 ? Number((citationValid / citationTotal).toFixed(4)) : 1,
    avg_latency_ms: Number(avgLatency.toFixed(2)),
    max_latency_ms: Number(Math.max(...latencies).toFixed(2)),
  },
  per_query_results: perQuery,
};

const outPath = path.join(AI_SERVICE_ROOT, 'evaluation', 'evaluation_report.json');
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report.metrics, null, 2));
