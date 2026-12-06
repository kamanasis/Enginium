import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { validateRuntimeConfig } from '../app/config/validateEnv.mjs';
import { LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { OfflineGroundedFallbackProvider } from '../app/llm/provider.mjs';
import { createAiMechanicServer } from '../app/api/server.mjs';

const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));
const llmProvider = new OfflineGroundedFallbackProvider();

test('Prod-1: Startup env validator rejects missing production API key & wildcard CORS', () => {
  const missingKey = validateRuntimeConfig({
    NODE_ENV: 'production',
    ENGINIUM_LLM_PROVIDER: 'openai-compatible',
    ENGINIUM_LLM_BASE_URL: 'https://api.openai.com/v1',
    ENGINIUM_CORS_ORIGIN: 'https://enginium.example.com',
  });
  assert.equal(missingKey.valid, false);

  const wildcardCors = validateRuntimeConfig({
    NODE_ENV: 'production',
    ENGINIUM_LLM_PROVIDER: 'offline-grounded-test-provider',
    ENGINIUM_CORS_ORIGIN: '*',
  });
  assert.equal(wildcardCors.valid, false);

  const ok = validateRuntimeConfig({
    NODE_ENV: 'production',
    ENGINIUM_LLM_PROVIDER: 'openai-compatible',
    ENGINIUM_LLM_API_KEY: 'test-placeholder',
    ENGINIUM_CORS_ORIGIN: 'https://enginium.example.com',
  });
  assert.equal(ok.valid, true);
});

test('Prod-2: API server sets security headers, X-Request-Id, rejects >16KB payloads, and records metrics', async () => {
  const server = createAiMechanicServer({
    embedder,
    indexData,
    llmProvider,
    sourceRegistryMap,
    corsOrigins: ['https://enginium.example.com'],
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const health = await fetch(`http://127.0.0.1:${port}/health`, {
      headers: { Origin: 'https://enginium.example.com' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('access-control-allow-origin'), 'https://enginium.example.com');
    assert.ok(health.headers.get('x-request-id'));

    // Reject oversized >16KB payload
    const huge = await fetch(`http://127.0.0.1:${port}/v1/ai-mechanic/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'x'.repeat(20_000) }),
    });
    assert.equal(huge.status, 413);

    // Valid request increments telemetry
    const okRes = await fetch(`http://127.0.0.1:${port}/v1/ai-mechanic/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Show me the spark plug', vehicleContext: { vehicle_id: 'splendor' } }),
    });
    assert.equal(okRes.status, 200);

    const metrics = await fetch(`http://127.0.0.1:${port}/v1/ai-mechanic/metrics`).then((r) => r.json());
    assert.equal(metrics.ok, true);
    assert.ok(metrics.metrics.requests_total >= 2);
    assert.ok(metrics.metrics.tool_calls_total >= 1);
  } finally {
    server.close();
  }
});
