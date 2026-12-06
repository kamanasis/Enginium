const KEYS = {
  selectedVehicleId: 'enginium_selected_vehicle_id',
  serviceHistory: 'enginium_service_history',
  customVehicles: 'enginium_custom_vehicles',
  milestones: 'enginium_milestones',
  vehicleMeta: 'enginium_vehicle_meta',
  guideProgress: 'enginium_guide_progress',
  prefUnits: 'enginium_pref_units',
  prefLanguage: 'enginium_pref_language',
  prefNotifications: 'enginium_pref_notifications',
};

const SEED_SERVICE_HISTORY = [
  {
    id: 1,
    vehicleId: 'splendor',
    vehicleName: 'Hero Splendor Plus',
    title: 'Spark Plug cleaned & gap reset',
    desc: 'Electrode gap cleaned and adjusted to 0.7mm to resolve cold start lag.',
    category: 'Maintenance',
    status: 'maintenance',
    date: '2026-08-12',
  },
];

export const SERVICE_STATUS_LABELS = {
  inspected: 'Inspected',
  maintenance: 'Maintenance performed',
  repair: 'Repair performed',
  professional: 'Professional service completed',
};

export const KM_PER_MILE = 1.609344;

function warnDev(message, err) {
  if (typeof import.meta !== 'undefined' && import.meta.env && !import.meta.env.DEV) return;
  console.warn(message, err);
}

export function isLocalStorageAvailable() {
  try {
    if (typeof localStorage === 'undefined') return false;
    const probeKey = '__enginium_probe__';
    localStorage.setItem(probeKey, '1');
    localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function safeReadJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { exists: false, value: null };
    return { exists: true, value: JSON.parse(raw) };
  } catch (e) {
    warnDev(`Failed to parse ${key} from localStorage`, e);
    return { exists: true, value: null };
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    warnDev(`Failed to save ${key} to localStorage`, e);
  }
}

export function formatDistance(kmValue, units = 'metric') {
  const num = Number(kmValue);
  if (!Number.isFinite(num) || num < 0) return 'Not recorded';
  if (units === 'imperial') {
    const miles = Math.round(num / KM_PER_MILE);
    return `${miles.toLocaleString('en-US')} mi`;
  }
  return `${Math.round(num).toLocaleString('en-IN')} km`;
}

export function toCanonicalKm(inputValue, units = 'metric') {
  const num = Number(inputValue);
  if (!Number.isFinite(num) || num < 0) return null;
  if (units === 'imperial') {
    return Math.round(num * KM_PER_MILE);
  }
  return Math.round(num);
}

/**
 * Validates a manual odometer entry against a previous canonical km value.
 * Never silently accepts negative/invalid inputs or unexplained decreases.
 */
export function validateOdometerUpdate(prevKm, rawInput, units = 'metric') {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'Please enter a valid non-negative odometer reading.' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, reason: 'Odometer reading must be a non-negative number.' };
  }
  const canonicalKm = toCanonicalKm(parsed, units);
  if (canonicalKm === null) {
    return { valid: false, reason: 'Odometer reading could not be parsed.' };
  }
  const prevNum = Number(prevKm);
  const needsDecreaseConfirmation = Number.isFinite(prevNum) && prevNum >= 0 && canonicalKm < prevNum;
  return {
    valid: true,
    canonicalKm,
    needsDecreaseConfirmation,
    previousKm: Number.isFinite(prevNum) ? prevNum : null,
  };
}

