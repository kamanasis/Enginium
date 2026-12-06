import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Check,
  Edit3,
  FileText,
  Gauge,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  SERVICE_STATUS_LABELS,
  filterServiceHistoryForVehicle,
  formatDistance,
  isLocalStorageAvailable,
  loadCustomVehicles,
  normaliseCustomVehicle,
  saveCustomVehicles,
  toCanonicalKm,
  validateOdometerUpdate,
} from '../utils/storage';
import './WorkspaceViews.css';

const fleetFilters = ['All', 'Motorcycle', 'Scooter', 'Car'];
const SERVICE_CATEGORIES = ['Inspection', 'Maintenance', 'Repair', 'Tyres & Brakes', 'Electrical', 'Other'];
const DEMO_ODOMETERS_KM = {
  splendor: 42850,
  activa: 18210,
  pulsar: 28900,
  classic350: 14620,
};

const formatDate = (value) => {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const todayIso = () => new Date().toISOString().split('T')[0];

const getDisplayOdometer = (vehicle, metaMap, units = 'metric') => {
  const userKm = metaMap?.[vehicle?.id]?.odometerKm ?? vehicle?.meta?.odometerKm;
  if (userKm !== null && userKm !== undefined) {
    return { text: formatDistance(userKm, units), source: 'User-entered (manual)', canonicalKm: userKm };
  }
  if (vehicle?.mileage && vehicle.mileage !== 'Not recorded') {
    return { text: vehicle.mileage, source: 'Profile entry', canonicalKm: null };
  }
  if (vehicle?.id && DEMO_ODOMETERS_KM[vehicle.id] !== undefined) {
    return { text: formatDistance(DEMO_ODOMETERS_KM[vehicle.id], units), source: 'Offline demo reference', canonicalKm: null };
  }
  return { text: 'Not recorded', source: 'No reading logged', canonicalKm: null };
};

const normaliseVehicleForDisplay = (vehicle, source) => ({
  ...vehicle,
  source,
  name: vehicle?.name || 'Unnamed vehicle',
  make: vehicle?.make || 'Custom',
  model: vehicle?.model || 'Model details pending',
  type: vehicle?.type || 'Motorcycle',
  engine: vehicle?.engine || 'Engine details pending',
  lastService: vehicle?.date || vehicle?.lastService,
});

export default function GarageView({
  selectedVehicle,
  serviceHistory = [],
  onAddServiceRecord,
  onUpdateServiceRecord,
  onDeleteServiceRecord,
  onAssignServiceRecord,
  onAddMilestone,
  showMilestoneForm = false,
  setShowMilestoneForm,
  vehiclesList = [],
  customVehicles: controlledCustomVehicles,
  onAddCustomVehicle,
  onUpdateCustomVehicle,
  onDeleteCustomVehicle,
  onSelectVehicle,
  vehicleMetaMap = {},
  onRecordOdometer,
  onUpdateVehicleMeta,
  units = 'metric',
}) {
  const [activeProfileTab, setActiveProfileTab] = useState('overview');
  const [garageFilter, setGarageFilter] = useState('All');
  const [showVehicleDialog, setShowVehicleDialog] = useState(false);
  const [editingCustomVehicleId, setEditingCustomVehicleId] = useState(null);
  const [confirmDeleteVehicleId, setConfirmDeleteVehicleId] = useState(null);

  const [internalSessionVehicles, setInternalSessionVehicles] = useState(() => loadCustomVehicles());
  const isCustomControlled = Array.isArray(controlledCustomVehicles);
  const sessionVehicles = isCustomControlled ? controlledCustomVehicles : internalSessionVehicles;

  useEffect(() => {
    if (!isCustomControlled) {
      saveCustomVehicles(internalSessionVehicles);
    }
  }, [isCustomControlled, internalSessionVehicles]);

  // Add / Edit custom vehicle form states
  const [vehicleNameInput, setVehicleNameInput] = useState('');
  const [vehicleMakeInput, setVehicleMakeInput] = useState('');
  const [vehicleModelInput, setVehicleModelInput] = useState('');
  const [vehicleYearInput, setVehicleYearInput] = useState('');
  const [vehicleTypeInput, setVehicleTypeInput] = useState('Motorcycle');
  const [vehicleEngineInput, setVehicleEngineInput] = useState('');
  const [vehicleTransmissionInput, setVehicleTransmissionInput] = useState('');
  const [vehicleNicknameInput, setVehicleNicknameInput] = useState('');
  const [vehicleNotesInput, setVehicleNotesInput] = useState('');
  const [vehicleFormError, setVehicleFormError] = useState('');
  const addVehicleDialogRef = useRef(null);

  // Manual odometer & user-notes / reminder states
  const [odoInput, setOdoInput] = useState('');
  const [odoNoteInput, setOdoNoteInput] = useState('');
  const [odoError, setOdoError] = useState('');
  const [pendingLowerOdo, setPendingLowerOdo] = useState(null);
  const [showOdoHistory, setShowOdoHistory] = useState(false);

  const activeMeta = selectedVehicle?.id ? (vehicleMetaMap[selectedVehicle.id] || selectedVehicle.meta || {}) : {};
  const [notesDraft, setNotesDraft] = useState('');
  const [reminderTitleDraft, setReminderTitleDraft] = useState('');
  const [reminderDateDraft, setReminderDateDraft] = useState('');
  const [notesSavedMsg, setNotesSavedMsg] = useState('');
  const [metaSyncedVehicleId, setMetaSyncedVehicleId] = useState(selectedVehicle?.id);

  if (selectedVehicle?.id !== metaSyncedVehicleId) {
    setMetaSyncedVehicleId(selectedVehicle?.id);
    setNotesDraft(activeMeta.notes || selectedVehicle?.notes || '');
    setReminderTitleDraft(activeMeta.reminderTitle || '');
    setReminderDateDraft(activeMeta.reminderDueDate || '');
    setNotesSavedMsg('');
    setOdoInput('');
    setOdoNoteInput('');
    setOdoError('');
    setPendingLowerOdo(null);
    setConfirmDeleteVehicleId(null);
  }

  // Milestone form states
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDesc, setMilestoneDesc] = useState('');
  const [milestoneDate, setMilestoneDate] = useState(todayIso);

  // Service history CRUD states
  const [historyScope, setHistoryScope] = useState('selected'); // 'selected' | 'all' | 'unassigned' | vehicleId
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState(null);
  const [serviceVehicleId, setServiceVehicleId] = useState(selectedVehicle?.id || '');
  const [serviceTitle, setServiceTitle] = useState('');
  const [serviceDate, setServiceDate] = useState(todayIso);
  const [serviceCategory, setServiceCategory] = useState('Maintenance');
  const [serviceStatus, setServiceStatus] = useState('maintenance');
  const [serviceDesc, setServiceDesc] = useState('');
  const [serviceOdometerInput, setServiceOdometerInput] = useState('');
  const [serviceCost, setServiceCost] = useState('');
  const [serviceFormError, setServiceFormError] = useState('');

  useEffect(() => {
    const dialog = addVehicleDialogRef.current;
    if (!dialog) return;
    if (showVehicleDialog && !dialog.open) {
      dialog.showModal();
    } else if (!showVehicleDialog && dialog.open) {
      dialog.close();
    }
  }, [showVehicleDialog]);

  const profileVehicles = Array.isArray(vehiclesList) && vehiclesList.length
    ? vehiclesList
    : selectedVehicle && selectedVehicle.source !== 'session'
      ? [selectedVehicle]
      : [];
  const profileIds = new Set(profileVehicles.map((vehicle) => vehicle.id));
  const baseFleet = profileVehicles.map((vehicle) => normaliseVehicleForDisplay(vehicle, 'profile'));
  if (selectedVehicle && selectedVehicle.source !== 'session' && !profileIds.has(selectedVehicle.id)) {
    baseFleet.push(normaliseVehicleForDisplay(selectedVehicle, 'profile'));
  }
  const allVehicles = useMemo(() => [...baseFleet, ...sessionVehicles], [baseFleet, sessionVehicles]);

  const filteredVehicles = allVehicles.filter((vehicle) => (
    garageFilter === 'All' || vehicle.type === garageFilter
  ));

  const milestones = Array.isArray(selectedVehicle?.legacyMilestones) ? selectedVehicle.legacyMilestones : [];
  const canSelectVehicle = typeof onSelectVehicle === 'function';
  const unitLabel = units === 'imperial' ? 'mi' : 'km';

  const openAddVehicleDialog = () => {
    setEditingCustomVehicleId(null);
    setVehicleNameInput('');
    setVehicleMakeInput('');
    setVehicleModelInput('');
    setVehicleYearInput('');
    setVehicleTypeInput('Motorcycle');
    setVehicleEngineInput('');
    setVehicleTransmissionInput('');
    setVehicleNicknameInput('');
    setVehicleNotesInput('');
    setVehicleFormError('');
    setShowVehicleDialog(true);
  };

  const openEditVehicleDialog = (vehicle) => {
    setEditingCustomVehicleId(vehicle.id);
    setVehicleNameInput(vehicle.name || '');
    setVehicleMakeInput(vehicle.make && vehicle.make !== 'Custom' ? vehicle.make : '');
    setVehicleModelInput(vehicle.model && vehicle.model !== 'Model details pending' ? vehicle.model : '');
    setVehicleYearInput(vehicle.year || '');
    setVehicleTypeInput(vehicle.type || 'Motorcycle');
    setVehicleEngineInput(vehicle.engine && vehicle.engine !== 'Engine details pending' ? vehicle.engine : '');
    setVehicleTransmissionInput(vehicle.transmission || '');
    setVehicleNicknameInput(vehicle.nickname || '');
    setVehicleNotesInput(vehicle.notes || '');
    setVehicleFormError('');
    setShowVehicleDialog(true);
  };

  const closeVehicleDialog = () => {
    setShowVehicleDialog(false);
    setVehicleFormError('');
  };

  const handleSaveCustomVehicle = (event) => {
    event.preventDefault();
    const cleanName = vehicleNameInput.trim();
    const cleanModel = vehicleModelInput.trim();
    if (!cleanName || !cleanModel) {
      setVehicleFormError('Vehicle name and model are required to register a profile.');
      return;
    }

    const payload = normaliseCustomVehicle({
      id: editingCustomVehicleId || `session-${Date.now()}`,
      name: cleanName,
      make: vehicleMakeInput.trim() || 'Custom',
      model: cleanModel,
      year: vehicleYearInput.trim(),
      type: vehicleTypeInput,
      engine: vehicleEngineInput.trim() || 'Engine details pending',
      transmission: vehicleTransmissionInput.trim(),
      nickname: vehicleNicknameInput.trim(),
      notes: vehicleNotesInput.trim(),
      mileage: 'Not recorded',
    });

    if (!payload) return;

    if (editingCustomVehicleId) {
      if (typeof onUpdateCustomVehicle === 'function') {
        onUpdateCustomVehicle(payload);
      } else {
        setInternalSessionVehicles((curr) => curr.map((v) => (v.id === payload.id ? payload : v)));
      }
    } else if (typeof onAddCustomVehicle === 'function') {
      onAddCustomVehicle(payload);
      onSelectVehicle?.(payload);
    } else {
      setInternalSessionVehicles((curr) => [...curr, payload]);
      onSelectVehicle?.(payload);
    }

    closeVehicleDialog();
  };

  const handleConfirmDeleteVehicle = (vehicleId) => {
    setConfirmDeleteVehicleId(null);
    if (typeof onDeleteCustomVehicle === 'function') {
      onDeleteCustomVehicle(vehicleId);
    } else {
      setInternalSessionVehicles((curr) => curr.filter((v) => v.id !== vehicleId));
    }
  };

  const handleOdometerSubmit = (event) => {
    event.preventDefault();
    if (!selectedVehicle?.id) return;
    const prevKm = activeMeta?.odometerKm ?? null;
    const check = validateOdometerUpdate(prevKm, odoInput, units);
    if (!check.valid) {
      setOdoError(check.reason);
      return;
    }
    setOdoError('');
    if (check.needsDecreaseConfirmation) {
      setPendingLowerOdo(check);
      return;
    }
    onRecordOdometer?.(selectedVehicle.id, check.canonicalKm, odoNoteInput);
    setOdoInput('');
    setOdoNoteInput('');
    setPendingLowerOdo(null);
  };

  const confirmLowerOdometer = () => {
    if (!pendingLowerOdo || !selectedVehicle?.id) return;
    onRecordOdometer?.(selectedVehicle.id, pendingLowerOdo.canonicalKm, odoNoteInput || 'Corrected reading');
    setOdoInput('');
    setOdoNoteInput('');
    setPendingLowerOdo(null);
  };

  const handleSaveNotesAndReminder = (event) => {
    event.preventDefault();
    if (!selectedVehicle?.id) return;
    onUpdateVehicleMeta?.(selectedVehicle.id, {
      notes: notesDraft.trim(),
      reminderTitle: reminderTitleDraft.trim(),
      reminderDueDate: reminderDateDraft.trim(),
    });
    setNotesSavedMsg('Saved locally for this vehicle.');
  };

  const openNewServiceForm = () => {
    setEditingRecordId(null);
    setServiceVehicleId(selectedVehicle?.id || '');
    setServiceTitle('');
    setServiceDate(todayIso());
    setServiceCategory('Maintenance');
    setServiceStatus('maintenance');
    setServiceDesc('');
    setServiceOdometerInput('');
    setServiceCost('');
    setServiceFormError('');
    setShowServiceForm(true);
  };

  const openEditServiceForm = (record) => {
    setEditingRecordId(record.id);
    setServiceVehicleId(record.vehicleId || '');
    setServiceTitle(record.title || '');
    setServiceDate(record.date || todayIso());
    setServiceCategory(record.category || 'Maintenance');
    setServiceStatus(record.status || 'maintenance');
    setServiceDesc(record.desc || '');
    setServiceOdometerInput(
      record.odometerKm !== undefined
        ? String(units === 'imperial' ? Math.round(record.odometerKm / 1.609344) : record.odometerKm)
        : '',
    );
    setServiceCost(record.cost !== undefined ? String(record.cost) : '');
    setServiceFormError('');
    setShowServiceForm(true);
  };

  const handleServiceSubmit = (event) => {
    event.preventDefault();
    const cleanTitle = serviceTitle.trim();
    const cleanDesc = serviceDesc.trim();
    if (!cleanTitle || !cleanDesc) {
      setServiceFormError('Service title and work summary are required.');
      return;
    }

    let parsedOdoKm;
    if (serviceOdometerInput.trim() !== '') {
      const num = Number(serviceOdometerInput);
      if (!Number.isFinite(num) || num < 0) {
        setServiceFormError('Optional odometer must be a non-negative number.');
        return;
      }
      parsedOdoKm = toCanonicalKm(num, units);
    }

    let parsedCost;
    if (serviceCost.trim() !== '') {
      const cNum = Number(serviceCost);
      if (!Number.isFinite(cNum) || cNum < 0) {
        setServiceFormError('Optional cost must be a non-negative amount.');
        return;
      }
      parsedCost = cNum;
    }

    const targetVehicle = allVehicles.find((v) => v.id === serviceVehicleId);
    const payload = {
      id: editingRecordId || Date.now(),
      vehicleId: serviceVehicleId || null,
      vehicleName: targetVehicle?.name || (serviceVehicleId ? serviceVehicleId : 'Unassigned'),
      title: cleanTitle,
      desc: cleanDesc,
      category: serviceCategory,
      status: serviceStatus,
      odometerKm: parsedOdoKm,
      cost: parsedCost,
      date: serviceDate || todayIso(),
    };

    if (editingRecordId && typeof onUpdateServiceRecord === 'function') {
      onUpdateServiceRecord(payload);
    } else {
      onAddServiceRecord?.(payload);
    }

    setShowServiceForm(false);
    setEditingRecordId(null);
    setServiceFormError('');
  };

  const { vehicleRecords: activeVehicleLogs, unassignedRecords } = filterServiceHistoryForVehicle(
    serviceHistory,
    selectedVehicle?.id,
  );

  const displayedServiceRecords = useMemo(() => {
    const list = Array.isArray(serviceHistory) ? serviceHistory : [];
    if (historyScope === 'all') return list;
    if (historyScope === 'unassigned') return list.filter((r) => !r.vehicleId);
    if (historyScope === 'selected') return list.filter((r) => selectedVehicle?.id && r.vehicleId === selectedVehicle.id);
    return list.filter((r) => r.vehicleId === historyScope);
  }, [serviceHistory, historyScope, selectedVehicle?.id]);

  const handleAddMilestoneSubmit = (event) => {
    event.preventDefault();
    if (!milestoneTitle.trim() || !milestoneDesc.trim()) return;

    onAddMilestone?.({
      id: `milestone-${Date.now()}`,
      title: milestoneTitle.trim(),
      desc: milestoneDesc.trim(),
      date: milestoneDate || todayIso(),
    });
    setMilestoneTitle('');
    setMilestoneDesc('');
    setMilestoneDate(todayIso());
    setShowMilestoneForm?.(false);
  };

  const activeOdometer = getDisplayOdometer(selectedVehicle, vehicleMetaMap, units);
  const odoHistory = Array.isArray(activeMeta?.odometerHistory) ? activeMeta.odometerHistory : [];
  const hasSpecs = selectedVehicle?.specs && Object.values(selectedVehicle.specs).some(Boolean);
  const latestActiveLog = activeVehicleLogs[0] || null;

  return (
    <section className="workspace-view workspace-garage">
      <div className="workspace-page">
        <header className="workspace-garage-header">
          <div>
            <p className="ui-eyebrow">Vehicle ownership hub · Local browser storage</p>
            <h1 className="ui-title">Garage</h1>
            <p className="ui-muted workspace-garage-lede">
              Manage your vehicles, track manual odometer &amp; service logs, and store ride milestones locally on this device.
            </p>
          </div>
          <button type="button" className="ui-btn ui-btn-primary" onClick={openAddVehicleDialog}>
            <Plus aria-hidden="true" size={17} /> Add custom vehicle
          </button>
        </header>

        {!isLocalStorageAvailable() && (
          <div className="workspace-hud-notice" role="alert">
            <span className="workspace-notice-mark" aria-hidden="true"><AlertTriangle size={18} /></span>
            <div>
              <strong>Browser storage unavailable</strong>
              <p>Local browser storage is disabled or blocked (e.g. private browsing). Vehicles, odometer entries, and service logs will stay active only until you refresh or close this tab.</p>
            </div>
          </div>
        )}

        <section aria-labelledby="fleet-title">
          <div className="workspace-garage-intro">
            <div>
              <h2 id="fleet-title">Registered vehicles ({allVehicles.length})</h2>
              <p className="ui-muted">Switching vehicle here updates Home, 3D Parts, HUD/Scanner, Acoustic Explorer, and Service Guide.</p>
            </div>
            <div className="workspace-filter-list" role="group" aria-label="Filter garage vehicles">
              {fleetFilters.map((filter) => (
                <button
                  type="button"
                  key={filter}
                  className={`workspace-filter ${garageFilter === filter ? 'is-active' : ''}`}
                  onClick={() => setGarageFilter(filter)}
                  aria-pressed={garageFilter === filter}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {filteredVehicles.length ? (
            <div className="workspace-fleet-grid">
              {filteredVehicles.map((vehicle) => {
                const isActive = selectedVehicle?.id === vehicle.id;
                const isSession = vehicle.source === 'session';
                const cardOdo = getDisplayOdometer(vehicle, vehicleMetaMap, units);
                const logCount = filterServiceHistoryForVehicle(serviceHistory, vehicle.id).vehicleRecords.length;
                const isConfirmingDelete = confirmDeleteVehicleId === vehicle.id;
                return (
                  <article className={`workspace-fleet-card ui-card ${isActive ? 'is-active' : ''}`} key={vehicle.id}>
                    <div className="workspace-fleet-card-top">
                      {isActive
                        ? <span className="ui-tag ui-tag-success">Active profile</span>
                        : <span className="ui-tag ui-tag-demo">{isSession ? 'Custom vehicle' : 'Built-in catalogue'}</span>}
                      {vehicle.nickname && <span className="workspace-nickname-pill">{vehicle.nickname}</span>}
                    </div>
                    <h3>{vehicle.name}</h3>
                    <p className="workspace-fleet-model">
                      {vehicle.make} · {vehicle.model}{vehicle.year ? ` (${vehicle.year})` : ''}
                    </p>
                    <dl className="workspace-fleet-facts">
                      <div><dt>Category</dt><dd>{vehicle.type}</dd></div>
                      <div><dt>Odometer ({cardOdo.source})</dt><dd>{cardOdo.text}</dd></div>
                      <div><dt>Engine / Drive</dt><dd>{vehicle.engine}{vehicle.transmission ? ` · ${vehicle.transmission}` : ''}</dd></div>
                      <div><dt>Service logs</dt><dd>{logCount} {logCount === 1 ? 'record' : 'records'}</dd></div>
                    </dl>
                    <p className="workspace-session-note">
                      {isSession
                        ? 'Custom local vehicle · OEM part specs & schematics unavailable unless manually noted.'
                        : 'Built-in offline reference catalogue.'}
                    </p>

                    <div className="workspace-fleet-actions-row">
                      {canSelectVehicle && !isActive && (
                        <button
                          type="button"
                          className="ui-btn ui-btn-primary workspace-fleet-action-btn"
                          onClick={() => onSelectVehicle(vehicle)}
                        >
                          Use profile <ArrowUpRight aria-hidden="true" size={15} />
                        </button>
                      )}
                      {isSession && !isConfirmingDelete && (
                        <>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => openEditVehicleDialog(vehicle)}
                            aria-label={`Edit ${vehicle.name}`}
                          >
                            <Edit3 size={14} aria-hidden="true" /> Edit
                          </button>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => setConfirmDeleteVehicleId(vehicle.id)}
                            aria-label={`Remove ${vehicle.name}`}
                          >
                            <Trash2 size={14} aria-hidden="true" /> Remove
                          </button>
                        </>
                      )}
                    </div>

                    {isSession && isConfirmingDelete && (
                      <div className="workspace-confirm-strip" role="alert">
                        <span>Remove <strong>{vehicle.name}</strong>? Service records remain preserved as unassigned.</span>
                        <div className="workspace-confirm-buttons">
                          <button
                            type="button"
                            className="ui-btn ui-btn-danger"
                            onClick={() => handleConfirmDeleteVehicle(vehicle.id)}
                          >
                            Confirm remove
                          </button>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => setConfirmDeleteVehicleId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="ui-empty workspace-empty-state">
              <Wrench aria-hidden="true" size={22} />
              <strong>No {garageFilter.toLowerCase()} vehicles yet</strong>
              <span>Add a custom local vehicle profile to keep tracking here.</span>
            </div>
          )}
        </section>

        <section className="workspace-active-profile ui-card" aria-labelledby="active-profile-title">
          <div className="workspace-section-heading">
            <div>
              <p className="ui-eyebrow">Active vehicle profile · {selectedVehicle?.source === 'session' ? 'User-created custom vehicle' : 'Built-in catalogue vehicle'}</p>
              <h2 id="active-profile-title">{selectedVehicle?.name || 'No vehicle selected'}</h2>
              <p className="ui-muted">
                {selectedVehicle?.make || 'Custom'} · {selectedVehicle?.model || 'Unavailable'}
                {selectedVehicle?.year ? ` · ${selectedVehicle.year}` : ''}
                {selectedVehicle?.nickname ? ` · "${selectedVehicle.nickname}"` : ''}
              </p>
            </div>
            <div className="workspace-profile-illustration" aria-hidden="true">
              <img src="/hud_motorcycle_wireframe.jpg" alt="" loading="lazy" decoding="async" />
              <span>{selectedVehicle?.type || 'Vehicle'}</span>
            </div>
          </div>

          <nav className="workspace-profile-tabs" aria-label="Vehicle profile sections">
            {['overview', 'timeline', 'documents'].map((tab) => (
              <button
                type="button"
                key={tab}
                className={activeProfileTab === tab ? 'is-active' : ''}
                onClick={() => setActiveProfileTab(tab)}
                aria-current={activeProfileTab === tab ? 'page' : undefined}
              >
                {tab}
              </button>
            ))}
          </nav>

          {activeProfileTab === 'overview' && (
            <div className="workspace-profile-overview">
              <div className="workspace-profile-split-specs">
                <div>
                  <h3 className="workspace-spec-group-title">
                    {hasSpecs ? 'Manufacturer Reference Specs' : 'Manufacturer Reference Specs (Unavailable)'}
                  </h3>
                  <div className="workspace-profile-detail-grid">
                    <div><span>Engine / Powertrain</span><strong>{selectedVehicle?.engine || 'Unavailable'}</strong></div>
                    <div><span>Power output</span><strong>{selectedVehicle?.power || 'Unavailable'}</strong></div>
                    <div><span>Engine oil &amp; capacity</span><strong>{hasSpecs ? `${selectedVehicle.specs.oilType || 'Unavailable'} · ${selectedVehicle.specs.oilCapacity || 'Unavailable'}` : 'Unavailable'}</strong></div>
                    <div><span>Spark plug gap</span><strong>{selectedVehicle?.specs?.sparkPlugGap || 'Unavailable'}</strong></div>
                    <div><span>Tire target (F / R)</span><strong>{hasSpecs ? `${selectedVehicle.specs.tirePressureFront || 'Unavailable'} / ${selectedVehicle.specs.tirePressureRear || 'Unavailable'}` : 'Unavailable'}</strong></div>
                    <div><span>Service logs linked</span><strong>{activeVehicleLogs.length} {activeVehicleLogs.length === 1 ? 'record' : 'records'}{latestActiveLog ? ` (latest ${formatDate(latestActiveLog.date)})` : ''}</strong></div>
                  </div>
                </div>

                <div className="workspace-odometer-panel">
                  <div className="workspace-odometer-head">
                    <div>
                      <span className="ui-eyebrow">Manual Odometer &amp; Schedule ({unitLabel})</span>
                      <h3>
                        <Gauge size={17} aria-hidden="true" style={{ display: 'inline', marginRight: '6px' }} />
                        {activeOdometer.text}
                      </h3>
                      <p className="ui-muted">{activeOdometer.source}{activeMeta?.odometerUpdatedAt ? ` · updated ${formatDate(activeMeta.odometerUpdatedAt)}` : ''}</p>
                    </div>
                    {odoHistory.length > 0 && (
                      <button
                        type="button"
                        className="ui-btn ui-btn-quiet"
                        onClick={() => setShowOdoHistory((prev) => !prev)}
                      >
                        {showOdoHistory ? 'Hide history' : `History (${odoHistory.length})`}
                      </button>
                    )}
                  </div>

                  <form className="workspace-odo-form" onSubmit={handleOdometerSubmit}>
                    <label className="ui-label" htmlFor="manual-odo-input">
                      Update manual reading ({unitLabel})
                    </label>
                    <div className="workspace-odo-input-row">
                      <input
                        id="manual-odo-input"
                        className="ui-input"
                        type="number"
                        min="0"
                        step="1"
                        value={odoInput}
                        onChange={(e) => {
                          setOdoInput(e.target.value);
                          setOdoError('');
                          setPendingLowerOdo(null);
                        }}
                        placeholder={`e.g. ${units === 'imperial' ? '12500' : '20100'}`}
                      />
                      <input
                        aria-label="Optional odometer note"
                        className="ui-input"
                        type="text"
                        value={odoNoteInput}
                        onChange={(e) => setOdoNoteInput(e.target.value)}
                        placeholder="Note (optional)"
                      />
                      <button type="submit" className="ui-btn ui-btn-primary">
                        Update
                      </button>
                    </div>
                    {odoError && <p className="workspace-field-error" role="alert">{odoError}</p>}
                  </form>

                  {pendingLowerOdo && (
                    <div className="workspace-confirm-strip" role="alert">
                      <span>
                        <AlertTriangle size={14} aria-hidden="true" style={{ display: 'inline', marginRight: '4px' }} />
                        Entered reading ({formatDistance(pendingLowerOdo.canonicalKm, units)}) is lower than your previously saved reading ({formatDistance(pendingLowerOdo.previousKm, units)}). Confirm this correction?
                      </span>
                      <div className="workspace-confirm-buttons">
                        <button type="button" className="ui-btn ui-btn-primary" onClick={confirmLowerOdometer}>Confirm update</button>
                        <button type="button" className="ui-btn ui-btn-quiet" onClick={() => setPendingLowerOdo(null)}>Cancel</button>
                      </div>
                    </div>
                  )}

                  {showOdoHistory && odoHistory.length > 0 && (
                    <ul className="workspace-odo-history" aria-label="Recorded odometer history">
                      {odoHistory.map((item, idx) => (
                        <li key={`${item.km}-${item.date}-${idx}`}>
                          <strong>{formatDistance(item.km, units)}</strong>
                          <span>{formatDate(item.date)}{item.note ? ` · ${item.note}` : ''}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form className="workspace-notes-form" onSubmit={handleSaveNotesAndReminder}>
                    <label className="ui-label" htmlFor="vehicle-user-notes">User notes <span>(local only)</span></label>
                    <textarea
                      id="vehicle-user-notes"
                      className="ui-input workspace-textarea"
                      value={notesDraft}
                      onChange={(e) => {
                        setNotesDraft(e.target.value);
                        setNotesSavedMsg('');
                      }}
                      placeholder="Tyre brand, battery install date, registration or personal notes..."
                    />
                    <div className="workspace-reminder-grid">
                      <div>
                        <label className="ui-label" htmlFor="vehicle-reminder-title">User reminder <span>(optional)</span></label>
                        <input
                          id="vehicle-reminder-title"
                          className="ui-input"
                          type="text"
                          value={reminderTitleDraft}
                          onChange={(e) => {
                            setReminderTitleDraft(e.target.value);
                            setNotesSavedMsg('');
                          }}
                          placeholder="e.g. Check engine oil"
                        />
                      </div>
                      <div>
                        <label className="ui-label" htmlFor="vehicle-reminder-date">Target date</label>
                        <input
                          id="vehicle-reminder-date"
                          className="ui-input"
                          type="date"
                          value={reminderDateDraft}
                          onChange={(e) => {
                            setReminderDateDraft(e.target.value);
                            setNotesSavedMsg('');
                          }}
                        />
                      </div>
                    </div>
                    <div className="workspace-notes-footer">
                      <button type="submit" className="ui-btn ui-btn-quiet">Save notes &amp; reminder</button>
                      {notesSavedMsg && <span className="ui-muted">{notesSavedMsg}</span>}
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {activeProfileTab === 'timeline' && (
            <div className="workspace-profile-timeline">
              <div className="workspace-profile-tab-heading">
                <div>
                  <h3>Ride &amp; ownership milestones</h3>
                  <p className="ui-muted">Manual logbook saved locally per vehicle — no GPS or automatic ride detection.</p>
                </div>
                <button type="button" className="ui-btn ui-btn-quiet" onClick={() => setShowMilestoneForm?.(!showMilestoneForm)}>
                  <Plus aria-hidden="true" size={16} /> Log milestone
                </button>
              </div>

              {showMilestoneForm && (
                <form className="workspace-form ui-card" onSubmit={handleAddMilestoneSubmit}>
                  <div className="workspace-form-heading">
                    <div><p className="ui-eyebrow">New entry</p><h3>Record a milestone</h3></div>
                    <button type="button" className="workspace-icon-button" onClick={() => setShowMilestoneForm?.(false)} aria-label="Close milestone form">
                      <X aria-hidden="true" size={17} />
                    </button>
                  </div>
                  <label className="ui-label" htmlFor="milestone-title">Milestone title</label>
                  <input id="milestone-title" className="ui-input" type="text" value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="e.g. Monsoon touring prep" required />
                  <label className="ui-label" htmlFor="milestone-date">Date</label>
                  <input id="milestone-date" className="ui-input" type="date" value={milestoneDate} onChange={(event) => setMilestoneDate(event.target.value)} />
                  <label className="ui-label" htmlFor="milestone-description">Description / memory</label>
                  <textarea id="milestone-description" className="ui-input workspace-textarea" value={milestoneDesc} onChange={(event) => setMilestoneDesc(event.target.value)} placeholder="What happened on this ride or ownership stage?" required />
                  <button type="submit" className="ui-btn ui-btn-primary">Save milestone <Check aria-hidden="true" size={16} /></button>
                </form>
              )}

              {milestones.length ? (
                <ol className="workspace-timeline-list">
                  {milestones.map((milestone) => (
                    <li key={milestone.id}>
                      <span className="workspace-timeline-marker" aria-hidden="true" />
                      <div><time dateTime={milestone.date}>{formatDate(milestone.date)}</time><h4>{milestone.title}</h4><p>{milestone.desc}</p></div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="ui-empty workspace-empty-state"><CalendarDays aria-hidden="true" size={21} /><strong>No milestones logged yet</strong><span>Record a manual ownership or trip milestone here.</span></div>
              )}
            </div>
          )}

          {activeProfileTab === 'documents' && (
            <div className="workspace-document-grid">
              <div className="workspace-document-placeholder"><FileText aria-hidden="true" size={20} /><div><strong>Registration &amp; PUC tracking</strong><span>Store local renewal notes in Overview &rarr; User notes. Binary document upload is unavailable in this frontend app.</span></div></div>
              <div className="workspace-document-placeholder"><FileText aria-hidden="true" size={20} /><div><strong>User-entered schedule</strong><span>{activeMeta?.reminderTitle ? `Next note: ${activeMeta.reminderTitle}${activeMeta.reminderDueDate ? ` (${formatDate(activeMeta.reminderDueDate)})` : ''}` : 'No custom reminder configured yet.'}</span></div></div>
            </div>
          )}
        </section>

        <section className="workspace-service-section" aria-labelledby="service-log-title">
          <div className="workspace-section-heading workspace-section-heading-compact">
            <div>
              <p className="ui-eyebrow">Service history &amp; DIY logbook · Local storage</p>
              <h2 id="service-log-title">Maintenance records ({displayedServiceRecords.length})</h2>
            </div>
            <div className="workspace-service-header-controls">
              <label className="profile-visually-hidden" htmlFor="history-filter-select">Filter records by vehicle</label>
              <select
                id="history-filter-select"
                className="ui-input workspace-history-select"
                value={historyScope}
                onChange={(e) => setHistoryScope(e.target.value)}
              >
                <option value="selected">Active vehicle: {selectedVehicle?.name || 'None'}</option>
                <option value="all">All registered vehicles ({serviceHistory.length})</option>
                {allVehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
                {unassignedRecords.length > 0 && (
                  <option value="unassigned">Unassigned legacy ({unassignedRecords.length})</option>
                )}
              </select>
              <button type="button" className="ui-btn ui-btn-primary" onClick={openNewServiceForm}>
                <Plus aria-hidden="true" size={16} /> Log service
              </button>
            </div>
          </div>

          {showServiceForm && (
            <form className="workspace-form ui-card" onSubmit={handleServiceSubmit}>
              <div className="workspace-form-heading">
                <div>
                  <p className="ui-eyebrow">{editingRecordId ? 'Edit entry' : 'New service entry'}</p>
                  <h3>{editingRecordId ? 'Update maintenance record' : 'Record inspection or maintenance'}</h3>
                </div>
                <button type="button" className="workspace-icon-button" onClick={() => setShowServiceForm(false)} aria-label="Close service form">
                  <X aria-hidden="true" size={17} />
                </button>
              </div>

              <div className="workspace-form-two-col">
                <div>
                  <label className="ui-label" htmlFor="service-vehicle">Vehicle</label>
                  <select id="service-vehicle" className="ui-input" value={serviceVehicleId} onChange={(e) => setServiceVehicleId(e.target.value)}>
                    {allVehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                    <option value="">Unassigned</option>
                  </select>
                </div>
                <div>
                  <label className="ui-label" htmlFor="service-date">Date</label>
                  <input id="service-date" className="ui-input" type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} />
                </div>
              </div>

              <label className="ui-label" htmlFor="service-title">Title</label>
              <input id="service-title" className="ui-input" type="text" value={serviceTitle} onChange={(e) => setServiceTitle(e.target.value)} placeholder="e.g. Engine oil & filter change" required />

              <div className="workspace-form-two-col">
                <div>
                  <label className="ui-label" htmlFor="service-category">Category</label>
                  <select id="service-category" className="ui-input" value={serviceCategory} onChange={(e) => setServiceCategory(e.target.value)}>
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label" htmlFor="service-status">Completion status</label>
                  <select id="service-status" className="ui-input" value={serviceStatus} onChange={(e) => setServiceStatus(e.target.value)}>
                    {Object.entries(SERVICE_STATUS_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="ui-label" htmlFor="service-description">Work notes / observations</label>
              <textarea id="service-description" className="ui-input workspace-textarea" value={serviceDesc} onChange={(e) => setServiceDesc(e.target.value)} placeholder="Parts checked, oil used, slack adjusted, or shop notes" required />

              <div className="workspace-form-two-col">
                <div>
                  <label className="ui-label" htmlFor="service-odo">Odometer in {unitLabel} <span>(optional)</span></label>
                  <input id="service-odo" className="ui-input" type="number" min="0" value={serviceOdometerInput} onChange={(e) => setServiceOdometerInput(e.target.value)} placeholder="e.g. 22450" />
                </div>
                <div>
                  <label className="ui-label" htmlFor="service-cost">Cost in ₹ <span>(optional)</span></label>
                  <input id="service-cost" className="ui-input" type="number" min="0" value={serviceCost} onChange={(e) => setServiceCost(e.target.value)} placeholder="0" />
                </div>
              </div>

              {serviceFormError && <p className="workspace-field-error" role="alert">{serviceFormError}</p>}

              <button type="submit" className="ui-btn ui-btn-primary">
                {editingRecordId ? 'Save changes' : 'Save service entry'} <Check aria-hidden="true" size={16} />
              </button>
            </form>
          )}

          {displayedServiceRecords.length ? (
            <div className="workspace-service-list">
              {displayedServiceRecords.map((service) => {
                const statusText = SERVICE_STATUS_LABELS[service.status] || SERVICE_STATUS_LABELS.maintenance;
                const matchedVehicleName = allVehicles.find((v) => v.id === service.vehicleId)?.name
                  || service.vehicleName
                  || (service.vehicleId ? service.vehicleId : 'Unassigned legacy');
                const isConfirmingDel = confirmDeleteRecordId === service.id;
                return (
                  <article className="workspace-service-entry ui-card" key={service.id}>
                    <div className="workspace-service-entry-main">
                      <div className="workspace-service-meta-row">
                        <time dateTime={service.date}>{formatDate(service.date)}</time>
                        <span className="workspace-service-pill">{matchedVehicleName}</span>
                        <span className="workspace-service-pill">{service.category || 'Maintenance'}</span>
                        <span className={`ui-tag ${service.status === 'inspected' ? 'ui-tag-warning' : 'ui-tag-success'}`}>
                          {statusText}
                        </span>
                      </div>
                      <h3>{service.title}</h3>
                      <p>{service.desc}</p>
                      {(service.odometerKm !== undefined || service.cost !== undefined) && (
                        <div className="workspace-service-extras">
                          {service.odometerKm !== undefined && (
                            <span>Odometer: <strong>{formatDistance(service.odometerKm, units)}</strong></span>
                          )}
                          {service.cost !== undefined && (
                            <span>Cost: <strong>₹{Number(service.cost).toLocaleString('en-IN')}</strong></span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="workspace-service-actions">
                      {!service.vehicleId && typeof onAssignServiceRecord === 'function' && selectedVehicle?.id && (
                        <button
                          type="button"
                          className="ui-btn ui-btn-quiet"
                          onClick={() => onAssignServiceRecord(service.id, selectedVehicle)}
                        >
                          Assign to {selectedVehicle.name}
                        </button>
                      )}
                      {!isConfirmingDel ? (
                        <>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => openEditServiceForm(service)}
                            aria-label={`Edit service record ${service.title}`}
                          >
                            <Edit3 size={14} aria-hidden="true" /> Edit
                          </button>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => setConfirmDeleteRecordId(service.id)}
                            aria-label={`Delete service record ${service.title}`}
                          >
                            <Trash2 size={14} aria-hidden="true" /> Delete
                          </button>
                        </>
                      ) : (
                        <div className="workspace-confirm-buttons" role="alert">
                          <button
                            type="button"
                            className="ui-btn ui-btn-danger"
                            onClick={() => {
                              setConfirmDeleteRecordId(null);
                              onDeleteServiceRecord?.(service.id);
                            }}
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => setConfirmDeleteRecordId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="ui-empty workspace-empty-state">
              <Wrench aria-hidden="true" size={21} />
              <strong>No service records in this view</strong>
              <span>Log an inspection, maintenance job, or service invoice for this vehicle above.</span>
            </div>
          )}
        </section>
      </div>

      <dialog
        ref={addVehicleDialogRef}
        className="workspace-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeVehicleDialog();
        }}
        onClose={closeVehicleDialog}
        aria-labelledby="add-vehicle-title"
      >
        <form method="dialog" className="workspace-dialog-form" onSubmit={handleSaveCustomVehicle}>
          <div className="workspace-form-heading">
            <div>
              <p className="ui-eyebrow">{editingCustomVehicleId ? 'Edit custom vehicle' : 'Add local vehicle'}</p>
              <h2 id="add-vehicle-title">{editingCustomVehicleId ? 'Update vehicle profile' : 'Register custom vehicle'}</h2>
            </div>
            <button type="button" className="workspace-icon-button" onClick={closeVehicleDialog} aria-label="Close vehicle dialog">
              <X aria-hidden="true" size={18} />
            </button>
          </div>
          <p className="workspace-dialog-note">
            Saved locally in browser storage. Custom profiles do not receive fabricated OEM specifications or component lists.
          </p>

          <label className="ui-label" htmlFor="new-vehicle-name">Display name *</label>
          <input id="new-vehicle-name" className="ui-input" type="text" value={vehicleNameInput} onChange={(e) => setVehicleNameInput(e.target.value)} placeholder="e.g. Daily CB Shine" autoFocus required />

          <div className="workspace-form-two-col">
            <div>
              <label className="ui-label" htmlFor="new-vehicle-make">Manufacturer <span>(optional)</span></label>
              <input id="new-vehicle-make" className="ui-input" type="text" value={vehicleMakeInput} onChange={(e) => setVehicleMakeInput(e.target.value)} placeholder="e.g. Honda" />
            </div>
            <div>
              <label className="ui-label" htmlFor="new-vehicle-model">Model *</label>
              <input id="new-vehicle-model" className="ui-input" type="text" value={vehicleModelInput} onChange={(e) => setVehicleModelInput(e.target.value)} placeholder="e.g. CB Shine SP" required />
            </div>
          </div>

          <div className="workspace-form-two-col">
            <div>
              <label className="ui-label" htmlFor="new-vehicle-type">Category</label>
              <select id="new-vehicle-type" className="ui-input" value={vehicleTypeInput} onChange={(e) => setVehicleTypeInput(e.target.value)}>
                <option value="Motorcycle">Motorcycle</option>
                <option value="Scooter">Scooter</option>
                <option value="Car">Car</option>
              </select>
            </div>
            <div>
              <label className="ui-label" htmlFor="new-vehicle-year">Year / Generation <span>(optional)</span></label>
              <input id="new-vehicle-year" className="ui-input" type="text" value={vehicleYearInput} onChange={(e) => setVehicleYearInput(e.target.value)} placeholder="e.g. 2022 BS6" />
            </div>
          </div>

          <div className="workspace-form-two-col">
            <div>
              <label className="ui-label" htmlFor="new-vehicle-engine">Engine displacement <span>(optional)</span></label>
              <input id="new-vehicle-engine" className="ui-input" type="text" value={vehicleEngineInput} onChange={(e) => setVehicleEngineInput(e.target.value)} placeholder="e.g. 124cc single" />
            </div>
            <div>
              <label className="ui-label" htmlFor="new-vehicle-transmission">Transmission <span>(optional)</span></label>
              <input id="new-vehicle-transmission" className="ui-input" type="text" value={vehicleTransmissionInput} onChange={(e) => setVehicleTransmissionInput(e.target.value)} placeholder="e.g. 5-speed / CVT" />
            </div>
          </div>

          <label className="ui-label" htmlFor="new-vehicle-nickname">Registration / Nickname <span>(optional)</span></label>
          <input id="new-vehicle-nickname" className="ui-input" type="text" value={vehicleNicknameInput} onChange={(e) => setVehicleNicknameInput(e.target.value)} placeholder="e.g. KA-01 / Silver Commuter" />

          <label className="ui-label" htmlFor="new-vehicle-notes">Notes <span>(optional)</span></label>
          <textarea id="new-vehicle-notes" className="ui-input workspace-textarea" value={vehicleNotesInput} onChange={(e) => setVehicleNotesInput(e.target.value)} placeholder="Any purchase or maintenance notes..." />

          {vehicleFormError && <p className="workspace-field-error" role="alert">{vehicleFormError}</p>}

          <div className="workspace-dialog-actions">
            <button type="button" className="ui-btn ui-btn-quiet" onClick={closeVehicleDialog}>Cancel</button>
            <button type="submit" className="ui-btn ui-btn-primary">
              {editingCustomVehicleId ? 'Save vehicle updates' : 'Save custom vehicle'} <Check aria-hidden="true" size={16} />
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
