export const TOOL_PERMISSIONS = Object.freeze({
  get_selected_vehicle: 'read',
  search_vehicle_parts: 'read',
  get_part_details: 'read',
  run_symptom_triage: 'controlled_execution',
  get_maintenance_guidance: 'read',
  search_technical_knowledge: 'read',
  request_part_inspection: 'user_approved_ui_handoff',
  get_vehicle_service_history: 'authorized_read',
});

export const ALLOWED_UI_ACTIONS = new Set([
  'OPEN_PART_INSPECTION',
  'OPEN_PART_DETAILS',
  'SHOW_DIAGNOSTIC_RESULT',
  'SHOW_MAINTENANCE_GUIDE',
]);

export function assertToolAllowed(toolName) {
  if (!Object.prototype.hasOwnProperty.call(TOOL_PERMISSIONS, toolName)) {
    throw new Error(`TOOL_PERMISSION_DENIED: Unregistered tool "${toolName}"`);
  }
  return TOOL_PERMISSIONS[toolName];
}
