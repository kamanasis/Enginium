import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { STORAGE_ROOT, KNOWLEDGE_ROOT, DEFAULT_CONFIG } from '../app/config/settings.mjs';
import { LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { rerankCandidates } from '../app/ranking/reranker.mjs';
import { hybridRetrieve } from '../app/retrieval/hybrid.mjs';
import { retrieveEvidencePackage } from '../app/context/assembler.mjs';

const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
const store = new PersistentIndexStore(STORAGE_ROOT);
const indexData = store.load(embedder);
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));

test('14. Reranking orders relevant candidates and preserves safety_classification', async () => {
  const { results } = await hybridRetrieve({
    query: 'brake pads squealing and grinding',
    embedder,
    indexData,
    filters: { vehicle_id: 'pulsar', vehicle_type: 'motorcycle' },
  });
  const reranked = rerankCandidates({ query: 'brake pads squealing and grinding', candidates: results, topK: 5 });
  assert.ok(reranked.length > 0);
  assert.ok(reranked[0].rerank_score >= reranked[reranked.length - 1].rerank_score);
  assert.ok(reranked.some((r) => r.safety_classification === 'professional'));
});

test('15. Citation traceability includes source_id, document_id, file_path, and source_location', async () => {
  const pkg = await retrieveEvidencePackage({
    query: 'What is the spark plug gap on Hero Splendor Plus?',
    vehicleContext: { vehicle_id: 'splendor', model: 'Splendor Plus', vehicle_type: 'motorcycle' },
    embedder,
    indexData,
    sourceRegistryMap,
  });
  assert.equal(pkg.insufficient_evidence, false);
  assert.ok(pkg.evidence.length > 0);
  const first = pkg.evidence[0];
  assert.ok(first.citation.source_id && first.citation.source_id !== 'unavailable');
  assert.ok(first.citation.document_id);
  assert.ok(first.citation.file_path.startsWith('knowledge/'));
  assert.ok(first.citation.source_location);
});

test('16. Insufficient evidence and out-of-scope queries are handled cleanly', async () => {
  const carPkg = await retrieveEvidencePackage({
    query: 'How do I replace the timing belt on my sedan car?',
    vehicleContext: {},
    embedder,
    indexData,
    sourceRegistryMap,
  });
  assert.equal(carPkg.retrieval_status, 'out_of_scope');
  assert.equal(carPkg.insufficient_evidence, true);

  const nonsensePkg = await retrieveEvidencePackage({
    query: 'zxqvbnm quantum flux hyperdrive calibration',
    vehicleContext: { vehicle_id: 'splendor', vehicle_type: 'motorcycle' },
    embedder,
    indexData,
    sourceRegistryMap,
  });
  assert.equal(nonsensePkg.retrieval_status, 'insufficient_evidence');
  assert.equal(nonsensePkg.insufficient_evidence, true);
});

test('17. Safety metadata preservation flags critical_stop hazards', async () => {
  const pkg = await retrieveEvidencePackage({
    query: 'petrol smell leaking fuel from tank near hot exhaust',
    vehicleContext: { vehicle_id: 'classic350', vehicle_type: 'motorcycle' },
    embedder,
    indexData,
    sourceRegistryMap,
  });
  assert.equal(pkg.insufficient_evidence, false);
  assert.ok(pkg.evidence.some((e) => e.safety_classification === 'critical_stop'));
  assert.ok(pkg.warnings.some((w) => w.includes('CRITICAL_SAFETY')));
});

test('18. Deterministic reproducibility returns identical ranked chunks and scores', async () => {
  const run1 = await retrieveEvidencePackage({
    query: 'clutch lever stiff and hard to shift gears',
    vehicleContext: { vehicle_id: 'pulsar', vehicle_type: 'motorcycle' },
    embedder,
    indexData,
    sourceRegistryMap,
  });
  const run2 = await retrieveEvidencePackage({
    query: 'clutch lever stiff and hard to shift gears',
    vehicleContext: { vehicle_id: 'pulsar', vehicle_type: 'motorcycle' },
    embedder,
    indexData,
    sourceRegistryMap,
  });
  assert.deepEqual(
    run1.evidence.map((e) => ({ chunk_id: e.chunk_id, score: e.scores.rerank_score })),
    run2.evidence.map((e) => ({ chunk_id: e.chunk_id, score: e.scores.rerank_score })),
  );
});
