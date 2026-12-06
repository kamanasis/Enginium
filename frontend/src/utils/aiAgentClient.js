const ALLOWED_UI_ACTIONS = new Set([
  'OPEN_PART_INSPECTION',
  'OPEN_PART_DETAILS',
  'SHOW_DIAGNOSTIC_RESULT',
  'SHOW_MAINTENANCE_GUIDE',
]);

const DEFAULT_AI_SERVICE_URL = 'http://127.0.0.1:8787';

/**
 * Validates that a backend-suggested UI action is whitelisted and references
 * a real component on the currently selected vehicle.
 */
export function validateFrontendUiAction(action, selectedVehicle) {
  if (!action || typeof action !== 'object') return null;
  if (!ALLOWED_UI_ACTIONS.has(action.type)) return null;
  if (!action.payload || typeof action.payload !== 'object') return null;

  const targetPartId = action.payload.targetPartId;
  if (targetPartId) {
    const parts = Array.isArray(selectedVehicle?.parts) ? selectedVehicle.parts : [];
    const exists = parts.some((p) => p.id === targetPartId);
    if (!exists) return null;
  }

  return {
    type: action.type,
    label: typeof action.label === 'string' && action.label.trim() ? action.label : 'Open in Enginium',
    payload: action.payload,
  };
}

/**
 * Calls the isolated backend AI Mechanic Agent endpoint without exposing any
 * LLM provider credentials in the browser. Falls back cleanly when offline.
 */
export async function queryAiMechanicAgent(question, selectedVehicle) {
  const baseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_AI_SERVICE_URL)
    ? String(import.meta.env.VITE_AI_SERVICE_URL).replace(/\/+$/, '')
    : DEFAULT_AI_SERVICE_URL;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);

  try {
    const resp = await fetch(`${baseUrl}/v1/ai-mechanic/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        question,
        vehicleContext: selectedVehicle
          ? {
              vehicle_id: selectedVehicle.id,
              name: selectedVehicle.name,
              make: selectedVehicle.make,
              model: selectedVehicle.model,
              type: selectedVehicle.type,
              vehicle_type: String(selectedVehicle.type || '').toLowerCase() === 'scooter' ? 'scooter' : 'motorcycle',
              engine: selectedVehicle.engine,
              specs: selectedVehicle.specs,
              parts: Array.isArray(selectedVehicle.parts) ? selectedVehicle.parts : [],
            }
          : {},
      }),
    });

    window.clearTimeout(timer);
    if (!resp.ok) {
      return { ok: false, offline: false, status: resp.status };
    }
    const data = await resp.json();
    return {
      ok: true,
      data: {
        ...data,
        ui_action: validateFrontendUiAction(data.ui_action, selectedVehicle),
      },
    };
  } catch {
    window.clearTimeout(timer);
    return { ok: false, offline: true };
  }
}
