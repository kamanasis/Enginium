import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { createEmbeddingProvider } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { retrieveEvidencePackage } from '../app/context/assembler.mjs';
import { APPROVED_STATUSES } from '../app/schemas/evidence.mjs';

const PROJECT_ROOT = path.resolve(KNOWLEDGE_ROOT, '..');

const CASES_PATH = path.join(PROJECT_ROOT, 'evaluation', 'retrieval_tests', 'oem_regression_cases.json');
const REPORT_PATH = path.join(PROJECT_ROOT, 'evaluation', 'reports', 'oem_regression_results.json');
const REGISTRY_PATH = path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json');
const PENDING_PATH = path.join(KNOWLEDGE_ROOT, 'source_metadata', 'pending_sources.json');
const REJECTED_PATH = path.join(KNOWLEDGE_ROOT, 'source_metadata', 'rejected_sources.json');

const cases = JSON.parse(fs.readFileSync(CASES_PATH, 'utf8'));
const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
const pending = JSON.parse(fs.readFileSync(PENDING_PATH, 'utf8'));
const rejected = JSON.parse(fs.readFileSync(REJECTED_PATH, 'utf8'));

const sourceRegistryMap = new Map(registry.sources.map((s) => [s.source_id, s]));
const blockedSourceIds = new Set([
  ...pending.pending_sources.map((s) => s.source_id),
  ...rejected.rejected_sources.map((s) => s.source_id),
]);

const embedder = createEmbeddingProvider(process.env);
const store = new PersistentIndexStore(STORAGE_ROOT);
const indexData = store.load(embedder);

function computeDcg(rels) {
  return rels.reduce((acc, rel, idx) => acc + (rel ? 1 / Math.log2(idx + 2) : 0), 0);
}

let recallSum = 0;
let precisionSum = 0;
let precisionRSum = 0;
let mrrSum = 0;
let ndcgSum = 0;
let scoredCount = 0;
let compatPass = 0;
let behaviorPass = 0;
let citationPass = 0;
let factSupportPass = 0;
let unapprovedSourceHits = 0;
let crossContaminationCount = 0;
const latencies = [];
const caseResults = [];

for (const c of cases) {
  const pkg = await retrieveEvidencePackage({
    query: c.input,
    vehicleContext: c.vehicle_context,
    embedder,
    indexData,
    sourceRegistryMap,
    config: DEFAULT_CONFIG.retrieval,
  });

  latencies.push(pkg.latency_ms);
  const top5Docs = pkg.evidence.slice(0, 5).map((e) => e.document_id);
  const excludedSet = new Set(c.expected_excluded || []);
  const leaked = top5Docs.filter((d) => excludedSet.has(d));
  const compatOk = leaked.length === 0;
  if (compatOk) compatPass += 1;
  else crossContaminationCount += 1;

  const statusOk = pkg.retrieval_status === c.expected_status;
  const abstentionOk = Boolean(pkg.insufficient_evidence) === Boolean(c.expected_abstention);
  if (statusOk && abstentionOk) behaviorPass += 1;

  let citationsOk = true;
  for (const e of pkg.evidence) {
    const cit = e.citation || {};
    if (!APPROVED_STATUSES.has(cit.verification_status) || blockedSourceIds.has(cit.source_id)) {
      citationsOk = false;
      unapprovedSourceHits += 1;
    }
    if (!cit.document_id || cit.document_id === 'Unavailable' || !cit.source_id || cit.source_id === 'unavailable') {
      citationsOk = false;
    }
  }
  if (citationsOk) citationPass += 1;

  const combinedText = pkg.evidence.map((e) => e.content).join('\n').toLowerCase();
  const missingFacts = (c.expected_answer_facts || []).filter((f) => !combinedText.includes(String(f).toLowerCase()));
  const factsOk = missingFacts.length === 0;
  if (factsOk) factSupportPass += 1;

  if (c.expected_relevant.length > 0) {
    scoredCount += 1;
    const relSet = new Set(c.expected_relevant);
    const hits = top5Docs.filter((d) => relSet.has(d));
    recallSum += hits.length / relSet.size;
    precisionSum += hits.length / 5;
    const r = Math.min(relSet.size, 5);
    const hitsAtR = top5Docs.slice(0, r).filter((d) => relSet.has(d)).length;
    precisionRSum += hitsAtR / r;
    const firstRank = top5Docs.findIndex((d) => relSet.has(d));
    mrrSum += firstRank === -1 ? 0 : 1 / (firstRank + 1);
    const rels = top5Docs.map((d) => (relSet.has(d) ? 1 : 0));
    const idealRels = Array.from({ length: 5 }, (_, i) => (i < r ? 1 : 0));
    const idcg = computeDcg(idealRels);
    ndcgSum += idcg > 0 ? computeDcg(rels) / idcg : 0;
  }

  caseResults.push({
    id: c.id,
    vehicle_id: c.vehicle_context.vehicle_id,
    status: pkg.retrieval_status,
    top5_docs: top5Docs,
    top1_source_id: pkg.evidence[0]?.citation?.source_id || null,
    compat_ok: compatOk,
    behavior_ok: statusOk && abstentionOk,
    citations_ok: citationsOk,
    facts_ok: factsOk,
    missing_facts: missingFacts,
    leaked_excluded: leaked,
    latency_ms: pkg.latency_ms,
  });
}

