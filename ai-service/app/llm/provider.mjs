export class ProviderError extends Error {
  constructor(message, { code = 'PROVIDER_ERROR', statusCode = 502, retryable = false } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export function redactSecrets(text) {
  return String(text || '')
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[a-zA-Z0-9._-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/(api_key|apikey|token|secret)=[^\s&"']+/gi, '$1=[REDACTED]');
}

export function normalizeProviderError(err) {
  if (err instanceof ProviderError) return err;
  if (err?.name === 'AbortError') {
    return new ProviderError('LLM request timed out or was cancelled.', {
      code: 'TIMEOUT',
      statusCode: 504,
      retryable: true,
    });
  }
  const msg = redactSecrets(err?.message || 'LLM provider unavailable');
  if (/429|rate limit/i.test(msg)) {
    return new ProviderError('Rate limit reached. Please retry shortly.', {
      code: 'RATE_LIMITED',
      statusCode: 429,
      retryable: true,
    });
  }
  if (/401|403|api key|unauthorized/i.test(msg)) {
    return new ProviderError('Provider authentication configuration error.', {
      code: 'AUTH_ERROR',
      statusCode: 500,
      retryable: false,
    });
  }
  return new ProviderError('AI service temporarily unavailable.', {
    code: 'PROVIDER_UNAVAILABLE',
    statusCode: 503,
    retryable: true,
  });
}

/**
 * Provider-independent LLM interface supporting text, structured JSON, streaming,
 * token usage reporting, timeouts, retries, rate-limit normalization, and cancellation.
 */
export class LLMProvider {
  constructor({ providerName, modelName, timeoutMs = 15000, maxRetries = 1, maxOutputTokens = 700 }) {
    this.providerName = providerName;
    this.modelName = modelName;
    this.timeoutMs = timeoutMs;
    this.maxRetries = maxRetries;
    this.maxOutputTokens = maxOutputTokens;
  }

  getModelInfo() {
    return { provider: this.providerName, model: this.modelName };
  }

  async _callProvider(_params) {
    throw new Error('_callProvider must be implemented by subclass');
  }

  async generateResponse({ messages, signal, maxOutputTokens }) {
    return this._executeWithRetry(
      (innerSignal) => this._callProvider({ messages, jsonMode: false, signal: innerSignal, maxOutputTokens: maxOutputTokens || this.maxOutputTokens }),
      signal,
    );
  }

  async generateStructuredResponse({ messages, signal, maxOutputTokens }) {
    const res = await this._executeWithRetry(
      (innerSignal) => this._callProvider({ messages, jsonMode: true, signal: innerSignal, maxOutputTokens: maxOutputTokens || this.maxOutputTokens }),
      signal,
    );
    let parsed;
    const rawText = String(res.text || '').trim();
    if (!rawText) {
      throw new ProviderError('Model returned an empty response.', {
        code: 'EMPTY_OUTPUT',
        statusCode: 502,
        retryable: true,
      });
    }
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      throw new ProviderError('Model returned malformed structured JSON.', {
        code: 'MALFORMED_OUTPUT',
        statusCode: 502,
        retryable: true,
      });
    }
    return { data: parsed, usage: res.usage, model: this.getModelInfo() };
  }

  async *streamResponse({ messages, signal, maxOutputTokens }) {
    const res = await this.generateResponse({ messages, signal, maxOutputTokens });
    const words = String(res.text || '').split(/(\s+)/);
    for (const token of words) {
      if (signal?.aborted) throw normalizeProviderError({ name: 'AbortError' });
      yield token;
    }
  }

  async _executeWithRetry(fn, externalSignal) {
    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      if (externalSignal?.aborted) {
        throw normalizeProviderError({ name: 'AbortError' });
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener?.('abort', onExternalAbort, { once: true });

      try {
        const result = await fn(controller.signal);
        clearTimeout(timer);
        return result;
      } catch (err) {
        clearTimeout(timer);
        const normalized = normalizeProviderError(err);
        lastError = normalized;
        if (!normalized.retryable || attempt === this.maxRetries) {
          throw normalized;
        }
        const backoffMs = Math.min(1500, 150 * (2 ** attempt) + Math.floor(Math.random() * 100));
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      } finally {
        externalSignal?.removeEventListener?.('abort', onExternalAbort);
      }
    }
    throw lastError;
  }
}

/**
 * Hosted or Local OpenAI-Compatible Chat Completions Adapter (supports OpenAI, Groq,
 * Together, or local Ollama at http://127.0.0.1:11434/v1/chat/completions).
 * Credentials remain strictly server-side via environment variables.
 */
export class OpenAICompatibleProvider extends LLMProvider {
  constructor({
    providerName = 'openai-compatible',
    modelName = process.env.ENGINIUM_LLM_MODEL || 'gpt-4o-mini',
    baseUrl = process.env.ENGINIUM_LLM_BASE_URL || 'https://api.openai.com/v1',
    apiKey = process.env.ENGINIUM_LLM_API_KEY || process.env.OPENAI_API_KEY || '',
    timeoutMs = 15000,
    maxRetries = 1,
    maxOutputTokens = 700,
    temperature = 0.2,
  } = {}) {
    super({ providerName, modelName, timeoutMs, maxRetries, maxOutputTokens });
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.temperature = Math.min(0.4, Math.max(0, Number(temperature) || 0.2));
  }

  async _callProvider({ messages, jsonMode, signal, maxOutputTokens }) {
    if (!this.apiKey && !this.baseUrl.includes('127.0.0.1') && !this.baseUrl.includes('localhost')) {
      throw new ProviderError('Missing server-side LLM API key.', {
        code: 'AUTH_ERROR',
        statusCode: 500,
        retryable: false,
      });
    }

    const headers = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    const resp = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: this.modelName,
        messages,
        temperature: this.temperature,
        max_tokens: maxOutputTokens,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!resp.ok) {
      const isAuth = resp.status === 401 || resp.status === 403;
      throw new ProviderError(`HTTP ${resp.status}`, {
        code: resp.status === 429 ? 'RATE_LIMITED' : isAuth ? 'AUTH_ERROR' : 'PROVIDER_UNAVAILABLE',
        statusCode: resp.status,
        retryable: resp.status === 429 || resp.status >= 500,
      });
    }

    const json = await resp.json();
    const text = json?.choices?.[0]?.message?.content || '';
    const usage = {
      prompt_tokens: json?.usage?.prompt_tokens ?? 0,
      completion_tokens: json?.usage?.completion_tokens ?? 0,
      total_tokens: json?.usage?.total_tokens ?? 0,
    };
    return { text, usage };
  }
}

/**
 * Offline deterministic evidence-grounded synthesizer used strictly for automated tests
 * and offline evaluation when no hosted API key or local Ollama server is running.
 * Never fabricates specs or citations; constructs structured JSON exclusively from <evidence_context>.
 */
export class OfflineGroundedFallbackProvider extends LLMProvider {
  constructor() {
    super({
      providerName: 'offline-grounded-test-provider',
      modelName: 'deterministic-evidence-synthesizer-v1',
      timeoutMs: 5000,
      maxRetries: 0,
    });
  }

  async _callProvider({ messages }) {
    const userMsg = messages[messages.length - 1]?.content || '';
    const evMatch = userMsg.match(/<evidence_context>\n([\s\S]*?)\n<\/evidence_context>/);
    const qMatch = userMsg.match(/<user_question>\n([\s\S]*?)\n<\/user_question>/);
    const evidence = evMatch ? JSON.parse(evMatch[1]) : [];
    const question = qMatch ? qMatch[1] : '';

    const sources = evidence.slice(0, 3).map((e) => ({
      source_id: e.source_id,
      document_id: e.document_id,
      chunk_id: e.chunk_id,
      title: e.title,
      location: e.location || 'Unavailable',
    }));

    const hasSafety = evidence.some((e) => e.safety_classification === 'critical_stop' || e.safety_classification === 'professional');
    const top = evidence[0];
    const firstLines = top ? String(top.content || '').split('\n').slice(1, 4).join(' ') : '';

    const payload = {
      status: 'success',
      answer_type: top?.document_id?.startsWith('trb-')
        ? 'troubleshooting'
        : top?.document_id?.startsWith('mnt-')
          ? 'maintenance'
          : top?.document_id?.startsWith('saf-')
            ? 'safety_stop'
            : 'component_explanation',
      direct_answer: top
        ? `Based on ${top.title} (${top.location}), ${firstLines}`.slice(0, 400)
        : 'Verified information is unavailable for this request.',
      summary: top ? `Grounded summary from ${top.title}.` : 'Insufficient verified evidence.',
      possible_causes: top
        ? [{ cause: top.title, explanation: 'Matched retrieved Enginium knowledge.', evidence_ids: [top.chunk_id] }]
        : [],
      follow_up_questions: ['Can you confirm your exact motorcycle or scooter model and when the symptom occurs?'],
      safe_checks: ['Ensure the vehicle is parked on level ground with the engine off and cool before visual inspection.'],
      recommended_actions: ['Consult your official owner manual or a qualified technician if unsure.'],
      safety_warnings: hasSafety
        ? ['Safety-critical or workshop-level component involved. Do not ride if unsafe; consult a qualified technician.']
        : [],
      professional_help_required: hasSafety,
      sources,
      uncertainty: {
        is_insufficient_evidence: evidence.length === 0,
        explanation: evidence.length === 0 ? 'No matching verified evidence retrieved.' : null,
      },
    };

    const promptChars = messages.reduce((acc, m) => acc + String(m.content || '').length, 0);
    const text = JSON.stringify(payload);
    return {
      text,
      usage: {
        prompt_tokens: Math.ceil(promptChars / 4),
        completion_tokens: Math.ceil(text.length / 4),
        total_tokens: Math.ceil((promptChars + text.length) / 4),
      },
    };
  }
}

export function createLLMProvider(env = process.env) {
  const enabled = String(env.ENGINIUM_LLM_ENABLED ?? 'true').toLowerCase() !== 'false';
  const mode = (env.ENGINIUM_LLM_PROVIDER || 'offline-grounded-test-provider').toLowerCase();
  if (!enabled || mode === 'offline-grounded-test-provider' || mode === 'offline') {
    return new OfflineGroundedFallbackProvider();
  }
  if (mode === 'openai-compatible') {
    return new OpenAICompatibleProvider({
      modelName: env.ENGINIUM_LLM_MODEL || 'gpt-4o-mini',
      baseUrl: env.ENGINIUM_LLM_BASE_URL || 'https://api.openai.com/v1',
      apiKey: env.ENGINIUM_LLM_API_KEY || env.OPENAI_API_KEY || '',
      timeoutMs: Number(env.ENGINIUM_LLM_TIMEOUT_MS || env.ENGINIUM_LLM_TIMEOUT || 15000),
      maxRetries: Number(env.ENGINIUM_LLM_MAX_RETRIES ?? 1),
      maxOutputTokens: Number(env.ENGINIUM_LLM_MAX_OUTPUT_TOKENS || 700),
      temperature: Number(env.ENGINIUM_LLM_TEMPERATURE ?? 0.2),
    });
  }
  throw new Error(`Unsupported ENGINIUM_LLM_PROVIDER: "${mode}". Expected "offline-grounded-test-provider" or "openai-compatible".`);
}
