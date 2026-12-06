import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../config/settings.mjs';
import { LocalTechnicalEmbedder } from '../embeddings/provider.mjs';
import { PersistentIndexStore } from '../indexing/store.mjs';
import { OpenAICompatibleProvider, OfflineGroundedFallbackProvider } from '../llm/provider.mjs';
import { askAIMechanic, ConversationMemory } from '../llm/pipeline.mjs';
import { createToolRegistry } from '../tools/registry.mjs';
import { runAgentTurn } from '../agent/orchestrator.mjs';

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
} = {}) {
  const sessions = new Map();
  const rateBuckets = new Map();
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
    const origin = process.env.ENGINIUM_CORS_ORIGIN || 'http://localhost:5173';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, service: 'enginium-ai-service', model: llmProvider.getModelInfo() }));
      return;
    }

    if (req.method === 'POST' && (req.url === '/v1/ai-mechanic/chat' || req.url === '/v1/ai-mechanic/agent')) {
      const isAgentRoute = req.url === '/v1/ai-mechanic/agent';
      const clientIp = req.socket.remoteAddress || 'local';
      if (!checkRateLimit(clientIp)) {
        res.writeHead(429);
        res.end(JSON.stringify({ status: 'error', message: 'Rate limit exceeded. Please wait a minute.' }));
        return;
      }

      let rawBody = '';
      req.on('data', (chunk) => {
        rawBody += chunk;
        if (rawBody.length > 16_384) req.destroy();
      });

      req.on('end', async () => {
        try {
          const body = JSON.parse(rawBody || '{}');
          if (typeof body.question !== 'string' || body.question.length > 600) {
            res.writeHead(400);
            res.end(JSON.stringify({ status: 'error', message: 'Invalid question payload.' }));
            return;
          }

          const sessionId = typeof body.sessionId === 'string' ? body.sessionId : 'default';
          if (!sessions.has(sessionId)) {
            sessions.set(sessionId, new ConversationMemory({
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
                memory: sessions.get(sessionId),
              });

          res.writeHead(200);
          res.end(JSON.stringify(result));
        } catch {
          res.writeHead(400);
          res.end(JSON.stringify({ status: 'error', message: 'Malformed request.' }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ status: 'error', message: 'Not found' }));
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
  const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);
  const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
  const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));
  const llmProvider = createConfiguredLLMProvider();
  const port = Number(process.env.PORT || 8787);

  const server = createAiMechanicServer({ embedder, indexData, llmProvider, sourceRegistryMap });
  server.listen(port, '127.0.0.1', () => {
    console.log(JSON.stringify({ ok: true, listening: `http://127.0.0.1:${port}`, model: llmProvider.getModelInfo() }));
  });
}
