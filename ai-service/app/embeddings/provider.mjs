import { DEFAULT_CONFIG } from '../config/settings.mjs';

const SYNONYM_EXPAND = {
  cvt: ['variator', 'belt', 'scooter', 'pulley', 'clutch'],
  variator: ['cvt', 'rollers', 'scooter', 'pulley'],
  efi: ['fuel', 'injector', 'throttle', 'pump', 'fi'],
  fi: ['efi', 'injector', 'throttle', 'fuel'],
  knock: ['rattle', 'tapping', 'noise', 'clatter'],
  rattle: ['knock', 'tapping', 'noise', 'chain', 'shield'],
  grinding: ['noise', 'squeal', 'worn', 'clutch', 'brake', 'cvt'],
  shudder: ['vibration', 'clutch', 'cvt', 'belt'],
  hesitation: ['misfire', 'pickup', 'sluggish', 'jerk'],
  misfire: ['spark', 'plug', 'coil', 'hesitation', 'pickup'],
  crank: ['start', 'starter', 'battery', 'turn'],
  dim: ['flicker', 'headlight', 'battery', 'stator', 'charging'],
  spongy: ['soft', 'brake', 'fluid', 'hydraulic'],
  overheat: ['hot', 'heat', 'cooling', 'oil'],
};

function fnv1aHash(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function tokenizeForEmbedding(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const features = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    features.push({ term: `w:${w}`, weight: 1.0 });
    if (SYNONYM_EXPAND[w]) {
      for (const syn of SYNONYM_EXPAND[w]) {
        features.push({ term: `s:${syn}`, weight: 0.45 });
      }
    }
    if (i + 1 < words.length) {
      features.push({ term: `bg:${w}_${words[i + 1]}`, weight: 0.7 });
    }
    if (w.length >= 4) {
      for (let j = 0; j <= w.length - 3; j += 1) {
        features.push({ term: `c3:${w.slice(j, j + 3)}`, weight: 0.25 });
      }
    }
  }
  return features;
}

function l2Normalize(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  for (let i = 0; i < vec.length; i += 1) vec[i] = Number((vec[i] / norm).toFixed(6));
  return vec;
}

/**
 * Abstract EmbeddingProvider contract with batching and retry support.
 */
export class EmbeddingProvider {
  constructor({ providerName, modelName, modelVersion, dimensions, batchSize = 32, maxRetries = 2 }) {
    this.providerName = providerName;
    this.modelName = modelName;
    this.modelVersion = modelVersion;
    this.dimensions = dimensions;
    this.batchSize = batchSize;
    this.maxRetries = maxRetries;
  }

  async embedOne(_text) {
    throw new Error('embedOne must be implemented by subclass');
  }

  async embedQuery(query) {
    if (typeof query !== 'string' || !query.trim()) {
      throw new Error('Query must be a non-empty string');
    }
    return this._withRetry(() => this.embedOne(query));
  }

  async embedDocuments(texts) {
    if (!Array.isArray(texts)) throw new Error('texts must be an array');
    const vectors = [];
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      const batchVecs = await this._withRetry(async () => Promise.all(batch.map((t) => this.embedOne(t))));
      for (const v of batchVecs) {
        if (v.length !== this.dimensions) {
          throw new Error(`Embedding dimension mismatch: expected ${this.dimensions}, got ${v.length}`);
        }
        vectors.push(v);
      }
    }
    return vectors;
  }

  async _withRetry(fn) {
    let lastErr;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  }

  getMetadata() {
    return {
      provider: this.providerName,
      model: this.modelName,
      version: this.modelVersion,
      dimensions: this.dimensions,
    };
  }
}

/**
 * Deterministic, offline, zero-external-API 384-d technical feature-hashed embedder.
 * Suitable for local/CI reproducibility and baseline semantic similarity without
 * sending user data to external third-party embedding APIs.
 */
export class LocalTechnicalEmbedder extends EmbeddingProvider {
  constructor(config = DEFAULT_CONFIG.ngramEmbedding) {
    super({
      providerName: config.provider,
      modelName: config.modelName,
      modelVersion: config.modelVersion,
      dimensions: config.dimensions,
      batchSize: config.batchSize,
    });
  }

  async embedOne(text) {
    const vec = new Float64Array(this.dimensions);
    const features = tokenizeForEmbedding(text);
    for (const { term, weight } of features) {
      const idx = fnv1aHash(term, 2166136261) % this.dimensions;
      const sign = (fnv1aHash(term, 16777619) & 1) === 0 ? 1 : -1;
      vec[idx] += sign * weight;
    }
    return l2Normalize(Array.from(vec));
  }
}

/**
 * Deterministic mock embedder for offline unit tests.
 */
