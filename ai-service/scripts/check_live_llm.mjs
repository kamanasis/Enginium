import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { createEmbeddingProvider } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { createLLMProvider } from '../app/llm/provider.mjs';
import { askAIMechanic } from '../app/llm/pipeline.mjs';

const providerMode = (process.env.ENGINIUM_LLM_PROVIDER || 'offline-grounded-test-provider').toLowerCase();
const enabled = String(process.env.ENGINIUM_LLM_ENABLED ?? 'true').toLowerCase() !== 'false';
const baseUrl = process.env.ENGINIUM_LLM_BASE_URL || 'https://api.openai.com/v1';
const hasKey = Boolean(process.env.ENGINIUM_LLM_API_KEY || process.env.OPENAI_API_KEY);
const isLocal = baseUrl.includes('127.0.0.1') || baseUrl.includes('localhost');

if (!enabled || providerMode !== 'openai-compatible' || (!hasKey && !isLocal)) {
  console.log(JSON.stringify({
    status: 'NOT_RUN',
    reason: 'Live OpenAI-compatible credentials are not configured or live mode is disabled.',
    configured_provider: providerMode,
    llm_enabled: enabled,
    has_api_key: hasKey,
    endpoint: baseUrl,
  }, null, 2));
  process.exit(0);
}

const embedder = createEmbeddingProvider(process.env);
const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));
const llmProvider = createLLMProvider(process.env);

const res = await askAIMechanic({
  question: 'What is a spark plug and what does it do on Hero Splendor Plus?',
  vehicleContext: { vehicle_id: 'splendor', vehicle_type: 'motorcycle' },
  embedder,
  indexData,
  llmProvider,
  sourceRegistryMap,
});

console.log(JSON.stringify({
  status: res.status,
  response_mode: res.metadata?.response_mode,
  model: res.metadata?.model,
  citations_count: res.sources?.length ?? 0,
  usage: res.metadata?.usage,
  latency_ms: res.metadata?.latency_ms,
  error_code: res.metadata?.error_code || null,
}, null, 2));