/** Ensures every custom session vehicle carries safe empty collections and never copies unrelated bike specs. */
export function normaliseCustomVehicle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!name || !id) return null;

  const yearRaw = typeof raw.year === 'string' || typeof raw.year === 'number'
    ? String(raw.year).trim()
    : '';

  return {
    ...raw,
    id,
    source: 'session',
    name,
    make: typeof raw.make === 'string' && raw.make.trim() ? raw.make.trim() : 'Custom',
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : 'Model details pending',
    year: yearRaw,
    type: typeof raw.type === 'string' && raw.type.trim() ? raw.type.trim() : 'Motorcycle',
    engine: typeof raw.engine === 'string' && raw.engine.trim() ? raw.engine.trim() : 'Engine details pending',
    transmission: typeof raw.transmission === 'string' ? raw.transmission.trim() : '',
    nickname: typeof raw.nickname === 'string' ? raw.nickname.trim() : '',
    notes: typeof raw.notes === 'string' ? raw.notes.trim() : '',
    power: typeof raw.power === 'string' ? raw.power : '',
    mileage: typeof raw.mileage === 'string' && raw.mileage.trim() ? raw.mileage.trim() : 'Not recorded',
    specs: raw.specs && typeof raw.specs === 'object' && !Array.isArray(raw.specs) ? raw.specs : {},
    parts: Array.isArray(raw.parts) ? raw.parts : [],
    legacyMilestones: Array.isArray(raw.legacyMilestones) ? raw.legacyMilestones : [],
    emergencyGuides: Array.isArray(raw.emergencyGuides) ? raw.emergencyGuides : [],
  };
}

export function loadCustomVehicles() {
  const { value } = safeReadJson(KEYS.customVehicles);
  if (!Array.isArray(value)) return [];
  return value.map(normaliseCustomVehicle).filter(Boolean);
}

export function saveCustomVehicles(list) {
  const safeList = Array.isArray(list) ? list.map(normaliseCustomVehicle).filter(Boolean) : [];
  safeWriteJson(KEYS.customVehicles, safeList);
}

export function normaliseServiceRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const desc = typeof raw.desc === 'string' ? raw.desc.trim() : '';
  if (!title || !desc) return null;

  const statusKey = typeof raw.status === 'string' && raw.status in SERVICE_STATUS_LABELS
    ? raw.status
    : 'maintenance';
  const odometerNum = Number(raw.odometerKm);
  const costNum = raw.cost !== undefined && raw.cost !== '' && Number.isFinite(Number(raw.cost)) && Number(raw.cost) >= 0
    ? Number(raw.cost)
    : undefined;

  return {
    id: raw.id ?? Date.now(),
    // Preserve older records without a vehicleId as explicitly unassigned (null) rather than deleting or guessing
    vehicleId: typeof raw.vehicleId === 'string' && raw.vehicleId.trim() ? raw.vehicleId.trim() : null,
    vehicleName: typeof raw.vehicleName === 'string' ? raw.vehicleName.trim() : undefined,
    title,
    desc,
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : 'Maintenance',
    status: statusKey,
    odometerKm: Number.isFinite(odometerNum) && odometerNum >= 0 ? Math.round(odometerNum) : undefined,
    cost: costNum,
    dedupeKey: typeof raw.dedupeKey === 'string' && raw.dedupeKey.trim() ? raw.dedupeKey.trim() : undefined,
    date: typeof raw.date === 'string' && raw.date.trim() ? raw.date.trim() : new Date().toISOString().split('T')[0],
  };
}

export function loadServiceHistory() {
  const { exists, value } = safeReadJson(KEYS.serviceHistory);
  if (!exists) return SEED_SERVICE_HISTORY;
  if (!Array.isArray(value)) return [];
  return value.map(normaliseServiceRecord).filter(Boolean);
}

export function saveServiceHistory(records) {
  const safeRecords = Array.isArray(records) ? records.map(normaliseServiceRecord).filter(Boolean) : [];
  safeWriteJson(KEYS.serviceHistory, safeRecords);
}

export function filterServiceHistoryForVehicle(records, vehicleId) {
  const list = Array.isArray(records) ? records : [];
  return {
    vehicleRecords: list.filter((record) => vehicleId && record.vehicleId === vehicleId),
    unassignedRecords: list.filter((record) => !record.vehicleId),
  };
}

/** Preserves orphaned service logs as unassigned (with saved vehicleName) when a custom vehicle is deleted. */
export function detachServiceHistoryForDeletedVehicle(records, vehicleId, fallbackName = '') {
  const list = Array.isArray(records) ? records : [];
  return list.map((record) => (
    record.vehicleId === vehicleId
      ? {
          ...record,
          vehicleId: null,
          vehicleName: record.vehicleName || fallbackName || 'Removed profile',
        }
      : record
  ));
}

