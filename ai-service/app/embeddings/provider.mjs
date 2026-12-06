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
  constructor(config = DEFAULT_CONFIG.embedding) {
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

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
}