// Explicit cross-vehicle contamination probes
const contaminationProbes = [
  { id: 'CONTAM-01', input: 'Engine oil capacity and front tyre pressure', vehicle_context: { vehicle_id: 'classic350', vehicle_type: 'motorcycle' }, forbidden: ['man-re-hunter-350-bs6-om-2026', 'cat-hunter-350', 'man-re-continental-gt-650-bs6-om-2023'] },
  { id: 'CONTAM-02', input: 'Fork oil specification and tubeless tyre pressure', vehicle_context: { vehicle_id: 'hunter-350', vehicle_type: 'motorcycle' }, forbidden: ['man-re-classic-350-jseries-bs6-om', 'cat-classic350'] },
  { id: 'CONTAM-03', input: 'Twin cylinder 648cc oil grade and rear axle torque', vehicle_context: { vehicle_id: 'continental-gt-650', vehicle_type: 'motorcycle' }, forbidden: ['man-re-classic-350-jseries-bs6-om', 'cat-classic350'] },
  { id: 'CONTAM-04', input: 'BS6 Single Disc spark plug gap and chain slack', vehicle_context: { vehicle_id: 'pulsar', vehicle_type: 'motorcycle' }, forbidden: ['man-hero-splendor-plus-fi-om-2021', 'cat-splendor'] },
  { id: 'CONTAM-05', input: 'Splendor Plus FI rear sprocket teeth and drum brake', vehicle_context: { vehicle_id: 'splendor', vehicle_type: 'motorcycle' }, forbidden: ['man-bajaj-pulsar-150-bs6-sd-om-2026', 'cat-pulsar'] },
  { id: 'CONTAM-06', input: 'Activa 6G engine displacement and CVT belt', vehicle_context: { vehicle_id: 'activa', vehicle_type: 'scooter' }, forbidden: ['cat-splendor', 'cat-pulsar', 'mnt-drive-chain'] },
];

const contaminationResults = [];
for (const probe of contaminationProbes) {
  const pkg = await retrieveEvidencePackage({
    query: probe.input,
    vehicleContext: probe.vehicle_context,
    embedder,
    indexData,
    sourceRegistryMap,
    config: DEFAULT_CONFIG.retrieval,
  });
  const docs = pkg.evidence.map((e) => e.document_id);
  const leaked = docs.filter((d) => probe.forbidden.includes(d));
  if (leaked.length > 0) crossContaminationCount += 1;
  contaminationResults.push({ id: probe.id, vehicle_id: probe.vehicle_context.vehicle_id, leaked, passed: leaked.length === 0 });
}

const summary = {
  total_cases: cases.length,
  scored_cases: scoredCount,
  recall_at_5: Number((recallSum / scoredCount).toFixed(4)),
  precision_at_5: Number((precisionSum / scoredCount).toFixed(4)),
  precision_at_r: Number((precisionRSum / scoredCount).toFixed(4)),
  mrr: Number((mrrSum / scoredCount).toFixed(4)),
  ndcg_at_5: Number((ndcgSum / scoredCount).toFixed(4)),
  vehicle_compatibility_accuracy: Number((compatPass / cases.length).toFixed(4)),
  behavior_match_rate: Number((behaviorPass / cases.length).toFixed(4)),
  citation_traceability_rate: Number((citationPass / cases.length).toFixed(4)),
  fact_support_rate: Number((factSupportPass / cases.length).toFixed(4)),
  unapproved_source_retrievals: unapprovedSourceHits,
  cross_vehicle_contamination_failures: crossContaminationCount,
  avg_latency_ms: Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2)),
  max_latency_ms: Number(Math.max(...latencies).toFixed(2)),
  contamination_probes: contaminationResults,
  cases: caseResults,
};

fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
fs.writeFileSync(REPORT_PATH, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  total_cases: summary.total_cases,
  scored_cases: summary.scored_cases,
  recall_at_5: summary.recall_at_5,
  precision_at_5: summary.precision_at_5,
  precision_at_r: summary.precision_at_r,
  mrr: summary.mrr,
  ndcg_at_5: summary.ndcg_at_5,
  vehicle_compatibility_accuracy: summary.vehicle_compatibility_accuracy,
  behavior_match_rate: summary.behavior_match_rate,
  citation_traceability_rate: summary.citation_traceability_rate,
  fact_support_rate: summary.fact_support_rate,
  unapproved_source_retrievals: summary.unapproved_source_retrievals,
  cross_vehicle_contamination_failures: summary.cross_vehicle_contamination_failures,
  avg_latency_ms: summary.avg_latency_ms,
  max_latency_ms: summary.max_latency_ms,
}, null, 2));
