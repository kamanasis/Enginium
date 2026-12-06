import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AI_SERVICE_ROOT = path.resolve(__dirname, '../..');
export const REPO_ROOT = path.resolve(AI_SERVICE_ROOT, '..');
export const KNOWLEDGE_ROOT = path.join(REPO_ROOT, 'knowledge');
export const STORAGE_ROOT = path.join(AI_SERVICE_ROOT, 'storage');

const ENV_FILE_PATH = path.join(AI_SERVICE_ROOT, '.env');
if (fs.existsSync(ENV_FILE_PATH) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(ENV_FILE_PATH);
}

export const DEFAULT_CONFIG = {
  indexVersion: '1.0.0',
  chunking: {
    maxChunkChars: 1400,
    minChunkChars: 120,
    overlapChars: 120,
  },
  embedding: {
    provider: process.env.ENGINIUM_EMBEDDING_PROVIDER || 'neural',
    modelName: process.env.ENGINIUM_EMBEDDING_MODEL || 'Xenova/bge-small-en-v1.5',
    modelVersion: 'onnx-q8',
    dimensions: 384,
    batchSize: 16,
    dtype: 'q8',
    pooling: 'cls',
    normalize: true,
    queryPrefix: 'Represent this sentence for searching relevant passages: ',
  },
  ngramEmbedding: {
    provider: 'local-technical-ngram-v1',
    modelName: 'enginium-tech-ngram-384',
    modelVersion: '1.0.0',
    dimensions: 384,
    batchSize: 32,
  },
  retrieval: {
    keywordTopK: 25,
    semanticTopK: 25,
    hybridTopK: 25,
    finalTopK: 5,
    rrfK: 60,
    keywordWeight: 0.45,
    semanticWeight: 0.55,
    minEvidenceScore: 0.012,
    minSemanticOnlyScore: 0.62,
  },
  llm: {
    provider: process.env.ENGINIUM_LLM_PROVIDER || 'offline-grounded-test-provider',
    model: process.env.ENGINIUM_LLM_MODEL || 'deterministic-evidence-synthesizer-v1',
    maxInputTokens: 3200,
    maxOutputTokens: 700,
    timeoutMs: 15000,
    maxRetries: 1,
    maxHistoryTurns: 4,
    maxHistoryChars: 2000,
    rateLimitPerMinute: 30,
  },
};
