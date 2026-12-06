import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE_ROOT } from '../config/settings.mjs';
import { retrieveEvidencePackage } from '../context/assembler.mjs';
import { assertToolAllowed } from './permissions.mjs';
import { classifySymptom, buildDiagnosis, buildStopResult } from '../../../frontend/src/data/diagnosis.js';
import { getBlueprintSupportInfo } from '../../../frontend/src/data/bikeParts.js';

function loadCatalogueMap(knowledgeRoot = KNOWLEDGE_ROOT) {
  const index = JSON.parse(fs.readFileSync(path.join(knowledgeRoot, 'vehicle_catalogues', 'index.json'), 'utf8'));
  const map = new Map();
  for (const entry of index.vehicles || []) {
    const data = JSON.parse(fs.readFileSync(path.join(knowledgeRoot, 'vehicle_catalogues', entry.file), 'utf8'));
    map.set(entry.vehicle_id, {
      ...data.vehicle,
      parts: data.parts || [],
    });
  }
  return map;
}

function loadMaintenanceList(knowledgeRoot = KNOWLEDGE_ROOT) {
  const index = JSON.parse(fs.readFileSync(path.join(knowledgeRoot, 'maintenance', 'index.json'), 'utf8'));
  return (index.records || []).map((entry) =>
    JSON.parse(fs.readFileSync(path.join(knowledgeRoot, 'maintenance', entry.file), 'utf8')),
  );
}

/**
 * Controlled registry of the 8 approved Enginium agent tools.
 * Never mutates localStorage, vehicle records, or Three.js scenes.
 */
