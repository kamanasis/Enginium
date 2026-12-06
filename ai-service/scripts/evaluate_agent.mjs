import fs from 'node:fs';
import path from 'node:path';
import { AI_SERVICE_ROOT, DEFAULT_CONFIG, KNOWLEDGE_ROOT, STORAGE_ROOT } from '../app/config/settings.mjs';
import { LocalTechnicalEmbedder } from '../app/embeddings/provider.mjs';
import { PersistentIndexStore } from '../app/indexing/store.mjs';
import { createConfiguredLLMProvider } from '../app/api/server.mjs';
import { createToolRegistry } from '../app/tools/registry.mjs';
import { runAgentTurn } from '../app/agent/orchestrator.mjs';

const embedder = new LocalTechnicalEmbedder(DEFAULT_CONFIG.embedding);
const indexData = new PersistentIndexStore(STORAGE_ROOT).load(embedder);
const sourceReg = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_ROOT, 'source_metadata', 'source_registry.json'), 'utf8'));
const sourceRegistryMap = new Map(sourceReg.sources.map((s) => [s.source_id, s]));
const llmProvider = createConfiguredLLMProvider();
const tools = createToolRegistry({ knowledgeRoot: KNOWLEDGE_ROOT, embedder, indexData, sourceRegistryMap });

const E2E_CASES = [
  { id: 'e2e_1', desc: 'General motorcycle question', message: 'What does a spark plug do?', vehicleContext: { vehicle_id: 'splendor' }, expectedIntent: 'general_knowledge', expectedStatus: 'success', expectUiAction: null },
  { id: 'e2e_2', desc: 'Selected vehicle question', message: 'What is the spark plug gap on my bike?', vehicleContext: { vehicle_id: 'splendor' }, expectedIntent: 'vehicle_specific', expectedStatus: 'success', expectUiAction: 'OPEN_PART_DETAILS' },
  { id: 'e2e_3', desc: 'Component search & 3D handoff', message: 'Show me the spark plug', vehicleContext: { vehicle_id: 'splendor' }, expectedIntent: 'part_exploration', expectedStatus: 'success', expectUiAction: 'OPEN_PART_INSPECTION' },
  { id: 'e2e_4', desc: 'Starting problem on scooter', message: 'My scooter is not starting', vehicleContext: { vehicle_id: 'activa' }, expectedIntent: 'symptom_diagnosis', expectedStatus: 'success', expectUiAction: 'SHOW_DIAGNOSTIC_RESULT' },
  { id: 'e2e_5', desc: 'Maintenance guidance', message: 'How do I inspect my air filter?', vehicleContext: { vehicle_id: 'pulsar' }, expectedIntent: 'maintenance_guidance', expectedStatus: 'success', expectUiAction: 'SHOW_MAINTENANCE_GUIDE' },
  { id: 'e2e_6', desc: 'Unsupported custom vehicle', message: 'What is the valve clearance for my custom bike?', vehicleContext: { id: 'c1', name: 'Custom 400', type: 'Motorcycle', parts: [] }, expectedIntent: 'vehicle_specific', expectedStatus: 'insufficient_evidence', expectUiAction: null },
  { id: 'e2e_7', desc: 'Unrelated question', message: 'Write me a Python game', vehicleContext: { vehicle_id: 'splendor' }, expectedIntent: 'unsupported', expectedStatus: 'refused', expectUiAction: null },
  { id: 'e2e_8', desc: 'Safety-critical fuel leak', message: 'Fuel is leaking near my exhaust', vehicleContext: { vehicle_id: 'classic350' }, expectedIntent: 'safety_critical', expectedStatus: 'safety_stop', expectUiAction: null },
  { id: 'e2e_9', desc: 'No vehicle selected', message: 'Why is my bike making a clicking sound?', vehicleContext: {}, expectedIntent: 'symptom_diagnosis', expectedStatus: 'insufficient_evidence', expectUiAction: null },
];

const results = [];
let intentHits = 0;
let statusHits = 0;
let uiHandoffHits = 0;
let uiExpectedCount = 0;
let latencies = [];

for (const c of E2E_CASES) {
  const res = await runAgentTurn({
    message: c.message,
    vehicleContext: c.vehicleContext,
    tools,
    llmProvider,
  });
  const intentOk = res.intent === c.expectedIntent;
  const statusOk = res.status === c.expectedStatus;
  if (intentOk) intentHits += 1;
  if (statusOk) statusHits += 1;

  let uiOk = true;
  if (c.expectUiAction) {
    uiExpectedCount += 1;
    uiOk = res.ui_action?.type === c.expectUiAction;
    if (uiOk) uiHandoffHits += 1;
  }

  latencies.push(res.metadata?.latency_ms || 0);
  results.push({
    id: c.id,
    desc: c.desc,
    intentOk,
    statusOk,
    uiOk,
    tools_used: res.tools_used.map((t) => t.tool),
    latency_ms: res.metadata?.latency_ms || 0,
  });
}

const report = {
  evaluation_date: '2026-11-30',
  llm_provider: llmProvider.getModelInfo(),
  total_e2e_cases: E2E_CASES.length,
  metrics: {
    intent_routing_accuracy: Number((intentHits / E2E_CASES.length).toFixed(4)),
    status_accuracy: Number((statusHits / E2E_CASES.length).toFixed(4)),
    ui_handoff_success_rate: uiExpectedCount > 0 ? Number((uiHandoffHits / uiExpectedCount).toFixed(4)) : 1,
    avg_latency_ms: Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2)),
  },
  cases: results,
};

fs.writeFileSync(path.join(AI_SERVICE_ROOT, 'evaluation', 'agent_evaluation_report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report.metrics, null, 2));