export class MockEmbeddingProvider extends EmbeddingProvider {
  constructor(dimensions = 16) {
    super({
      providerName: 'mock-embedder',
      modelName: 'mock-v1',
      modelVersion: '0.0.1',
      dimensions,
      batchSize: 8,
    });
  }

  async embedOne(text) {
    const vec = new Array(this.dimensions).fill(0);
    const words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
    for (const w of words) {
      vec[fnv1aHash(w) % this.dimensions] += 1;
    }
    return l2Normalize(vec);
  }
}

/**
 * Local ONNX neural bi-encoder provider using @huggingface/transformers.
 * Default: Xenova/bge-small-en-v1.5 (384-d, MIT license, q8 quantized).
 * Loads model once per instance and validates every output vector.
 */
export class NeuralEmbeddingProvider extends EmbeddingProvider {
  constructor(config = DEFAULT_CONFIG.embedding) {
    const modelName = config.modelName || 'Xenova/bge-small-en-v1.5';
    const isMiniLm = modelName.toLowerCase().includes('minilm');
    super({
      providerName: 'neural',
      modelName,
      modelVersion: config.modelVersion || 'onnx-q8',
      dimensions: config.dimensions || 384,
      batchSize: config.batchSize || 16,
      maxRetries: 1,
    });
    this.dtype = config.dtype || 'q8';
    this.pooling = config.pooling || (isMiniLm ? 'mean' : 'cls');
    this.normalize = config.normalize !== false;
    this.queryPrefix = config.queryPrefix !== undefined
      ? config.queryPrefix
      : (isMiniLm ? '' : 'Represent this sentence for searching relevant passages: ');
    this._extractorPromise = null;
  }

  async _getExtractor() {
    if (!this._extractorPromise) {
      this._extractorPromise = (async () => {
        try {
          const { pipeline } = await import('@huggingface/transformers');
          return await pipeline('feature-extraction', this.modelName, { dtype: this.dtype });
        } catch (err) {
          this._extractorPromise = null;
          throw new Error(`Failed to initialize neural embedding model "${this.modelName}": ${err.message}`);
        }
      })();
    }
    return this._extractorPromise;
  }

  _validateVector(vec) {
    if (!Array.isArray(vec) || vec.length !== this.dimensions) {
      throw new Error(`Invalid embedding vector length: expected ${this.dimensions}, got ${vec?.length}`);
    }
    let sumSq = 0;
    for (let i = 0; i < vec.length; i += 1) {
      if (!Number.isFinite(vec[i])) {
        throw new Error(`Invalid non-finite value in embedding vector at index ${i}`);
      }
      sumSq += vec[i] * vec[i];
    }
    if (sumSq <= 0) {
      throw new Error('Zero-norm embedding vector generated');
    }
    return vec;
  }

  async embedOne(text) {
    const extractor = await this._getExtractor();
    const out = await extractor(text, { pooling: this.pooling, normalize: this.normalize });
    return this._validateVector(Array.from(out.data));
  }

  async embedQuery(query) {
    if (typeof query !== 'string' || !query.trim()) {
      throw new Error('Query must be a non-empty string');
    }
    const prefixed = this.queryPrefix ? `${this.queryPrefix}${query}` : query;
    return this._withRetry(() => this.embedOne(prefixed));
  }

  async embedDocuments(texts) {
    if (!Array.isArray(texts)) throw new Error('texts must be an array');
    const extractor = await this._getExtractor();
    const vectors = [];
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      const out = await this._withRetry(() =>
        extractor(batch, { pooling: this.pooling, normalize: this.normalize }),
      );
      for (let r = 0; r < batch.length; r += 1) {
        const slice = Array.from(out.data.slice(r * this.dimensions, (r + 1) * this.dimensions));
        vectors.push(this._validateVector(slice));
      }
    }
    return vectors;
  }

  getMetadata() {
    return {
      ...super.getMetadata(),
      pooling: this.pooling,
      normalize: this.normalize,
      query_prefix: Boolean(this.queryPrefix),
    };
  }
}

export function createEmbeddingProvider(env = process.env) {
  const providerType = (env.ENGINIUM_EMBEDDING_PROVIDER || DEFAULT_CONFIG.embedding.provider || 'neural').toLowerCase();
  if (providerType === 'ngram' || providerType === 'local-technical-ngram-v1') {
    return new LocalTechnicalEmbedder(DEFAULT_CONFIG.ngramEmbedding);
  }
  if (providerType === 'neural' || providerType === 'transformers') {
    return new NeuralEmbeddingProvider({
      ...DEFAULT_CONFIG.embedding,
      modelName: env.ENGINIUM_EMBEDDING_MODEL || DEFAULT_CONFIG.embedding.modelName,
    });
  }
  throw new Error(`Unsupported ENGINIUM_EMBEDDING_PROVIDER: "${providerType}". Expected "neural" or "ngram".`);
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
}
