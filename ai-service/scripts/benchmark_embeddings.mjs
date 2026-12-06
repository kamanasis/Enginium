import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from '@huggingface/transformers';
import { AI_SERVICE_ROOT, DEFAULT_CONFIG, KNOWLEDGE_ROOT, REPO_ROOT } from '../app/config/settings.mjs';
import { ingestKnowledgeBase } from '../app/ingestion/ingest.mjs';
import { chunkDocuments } from '../app/chunking/chunker.mjs';
import { EmbeddingProvider, LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { retrieveEvidencePackage } from '../app/context/assembler.mjs';

class BenchTransformersProvider extends EmbeddingProvider {
  constructor({ modelId, pooling, queryPrefix = '', dtype = 'q8' }) {
    super({
      providerName: 'transformers-onnx-local',
      modelName: modelId,
      modelVersion: `onnx-${dtype}`,
      dimensions: 384,
      batchSize: 16,
    });
    this.modelId = modelId;
    this.pooling = pooling;
    this.queryPrefix = queryPrefix;
    this.dtype = dtype;
    this.extractor = null;
  }

  async init() {
    if (!this.extractor) {
      this.extractor = await pipeline('feature-extraction', this.modelId, { dtype: this.dtype });
    }
  }

  async embedOne(text) {
    await this.init();
    const out = await this.extractor(text, { pooling: this.pooling, normalize: true });
    return Array.from(out.data);
  }

  async embedQuery(query) {
    return super.embedQuery(this.queryPrefix ? `${this.queryPrefix}${query}` : query);
  }

  async embedDocuments(texts) {
    await this.init();
    const vectors = [];
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      const out = await this.extractor(batch, { pooling: this.pooling, normalize: true });
      const dim = this.dimensions;
      for (let r = 0; r < batch.length; r += 1) {
        vectors.push(Array.from(out.data.slice(r * dim, (r + 1) * dim)));
      }
    }
    return vectors;
  }
}

const ingestion = ingestKnowledgeBase(KNOWLEDGE_ROOT);
const chunks = chunkDocuments(ingestion.documents, DEFAULT_CONFIG.chunking);
const retrievalCases = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'evaluation', 'retrieval_tests', 'retrieval_cases.json'), 'utf8'));
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));

const candidates = [
  { label: 'baseline-ngram-384', provider: new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding) },
  {
    label: 'bge-small-en-v1.5-q8',
    provider: new BenchTransformersProvider({
      modelId: 'Xenova/bge-small-en-v1.5',
      pooling: 'cls',
      queryPrefix: 'Represent this sentence for searching relevant passages: ',
      dtype: 'q8',
    }),
  },
  {
    label: 'all-MiniLM-L6-v2-q8',
    provider: new BenchTransformersProvider({
      modelId: 'Xenova/all-MiniLM-L6-v2',
      pooling: 'mean',
      queryPrefix: '',
      dtype: 'q8',
    }),
  },
];

const results = [];
const tmpDir = path.join(AI_SERVICE_ROOT, 'storage', '_bench_tmp');

for (const cand of candidates) {
  const loadStart = performance.now();
  if (typeof cand.provider.init === 'function') await cand.provider.init();
  const loadMs = Number((performance.now() - loadStart).toFixed(1));

  const store = new PersistentIndexStore(tmpDir);
  const buildStart = performance.now();
  await store.buildAndSave({ chunks, embedder: cand.provider, knowledgeSnapshot: 'bench' });
  const buildMs = Number((performance.now() - buildStart).toFixed(1));
  const indexData = store.load(cand.provider);

  let sumRecall = 0; let sumPrec = 0; let sumMrr = 0; let metricCount = 0;
  let compatPass = 0; let citTotal = 0; let citValid = 0; let passedCases = 0;
  const latencies = [];

  for (const c of retrievalCases) {
    const t0 = performance.now();
    const pkg = await retrieveEvidencePackage({
      query: c.input,
      vehicleContext: c.vehicle_context,
      embedder: cand.provider,
      indexData,
      sourceRegistryMap,
    });
    latencies.push(performance.now() - t0);

    const docIds = pkg.evidence.map((e) => e.document_id);
    const leaked = docIds.filter((id) => (c.expected_excluded || []).includes(id));
    if (leaked.length === 0) compatPass += 1;
    for (const ev of pkg.evidence) {
      citTotal += 1;
      if (ev.citation?.source_id && ev.citation?.document_id) citValid += 1;
    }

    const statusOk = c.expected_status === 'evidence_found_or_insufficient'
      ? ['evidence_found', 'insufficient_evidence'].includes(pkg.retrieval_status)
      : pkg.retrieval_status === c.expected_status;
    if (statusOk && leaked.length === 0) passedCases += 1;

    if (c.expected_relevant && c.expected_relevant.length > 0) {
      metricCount += 1;
      const expSet = new Set(c.expected_relevant);
      const hits = new Set(docIds.filter((id) => expSet.has(id)));
      sumRecall += hits.size / expSet.size;
      sumPrec += docIds.length > 0 ? docIds.filter((id) => expSet.has(id)).length / docIds.length : 0;
      const first = docIds.findIndex((id) => expSet.has(id));
      sumMrr += first >= 0 ? 1 / (first + 1) : 0;
    }
  }

  results.push({
    candidate: cand.label,
    load_ms: loadMs,
    build_390_chunks_ms: buildMs,
    avg_query_ms: Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2)),
    rss_mb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
    passed_cases: `${passedCases}/${retrievalCases.length}`,
    recall_at_5: Number((sumRecall / metricCount).toFixed(4)),
    precision_at_5: Number((sumPrec / metricCount).toFixed(4)),
    mrr: Number((sumMrr / metricCount).toFixed(4)),
    compat_accuracy: Number((compatPass / retrievalCases.length).toFixed(4)),
    citation_traceability: citTotal > 0 ? Number((citValid / citTotal).toFixed(4)) : 1,
  });
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify(results, null, 2));
