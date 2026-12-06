import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_ROOT, DEFAULT_CONFIG } from '../app/config/settings.mjs';
import { LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { keywordRetrieve } from '../app/retrieval/keyword.mjs';
import { semanticRetrieve } from '../app/retrieval/semantic.mjs';
import { hybridRetrieve } from '../app/retrieval/hybrid.mjs';
import { evaluateRecordCompatibility } from '../app/metadata/filter.mjs';

const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
const store = new PersistentIndexStore(STORAGE_ROOT);
const indexData = store.load(embedder);

test('9. Keyword retrieval matches scooter CVT grinding terminology', () => {
  const hits = keywordRetrieve({
    query: 'my scooter makes a grinding sound when accelerating',
    indexData,
    filters: { vehicle_id: 'activa', vehicle_type: 'scooter' },
    topK: 5,
  });
  assert.ok(hits.length > 0);
  const ids = hits.map((h) => h.record.metadata.document_id);
  assert.ok(ids.includes('trb-scooter-cvt') || ids.some((id) => id.includes('variator') || id.includes('v-belt') || id.includes('centrifugal-clutch')));
});

test('10. Semantic retrieval returns relevant motorcycle starting passages', async () => {
  const hits = await semanticRetrieve({
    query: 'bike cranks slowly on cold morning and struggles to start',
    embedder,
    indexData,
    filters: { vehicle_id: 'splendor', vehicle_type: 'motorcycle' },
    topK: 5,
  });
  assert.ok(hits.length > 0);
  assert.ok(hits[0].semantic_score > 0);
});

test('11. Hybrid retrieval merges keyword + semantic and preserves both scores', async () => {
  const { results, keywordCount, semanticCount } = await hybridRetrieve({
    query: 'spark plug gap and cold start trouble',
    embedder,
    indexData,
    filters: { vehicle_id: 'splendor', vehicle_type: 'motorcycle' },
    config: DEFAULT_CONFIG.retrieval,
  });
  assert.ok(keywordCount > 0);
  assert.ok(semanticCount > 0);
  assert.ok(results.length > 0);
  assert.ok(results[0].fused_score > 0);
  assert.ok('keyword_score' in results[0]);
  assert.ok('semantic_score' in results[0]);
});

test('12 & 13. Metadata and vehicle/generation filtering excludes incompatible platforms', () => {
  // Scooter query must exclude motorcycle-only chain maintenance
  const chainForScooter = evaluateRecordCompatibility(
    { verification_status: 'enginium_catalogue', vehicle_types: ['motorcycle'], vehicle_models: ['splendor', 'pulsar'] },
    { vehicle_id: 'activa', vehicle_type: 'scooter' },
  );
  assert.equal(chainForScooter.allowed, false);

  // Generation filter must exclude mismatched generation
  const wrongGen = evaluateRecordCompatibility(
    { verification_status: 'verified', vehicle_types: ['motorcycle'], vehicle_models: ['splendor'], vehicle_generation: 'BS6 FI (2020-2023)' },
    { vehicle_id: 'splendor', vehicle_type: 'motorcycle', vehicle_generation: 'BS4 Carburettor' },
  );
  assert.equal(wrongGen.allowed, false);
});