export function createToolRegistry({
  knowledgeRoot = KNOWLEDGE_ROOT,
  embedder,
  indexData,
  sourceRegistryMap = null,
} = {}) {
  const catalogues = loadCatalogueMap(knowledgeRoot);
  const maintenanceRecords = loadMaintenanceList(knowledgeRoot);

  function resolveVehicle(vehicleContext = {}) {
    const id = vehicleContext?.vehicle_id || vehicleContext?.id;
    if (!id) return null;
    if (catalogues.has(id)) return catalogues.get(id);
    // Custom vehicle passed in context (must have at least id + name/type, never fabricated)
    if (vehicleContext.name && vehicleContext.type) {
      return {
        id,
        name: vehicleContext.name,
        make: vehicleContext.make || 'Custom',
        model: vehicleContext.model || vehicleContext.name,
        type: vehicleContext.type,
        engine: vehicleContext.engine || 'Unavailable — verify in owner manual',
        power: vehicleContext.power || 'Unavailable',
        specs: vehicleContext.specs || {},
        parts: Array.isArray(vehicleContext.parts) ? vehicleContext.parts : [],
        isCustom: true,
      };
    }
    return null;
  }

  const executors = {
    async get_selected_vehicle(_args, ctx) {
      const vehicle = resolveVehicle(ctx.vehicleContext);
      if (!vehicle) {
        return {
          ok: true,
          selected: false,
          message: 'No vehicle is currently selected. Ask the user which motorcycle or scooter they are referring to.',
        };
      }
      return {
        ok: true,
        selected: true,
        vehicle: {
          vehicle_id: vehicle.id,
          name: vehicle.name,
          manufacturer: vehicle.make,
          model: vehicle.model,
          vehicle_type: String(vehicle.type).toLowerCase() === 'scooter' ? 'scooter' : 'motorcycle',
          generation: ctx.vehicleContext?.vehicle_generation || null,
          model_year: ctx.vehicleContext?.model_year || null,
          engine: vehicle.engine,
          specs: vehicle.specs,
          part_count: vehicle.parts.length,
          is_custom: Boolean(vehicle.isCustom),
        },
      };
    },

    async search_vehicle_parts(args, ctx) {
      const vehicleId = args?.vehicle_id || ctx.vehicleContext?.vehicle_id;
      const query = String(args?.query || '').trim().toLowerCase();
      const category = args?.category ? String(args.category).toLowerCase() : null;
      const limit = Math.min(10, Math.max(1, Number(args?.limit || 5)));

      const vehicle = resolveVehicle({ ...ctx.vehicleContext, vehicle_id: vehicleId });
      if (!vehicle) {
        return { ok: false, error: 'VEHICLE_NOT_FOUND', matches: [] };
      }
      if (!query) {
        return { ok: false, error: 'EMPTY_SEARCH_QUERY', matches: [] };
      }

      const words = query.split(/\s+/).filter((w) => w.length >= 2);
      const scored = [];
      for (const part of vehicle.parts) {
        if (category && String(part.category || '').toLowerCase() !== category) continue;
        const nameLower = String(part.name || '').toLowerCase();
        const idLower = String(part.id || '').toLowerCase();
        const haystack = `${idLower} ${nameLower} ${part.category} ${part.subcategory} ${part.purpose} ${part.symptoms || ''}`.toLowerCase();
        let hits = 0;
        if (query.includes(nameLower) || nameLower.includes(query)) hits += 8;
        if (haystack.includes(query)) hits += 3;
        for (const w of words) {
          if (nameLower.includes(w) || idLower.includes(w)) hits += 3;
          else if (haystack.includes(w)) hits += 1;
        }
        if (hits > 0) {
          scored.push({
            hits,
            part_id: part.id,
            name: part.name,
            category: part.category,
            subcategory: part.subcategory,
            description: part.purpose || part.description,
            compatibility: part.vehicleCompatibility,
            is_3d_selectable: Boolean(part.is3dSelectable),
            mesh_support: part.meshSupport || 'none',
          });
        }
      }
      scored.sort((a, b) => b.hits - a.hits || a.part_id.localeCompare(b.part_id));
      return {
        ok: true,
        vehicle_id: vehicle.id,
        matches: scored.slice(0, limit).map(({ hits: _h, ...rest }) => rest),
      };
    },

    async get_part_details(args, ctx) {
      const vehicleId = args?.vehicle_id || ctx.vehicleContext?.vehicle_id;
      const partId = String(args?.part_id || '').trim();
      const vehicle = resolveVehicle({ ...ctx.vehicleContext, vehicle_id: vehicleId });
      if (!vehicle) return { ok: false, error: 'VEHICLE_NOT_FOUND' };
      const part = vehicle.parts.find((p) => p.id === partId);
      if (!part) return { ok: false, error: 'PART_NOT_FOUND_ON_VEHICLE', vehicle_id: vehicle.id, part_id: partId };

      return {
        ok: true,
        vehicle_id: vehicle.id,
        part: {
          part_id: part.id,
          name: part.name,
          category: part.category,
          subcategory: part.subcategory,
          system: part.system,
          function: part.purpose || part.function,
          compatibility: part.vehicleCompatibility,
          location: part.location,
          specifications: part.specifications,
          inspection_steps: part.inspectionSteps,
          maintenance_interval: part.serviceInterval,
          maintenance_level: part.maintenanceLevel,
          required_tools: part.requiredTools,
          safety_warnings: part.safetyWarnings,
          related_components: part.relatedParts,
          mesh_id: part.meshId,
          mesh_support: part.meshSupport,
          is_3d_selectable: Boolean(part.is3dSelectable),
          manufacturer_reference: part.manufacturerReference,
        },
      };
    },

    async run_symptom_triage(args, ctx) {
      const vehicleId = args?.vehicle_id || ctx.vehicleContext?.vehicle_id;
      const symptomText = String(args?.symptom_text || '').trim();
      const answers = args?.answers && typeof args.answers === 'object' ? args.answers : {};
      const vehicle = resolveVehicle({ ...ctx.vehicleContext, vehicle_id: vehicleId });
      if (!vehicle) return { ok: false, error: 'VEHICLE_NOT_FOUND' };
      if (!symptomText) return { ok: false, error: 'EMPTY_SYMPTOM_TEXT' };

      // Reuse Enginium's existing deterministic diagnostic engine directly
      const outcome = classifySymptom(symptomText);
      if (outcome.type === 'stop') {
        return {
          ok: true,
          triage_type: 'stop',
          result: buildStopResult(outcome.stop),
        };
      }
      if (outcome.type === 'family') {
        const diagnosis = buildDiagnosis(outcome.family, answers, vehicle, symptomText);
        return {
          ok: true,
          triage_type: 'family',
          family_id: outcome.family.id,
          family_label: outcome.family.label,
          questions: outcome.family.questions,
          result: diagnosis,
        };
      }
      return { ok: true, triage_type: 'unknown', result: null };
    },

    async get_maintenance_guidance(args, ctx) {
      const vehicle = resolveVehicle(ctx.vehicleContext);
      const query = String(args?.query || '').toLowerCase();
      const vType = vehicle
        ? (String(vehicle.type).toLowerCase() === 'scooter' ? 'scooter' : 'motorcycle')
        : (ctx.vehicleContext?.vehicle_type || null);

      const matches = maintenanceRecords.filter((rec) => {
        if (vType && !rec.applicable_vehicle_types.includes(vType)) return false;
        if (vehicle && !vehicle.isCustom && !rec.applicable_vehicle_models.includes(vehicle.id)) return false;
        const text = `${rec.procedure_id} ${rec.title} ${rec.purpose} ${rec.step_by_step_procedure.join(' ')}`.toLowerCase();
        return query.split(/\s+/).some((w) => w.length >= 3 && text.includes(w));
      });

      return {
        ok: true,
        vehicle_id: vehicle?.id || null,
        procedures: matches.slice(0, 3).map((m) => ({
          procedure_id: m.procedure_id,
          title: m.title,
          difficulty_level: m.difficulty_level,
          required_tools: m.required_tools,
          safety_precautions: m.safety_precautions,
          steps: m.step_by_step_procedure,
          safety_classification: m.safety_classification,
          source_references: m.source_references,
          verification_status: m.verification_status,
        })),
      };
    },

    async search_technical_knowledge(args, ctx) {
      const query = String(args?.query || '').trim();
      if (!query) return { ok: false, error: 'EMPTY_QUERY' };
      const pkg = await retrieveEvidencePackage({
        query,
        vehicleContext: {
          ...ctx.vehicleContext,
          ...(args?.component ? { component: args.component } : {}),
        },
        embedder,
        indexData,
        sourceRegistryMap,
      });
      return { ok: true, evidence_package: pkg };
    },

    async request_part_inspection(args, ctx) {
      const vehicleId = args?.vehicle_id || ctx.vehicleContext?.vehicle_id;
      const partId = String(args?.part_id || '').trim();
      const vehicle = resolveVehicle({ ...ctx.vehicleContext, vehicle_id: vehicleId });
      if (!vehicle) {
        return { ok: false, error: 'VEHICLE_NOT_FOUND', message: 'Select a valid vehicle before opening 3D inspection.' };
      }
      const part = vehicle.parts.find((p) => p.id === partId);
      if (!part) {
        return { ok: false, error: 'PART_NOT_FOUND_ON_VEHICLE', message: `Part "${partId}" does not exist on ${vehicle.name}.` };
      }
      const support = getBlueprintSupportInfo(part.id);
      if (support.supportLevel === 'none') {
        return {
          ok: false,
          error: 'NO_3D_MAPPING',
          message: `${part.name} does not currently have a 3D blueprint mapping on ${vehicle.name}.`,
        };
      }

      // Reuse Enginium's exact PartInspectionRequest contract
      const inspectionRequest = {
        vehicleId: vehicle.id,
        targetPartId: part.id,
        reason: args?.reason || `Agent inspection handoff for ${part.name}`,
        inspectionLevel: 'component',
        relatedPartIds: Array.isArray(part.relatedParts) ? part.relatedParts.slice(0, 3) : [],
      };
      return {
        ok: true,
        mesh_support: support.supportLevel,
        ui_action: {
          type: 'OPEN_PART_INSPECTION',
          label: `Inspect ${part.name} in 3D`,
          payload: inspectionRequest,
        },
      };
    },

    async get_vehicle_service_history(args, ctx) {
      const vehicleId = args?.vehicle_id || ctx.vehicleContext?.vehicle_id;
      if (!vehicleId) {
        return { ok: false, error: 'VEHICLE_NOT_SELECTED', records: [] };
      }
      // Service history is stored in browser localStorage; only read an explicitly
      // authorized vehicle-scoped slice passed in request context. Never touch localStorage.
      if (!Array.isArray(ctx.authorizedServiceHistory)) {
        return {
          ok: true,
          available: false,
          vehicle_id: vehicleId,
          records: [],
          note: 'Service history is stored client-side in browser localStorage and is not accessible server-side unless an authorized vehicle-scoped slice is provided.',
        };
      }
      const filtered = ctx.authorizedServiceHistory
        .filter((r) => r && r.vehicleId === vehicleId)
        .map((r) => ({
          id: r.id,
          date: r.date,
          title: r.title,
          desc: r.desc,
          category: r.category,
          status: r.status,
          odometerKm: r.odometerKm ?? null,
        }));
      return { ok: true, available: true, vehicle_id: vehicleId, records: filtered };
    },
  };

  async function executeTool(toolName, args = {}, ctx = {}) {
    const permission = assertToolAllowed(toolName);
    const fn = executors[toolName];
    if (!fn) throw new Error(`No executor registered for ${toolName}`);
    const result = await fn(args, ctx);
    return { tool: toolName, permission, result };
  }

  return { executeTool, resolveVehicle };
}