function normaliseMilestone(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const desc = typeof raw.desc === 'string' ? raw.desc.trim() : '';
  if (!title || !desc) return null;

  return {
    id: raw.id ?? `milestone-${Date.now()}`,
    title,
    desc,
    date: typeof raw.date === 'string' && raw.date.trim() ? raw.date.trim() : new Date().toISOString().split('T')[0],
  };
}

export function loadMilestonesMap() {
  const { value } = safeReadJson(KEYS.milestones);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const cleaned = {};
  for (const [vehicleId, items] of Object.entries(value)) {
    if (!vehicleId || !Array.isArray(items)) continue;
    const valid = items.map(normaliseMilestone).filter(Boolean);
    if (valid.length > 0) cleaned[vehicleId] = valid;
  }
  return cleaned;
}

export function saveMilestonesMap(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    safeWriteJson(KEYS.milestones, {});
    return;
  }
  safeWriteJson(KEYS.milestones, map);
}

export function getMergedMilestones(vehicle, milestonesMap) {
  const builtIn = Array.isArray(vehicle?.legacyMilestones) ? vehicle.legacyMilestones : [];
  const stored = vehicle?.id && Array.isArray(milestonesMap?.[vehicle.id]) ? milestonesMap[vehicle.id] : [];
  const seenKeys = new Set();
  const merged = [];

  for (const item of [...stored, ...builtIn]) {
    const m = normaliseMilestone(item);
    if (!m) continue;
    const sig = `${m.title.toLowerCase()}::${m.desc.toLowerCase()}::${m.date}`;
    if (seenKeys.has(m.id) || seenKeys.has(sig)) continue;
    seenKeys.add(m.id);
    seenKeys.add(sig);
    merged.push(m);
  }
  return merged;
}

export function loadVehicleMetaMap() {
  const { value } = safeReadJson(KEYS.vehicleMeta);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const cleaned = {};
  for (const [vehicleId, entry] of Object.entries(value)) {
    if (!vehicleId || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const odoKm = Number(entry.odometerKm);
    const history = Array.isArray(entry.odometerHistory)
      ? entry.odometerHistory
        .filter((h) => h && Number.isFinite(Number(h.km)) && Number(h.km) >= 0)
        .map((h) => ({
          km: Math.round(Number(h.km)),
          date: typeof h.date === 'string' && h.date ? h.date : new Date().toISOString().split('T')[0],
          note: typeof h.note === 'string' ? h.note : '',
        }))
      : [];
    cleaned[vehicleId] = {
      odometerKm: Number.isFinite(odoKm) && odoKm >= 0 ? Math.round(odoKm) : null,
      odometerUpdatedAt: typeof entry.odometerUpdatedAt === 'string' ? entry.odometerUpdatedAt : null,
      odometerHistory: history,
      notes: typeof entry.notes === 'string' ? entry.notes : '',
      reminderTitle: typeof entry.reminderTitle === 'string' ? entry.reminderTitle : '',
      reminderDueDate: typeof entry.reminderDueDate === 'string' ? entry.reminderDueDate : '',
      reminderDueKm: Number.isFinite(Number(entry.reminderDueKm)) && Number(entry.reminderDueKm) >= 0
        ? Math.round(Number(entry.reminderDueKm))
        : null,
    };
  }
  return cleaned;
}

export function saveVehicleMetaMap(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    safeWriteJson(KEYS.vehicleMeta, {});
    return;
  }
  safeWriteJson(KEYS.vehicleMeta, map);
}

export function loadPreferences() {
  try {
    const units = localStorage.getItem(KEYS.prefUnits);
    const language = localStorage.getItem(KEYS.prefLanguage);
    const notifRaw = localStorage.getItem(KEYS.prefNotifications);
    return {
      units: units === 'imperial' ? 'imperial' : 'metric',
      language: language === 'hindi' || language === 'bengali' ? language : 'english',
      notifications: notifRaw !== null ? JSON.parse(notifRaw) !== false : true,
    };
  } catch {
    return { units: 'metric', language: 'english', notifications: true };
  }
}

