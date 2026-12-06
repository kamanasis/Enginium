import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../config/settings.mjs';
import { validateRuntimeConfig } from '../config/validateEnv.mjs';
import { LocalTechnicalEmbedder } from '../embeddings/provider.mjs';
import { PersistentIndexStore } from '../indexing/store.mjs';
import { OpenAICompatibleProvider, OfflineGroundedFallbackProvider } from '../llm/provider.mjs';
import { askAIMechanic, ConversationMemory } from '../llm/pipeline.mjs';
import { createToolRegistry } from '../tools/registry.mjs';
import { runAgentTurn } from '../agent/orchestrator.mjs';
import { ServiceTelemetry } from '../monitoring/telemetry.mjs';

export function createConfiguredLLMProvider() {
  const mode = process.env.ENGINIUM_LLM_PROVIDER || DEFAULT_CONFIG.llm.provider;
  if (mode === 'openai-compatible') {
    return new OpenAICompatibleProvider({
      modelName: DEFAULT_CONFIG.llm.model,
      timeoutMs: DEFAULT_CONFIG.llm.timeoutMs,
      maxRetries: DEFAULT_CONFIG.llm.maxRetries,
      maxOutputTokens: DEFAULT_CONFIG.llm.maxOutputTokens,
    });
  }
  return new OfflineGroundedFallbackProvider();
}

export function createAiMechanicServer({
  embedder,
  indexData,
  llmProvider,
  sourceRegistryMap,
  rateLimitPerMinute = DEFAULT_CONFIG.llm.rateLimitPerMinute,
  corsOrigins = ['http://localhost:5173'],
  enableRequestLogs = false,
} = {}) {
  const sessions = new Map();
  const rateBuckets = new Map();
  const telemetry = new ServiceTelemetry();
  const tools = createToolRegistry({
    knowledgeRoot: KNOWLEDGE_ROOT,
    embedder,
    indexData,
    sourceRegistryMap,
  });

  function checkRateLimit(clientKey) {
    const now = Date.now();
    const recent = (rateBuckets.get(clientKey) || []).filter((ts) => now - ts < 60_000);
    if (recent.length >= rateLimitPerMinute) return false;
    recent.push(now);
    rateBuckets.set(clientKey, recent);
    return true;
  }

  return http.createServer(async (req, res) => {
    const requestId = crypto.randomUUID();
    const startMs = performance.now();
    const reqOrigin = req.headers.origin;
    const allowedOrigin = corsOrigins.includes(reqOrigin) ? reqOrigin : corsOrigins[0];

    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Request-Id', requestId);

    res.setTimeout(20_000, () => {
      if (!res.headersSent) {
        res.writeHead(504);
        res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Request timed out.' }));
      }
    });

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200);
      res.end(JSON.stringify({
        ok: true,
        service: 'enginium-ai-service',
        request_id: requestId,
        model: llmProvider.getModelInfo(),
      }));
      return;
    }

    if (req.method === 'GET' && req.url === '/v1/ai-mechanic/metrics') {
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, request_id: requestId, metrics: telemetry.snapshot() }));
      return;
    }

    if (req.method === 'POST' && (req.url === '/v1/ai-mechanic/chat' || req.url === '/v1/ai-mechanic/agent')) {
      const isAgentRoute = req.url === '/v1/ai-mechanic/agent';
      const clientIp = req.socket.remoteAddress || 'local';
      if (!checkRateLimit(clientIp)) {
        telemetry.recordOutcome({ requestId, route: req.url, statusCode: 429, latencyMs: Number((performance.now() - startMs).toFixed(2)), logEvents: enableRequestLogs });
        res.writeHead(429);
        res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Rate limit exceeded. Please wait a minute.' }));
        return;
      }

      let rawBody = '';
      let tooLarge = false;
      req.on('data', (chunk) => {
        rawBody += chunk;
        if (rawBody.length > 16_384 && !tooLarge) {
          tooLarge = true;
          telemetry.recordOutcome({ requestId, route: req.url, statusCode: 413, latencyMs: Number((performance.now() - startMs).toFixed(2)), logEvents: enableRequestLogs });
          res.writeHead(413);
          res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Payload too large (max 16 KB).' }));
          req.destroy();
        }
      });

      req.on('end', async () => {
        if (tooLarge) return;
        try {
          const body = JSON.parse(rawBody || '{}');
          if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 600) {
            telemetry.recordOutcome({ requestId, route: req.url, statusCode: 400, latencyMs: Number((performance.now() - startMs).toFixed(2)), logEvents: enableRequestLogs });
            res.writeHead(400);
            res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Invalid question payload (1-600 chars).' }));
            return;
          }
          if (body.vehicleContext !== undefined && (typeof body.vehicleContext !== 'object' || body.vehicleContext === null || Array.isArray(body.vehicleContext))) {
            res.writeHead(400);
            res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Invalid vehicleContext object.' }));
            return;
          }

          const rawSession = typeof body.sessionId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(body.sessionId)
            ? body.sessionId
            : 'default';
          if (!sessions.has(rawSession)) {
            sessions.set(rawSession, new ConversationMemory({
              maxTurns: DEFAULT_CONFIG.llm.maxHistoryTurns,
              maxHistoryChars: DEFAULT_CONFIG.llm.maxHistoryChars,
            }));
          }

          const result = isAgentRoute
            ? await runAgentTurn({
                message: body.question,
                vehicleContext: body.vehicleContext || {},
                diagnosticAnswers: body.diagnosticAnswers || null,
                authorizedServiceHistory: Array.isArray(body.authorizedServiceHistory) ? body.authorizedServiceHistory : null,
                tools,
                llmProvider,
              })
            : await askAIMechanic({
                question: body.question,
                vehicleContext: body.vehicleContext || {},
                embedder,
                indexData,
                llmProvider,
                sourceRegistryMap,
                memory: sessions.get(rawSession),
              });

          const latencyMs = Number((performance.now() - startMs).toFixed(2));
          telemetry.recordOutcome({ requestId, route: req.url, statusCode: 200, result, latencyMs, logEvents: enableRequestLogs });
          res.writeHead(200);
          res.end(JSON.stringify({ ...result, request_id: requestId }));
        } catch {
          const latencyMs = Number((performance.now() - startMs).toFixed(2));
          telemetry.recordOutcome({ requestId, route: req.url, statusCode: 400, latencyMs, logEvents: enableRequestLogs });
          res.writeHead(400);
          res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Malformed request.' }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ status: 'error', request_id: requestId, message: 'Not found' }));
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const envCheck = validateRuntimeConfig(process.env);
  if (!envCheck.valid) {
    console.error('Startup configuration validation failed:', envCheck.errors);
    process.exit(1);
  }
  const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
  const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);
  const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
  const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));
  const llmProvider = createConfiguredLLMProvider();

  const server = createAiMechanicServer({
    embedder,
    indexData,
    llmProvider,
    sourceRegistryMap,
    rateLimitPerMinute: envCheck.config.rateLimitPerMinute,
    corsOrigins: envCheck.config.corsOrigins,
    enableRequestLogs: true,
  });
  server.listen(envCheck.config.port, '127.0.0.1', () => {
    console.log(JSON.stringify({
      ok: true,
      env: envCheck.config.nodeEnv,
      listening: `http://127.0.0.1:${envCheck.config.port}`,
      model: llmProvider.getModelInfo(),
    }));
  });
}