export function savePreferences(prefs) {
  try {
    if (prefs.units) localStorage.setItem(KEYS.prefUnits, prefs.units);
    if (prefs.language) localStorage.setItem(KEYS.prefLanguage, prefs.language);
    if (typeof prefs.notifications === 'boolean') {
      localStorage.setItem(KEYS.prefNotifications, JSON.stringify(prefs.notifications));
    }
  } catch (e) {
    warnDev('Failed to save preferences to localStorage', e);
  }
}

export function loadSelectedVehicleId() {
  try {
    return localStorage.getItem(KEYS.selectedVehicleId);
  } catch (e) {
    warnDev(`Failed to read ${KEYS.selectedVehicleId} from localStorage`, e);
    return null;
  }
}

export function saveSelectedVehicleId(id) {
  try {
    if (id) localStorage.setItem(KEYS.selectedVehicleId, id);
  } catch (e) {
    warnDev(`Failed to save ${KEYS.selectedVehicleId} to localStorage`, e);
  }
}

export function getGuideProgressKey(vehicleId, partId) {
  if (!vehicleId || !partId) return '';
  return `${vehicleId}::${partId}`;
}

export function loadGuideProgressMap() {
  const { value } = safeReadJson(KEYS.guideProgress);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const cleaned = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!key || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const completedSteps = Array.isArray(entry.completedSteps)
      ? Array.from(new Set(entry.completedSteps.filter((s) => typeof s === 'string' && s.trim())))
      : [];
    const totalSteps = Number.isFinite(Number(entry.totalSteps)) && Number(entry.totalSteps) > 0
      ? Math.round(Number(entry.totalSteps))
      : completedSteps.length;
    if (completedSteps.length === 0 && totalSteps === 0) continue;
    cleaned[key] = {
      vehicleId: typeof entry.vehicleId === 'string' ? entry.vehicleId : key.split('::')[0],
      partId: typeof entry.partId === 'string' ? entry.partId : key.split('::')[1] || '',
      partName: typeof entry.partName === 'string' ? entry.partName : '',
      completedSteps,
      totalSteps,
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString().split('T')[0],
    };
  }
  return cleaned;
}

export function saveGuideProgressMap(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    safeWriteJson(KEYS.guideProgress, {});
    return;
  }
  safeWriteJson(KEYS.guideProgress, map);
}

export function toggleGuideStepInMap(prevMap, { vehicleId, partId, partName = '', stepKey, totalSteps }) {
  const key = getGuideProgressKey(vehicleId, partId);
  if (!key || !stepKey) return prevMap || {};
  const base = prevMap && typeof prevMap === 'object' ? prevMap : {};
  const current = base[key] || {
    vehicleId,
    partId,
    partName,
    completedSteps: [],
    totalSteps: Math.max(1, Number(totalSteps) || 1),
  };
  const exists = current.completedSteps.includes(stepKey);
  const nextSteps = exists
    ? current.completedSteps.filter((id) => id !== stepKey)
    : [...current.completedSteps, stepKey];

  if (nextSteps.length === 0) {
    const nextMap = { ...base };
    delete nextMap[key];
    return nextMap;
  }

  return {
    ...base,
    [key]: {
      vehicleId,
      partId,
      partName: partName || current.partName,
      completedSteps: nextSteps,
      totalSteps: Math.max(nextSteps.length, Number(totalSteps) || current.totalSteps || 1),
      updatedAt: new Date().toISOString().split('T')[0],
    },
  };
}

export function resetGuideProgressInMap(prevMap, vehicleId, partId) {
  const key = getGuideProgressKey(vehicleId, partId);
  if (!key || !prevMap || typeof prevMap !== 'object') return prevMap || {};
  if (!(key in prevMap)) return prevMap;
  const nextMap = { ...prevMap };
  delete nextMap[key];
  return nextMap;
}
