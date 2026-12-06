import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import Navbar from './components/Navbar';
import KineticBackground from './components/KineticBackground';
import EnginiumLogoMark from './components/EnginiumLogoMark';
import LandingView from './views/LandingView';
const HomeView = lazy(() => import('./views/HomeView'));
const DiagnoseView = lazy(() => import('./views/DiagnoseView'));
const LearnView = lazy(() => import('./views/LearnView'));
const GarageView = lazy(() => import('./views/GarageView'));
const HudDiagnosticsView = lazy(() => import('./views/HudDiagnosticsView'));
const AcousticView = lazy(() => import('./views/AcousticView'));
const ProfileView = lazy(() => import('./views/ProfileView'));
const DesignBoardView = lazy(() => import('./views/DesignBoardView'));
import { vehiclesData } from './data/vehicles';
import {
  detachServiceHistoryForDeletedVehicle,
  getMergedMilestones,
  loadCustomVehicles,
  loadMilestonesMap,
  loadPreferences,
  loadSelectedVehicleId,
  loadServiceHistory,
  loadVehicleMetaMap,
  normaliseCustomVehicle,
  normaliseServiceRecord,
  saveCustomVehicles,
  saveMilestonesMap,
  savePreferences,
  saveSelectedVehicleId,
  saveServiceHistory,
  saveVehicleMetaMap,
} from './utils/storage';
import {
  ShieldAlert, X, PhoneCall, Play, Monitor, LayoutGrid,
  PanelLeftClose, PanelLeftOpen,
  Compass, ChevronDown, Activity, Zap, BookOpen, User, Scan,
  Sparkles,
} from 'lucide-react';

export default function App() {
  // Viewport mode: 'website' (Full responsive desktop) | 'app' (Mobile phone frame) | 'flow' (Figma canvas)
  const [viewMode, setViewMode] = useState('website');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Navigation & Splash: Landing page is the primary entrance
  const [showSplash, setShowSplash] = useState(false);
  const [activeTab, setActiveTab] = useState('landing');
  const [emergencyMode, setEmergencyMode] = useState(false);
  const navItemRefs = useRef({});

  // Smooth auto-scroll active sidebar tab into view when activeTab changes
  useEffect(() => {
    if (activeTab && navItemRefs.current[activeTab]) {
      try {
        navItemRefs.current[activeTab]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest'
        });
      } catch (e) {
        // Fallback for environments lacking smooth scroll support
      }
    }
  }, [activeTab]);

  const [customVehicles, setCustomVehicles] = useState(() => loadCustomVehicles());
  const [customMilestones, setCustomMilestones] = useState(() => loadMilestonesMap());
  const [vehicleMetaMap, setVehicleMetaMap] = useState(() => loadVehicleMetaMap());
  const [preferences, setPreferences] = useState(() => loadPreferences());

  const [selectedVehicleState, setSelectedVehicleState] = useState(() => {
    const savedId = loadSelectedVehicleId();
    if (savedId) {
      const builtIn = vehiclesData.find((v) => v.id === savedId);
      if (builtIn) return builtIn;
      const custom = loadCustomVehicles().find((v) => v.id === savedId);
      if (custom) return custom;
    }
    return vehiclesData[0];
  });

  const allVehicles = React.useMemo(
    () => [...vehiclesData, ...customVehicles],
    [customVehicles],
  );

  const selectedVehicle = React.useMemo(() => {
    const base = allVehicles.find((v) => v.id === selectedVehicleState?.id) || selectedVehicleState || vehiclesData[0];
    return {
      ...base,
      specs: base?.specs && typeof base.specs === 'object' ? base.specs : {},
      parts: Array.isArray(base?.parts) ? base.parts : [],
      legacyMilestones: getMergedMilestones(base, customMilestones),
      meta: base?.id && vehicleMetaMap[base.id] ? vehicleMetaMap[base.id] : null,
    };
  }, [allVehicles, selectedVehicleState, customMilestones, vehicleMetaMap]);

  const setSelectedVehicle = (nextVehicleOrUpdater) => {
    setSelectedVehicleState((prev) => {
      const resolved = typeof nextVehicleOrUpdater === 'function'
        ? nextVehicleOrUpdater(prev)
        : nextVehicleOrUpdater;
      if (!resolved) return prev;
      if (resolved.id && resolved.id !== prev?.id) {
        setInspectionRequest(null);
        setActiveDiagnosis(null);
        const nextParts = Array.isArray(resolved.parts) ? resolved.parts : [];
        setSelectedPart(nextParts[0] || null);
      }
      return resolved;
    });
  };

  // Lifted HomeView States
  const [showDropdown, setShowDropdown] = useState(false);
  const vehicleMenuRef = useRef(null);

  useEffect(() => {
    if (!showDropdown) return undefined;
    const handlePointerDown = (event) => {
      if (vehicleMenuRef.current && !vehicleMenuRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowDropdown(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showDropdown]);

  // Lifted DiagnoseView States
  const [diagnoseInput, setDiagnoseInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [activeDiagnosis, setActiveDiagnosis] = useState(null);
  const [loading, setLoading] = useState(false);

  // Lifted LearnView States
  const [activeSegment, setActiveSegment] = useState('parts');
  const [selectedPart, setSelectedPart] = useState(vehiclesData[0].parts[0]);
  const [selectedModule, setSelectedModule] = useState(null);
  const [showQuizResult, setShowQuizResult] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [inspectionRequest, setInspectionRequest] = useState(null);
  const [previousTab, setPreviousTab] = useState(activeTab);

  if (previousTab !== activeTab) {
    setPreviousTab(activeTab);
    if (previousTab === 'learn' && inspectionRequest) {
      setInspectionRequest(null);
    }
  }

  const handleInspectPart = (request) => {
    if (!request || typeof request !== 'object') return;
    const requestedVehicle = request.vehicleId
      ? allVehicles.find((v) => v.id === request.vehicleId)
      : selectedVehicle;
    const targetVehicle = requestedVehicle || null;
    if (!targetVehicle) {
      setActiveSegment('parts');
      setInspectionRequest({ ...request, _status: 'unknown-vehicle' });
      setActiveTab('learn');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetVehicle.id !== selectedVehicle?.id) {
      setSelectedVehicle(targetVehicle);
    }
    const partsList = Array.isArray(targetVehicle.parts) ? targetVehicle.parts : [];
    const validIds = new Set(partsList.map((p) => p.id));
    const part = partsList.find((p) => p.id === request.targetPartId);
    const validRelatedIds = Array.isArray(request.relatedPartIds)
      ? Array.from(new Set(request.relatedPartIds.filter((id) => typeof id === 'string' && validIds.has(id) && id !== request.targetPartId)))
      : [];

    setActiveSegment('parts');
    setActiveTab('learn');
    if (!part) {
      setInspectionRequest({
        ...request,
        vehicleName: targetVehicle.name,
        relatedPartIds: validRelatedIds,
        _status: 'missing-part',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSelectedPart(part);
    setInspectionRequest({
      ...request,
      relatedPartIds: validRelatedIds,
      _status: 'resolved',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Lifted GarageView States
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);

  // Global state for logged DIY actions with localStorage persistence
  const [serviceHistory, setServiceHistory] = useState(() => loadServiceHistory());

  useEffect(() => {
    if (selectedVehicle?.id) {
      saveSelectedVehicleId(selectedVehicle.id);
    }
  }, [selectedVehicle?.id]);

  useEffect(() => {
    saveServiceHistory(serviceHistory);
  }, [serviceHistory]);

  useEffect(() => {
    saveCustomVehicles(customVehicles);
  }, [customVehicles]);

  useEffect(() => {
    saveMilestonesMap(customMilestones);
  }, [customMilestones]);

  useEffect(() => {
    saveVehicleMetaMap(vehicleMetaMap);
  }, [vehicleMetaMap]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  const handleAddCustomVehicle = (rawVehicle) => {
    const clean = normaliseCustomVehicle(rawVehicle);
    if (!clean) return;
    setCustomVehicles((prev) => {
      if (prev.some((v) => v.id === clean.id)) return prev;
      return [...prev, clean];
    });
  };

  const handleUpdateCustomVehicle = (rawVehicle) => {
    const clean = normaliseCustomVehicle(rawVehicle);
    if (!clean) return;
    setCustomVehicles((prev) => prev.map((v) => (v.id === clean.id ? clean : v)));
    if (selectedVehicleState?.id === clean.id) {
      setSelectedVehicleState(clean);
    }
  };

  const handleDeleteCustomVehicle = (vehicleId) => {
    if (!vehicleId) return;
    const victim = customVehicles.find((v) => v.id === vehicleId);
    setCustomVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
    // Never destroy historical service logs when a vehicle is removed; preserve as unassigned
    setServiceHistory((prev) => detachServiceHistoryForDeletedVehicle(prev, vehicleId, victim?.name || ''));
    if (selectedVehicleState?.id === vehicleId) {
      setSelectedVehicleState(vehiclesData[0]);
      setSelectedPart(vehiclesData[0].parts[0] || null);
      setInspectionRequest(null);
    }
  };

  const handleRecordOdometer = (vehicleId, canonicalKm, note = '') => {
    if (!vehicleId || !Number.isFinite(Number(canonicalKm)) || Number(canonicalKm) < 0) return;
    const cleanKm = Math.round(Number(canonicalKm));
    const date = new Date().toISOString().split('T')[0];
    setVehicleMetaMap((prev) => {
      const existing = prev[vehicleId] || { odometerHistory: [], notes: '', reminderTitle: '', reminderDueDate: '', reminderDueKm: null };
      const prevHistory = Array.isArray(existing.odometerHistory) ? existing.odometerHistory : [];
      const nextHistory = [{ km: cleanKm, date, note: String(note || '').trim() }, ...prevHistory].slice(0, 20);
      return {
        ...prev,
        [vehicleId]: {
          ...existing,
          odometerKm: cleanKm,
          odometerUpdatedAt: date,
          odometerHistory: nextHistory,
        },
      };
    });
  };

  const handleUpdateVehicleMeta = (vehicleId, patch) => {
    if (!vehicleId || !patch || typeof patch !== 'object') return;
    setVehicleMetaMap((prev) => {
      const existing = prev[vehicleId] || { odometerKm: null, odometerUpdatedAt: null, odometerHistory: [], notes: '', reminderTitle: '', reminderDueDate: '', reminderDueKm: null };
      return {
        ...prev,
        [vehicleId]: {
          ...existing,
          ...patch,
        },
      };
    });
  };

  const handleAddServiceRecord = (record) => {
    const targetVehicleId = record?.vehicleId !== undefined ? record.vehicleId : (selectedVehicle?.id || null);
    const targetVehicle = allVehicles.find((v) => v.id === targetVehicleId);
    const enriched = normaliseServiceRecord({
      ...record,
      id: record?.id ?? Date.now(),
      vehicleId: targetVehicleId,
      vehicleName: record?.vehicleName || targetVehicle?.name || selectedVehicle?.name || '',
    });
    if (!enriched) return false;
    const isDuplicate = Boolean(
      enriched.dedupeKey
      && serviceHistory.some(
        (item) => item.dedupeKey === enriched.dedupeKey
          && item.vehicleId === enriched.vehicleId
          && item.date === enriched.date,
      ),
    );
    if (isDuplicate) return false;
    setServiceHistory((prev) => [enriched, ...prev]);
    return true;
  };

  const handleUpdateServiceRecord = (updatedRecord) => {
    const clean = normaliseServiceRecord(updatedRecord);
    if (!clean) return;
    setServiceHistory((prev) => prev.map((item) => (item.id === clean.id ? clean : item)));
  };

  const handleDeleteServiceRecord = (recordId) => {
    setServiceHistory((prev) => prev.filter((item) => item.id !== recordId));
  };

  const handleAssignServiceRecord = (recordId, targetVehicle) => {
    if (!targetVehicle?.id) return;
    setServiceHistory((prev) => prev.map((item) => (
      item.id === recordId && !item.vehicleId
        ? { ...item, vehicleId: targetVehicle.id, vehicleName: targetVehicle.name || '' }
        : item
    )));
  };

  const handleAddMilestone = (milestone) => {
    const vehicleId = selectedVehicle?.id;
    if (!vehicleId || !milestone?.title?.trim() || !milestone?.desc?.trim()) return;
    const cleanMilestone = {
      id: milestone.id || `milestone-${Date.now()}`,
      title: milestone.title.trim(),
      desc: milestone.desc.trim(),
      date: milestone.date || new Date().toISOString().split('T')[0],
    };
    setCustomMilestones((prev) => {
      const existing = Array.isArray(prev[vehicleId]) ? prev[vehicleId] : [];
      const isDuplicate = existing.some((m) => (
        m.id === cleanMilestone.id
        || (
          m.title.trim().toLowerCase() === cleanMilestone.title.toLowerCase()
          && m.desc.trim().toLowerCase() === cleanMilestone.desc.toLowerCase()
          && m.date === cleanMilestone.date
        )
      ));
      if (isDuplicate) return prev;
      return {
        ...prev,
        [vehicleId]: [cleanMilestone, ...existing],
      };
    });
  };

  // Nav items for desktop website navbar - Landing + HUD Diagnostics
  const desktopNavItems = [
    { id: 'landing', label: 'Landing page', icon: Sparkles },
    { id: 'hud', label: 'Inspect vehicle', icon: Scan, isHero: true },
    { id: 'home', label: 'Overview', icon: Zap },
    { id: 'diagnose', label: 'Service guide', icon: Compass },
    { id: 'garage', label: 'Garage', icon: ShieldAlert },
    { id: 'learn', label: 'Learn', icon: BookOpen },
    { id: 'acoustic', label: 'Sound profile', icon: Activity },
    { id: 'profile', label: 'Settings', icon: User },
  ];

  const activeNavMeta = desktopNavItems.find((item) => item.id === activeTab)
    || (activeTab === 'scanner' ? desktopNavItems[1] : desktopNavItems[2]);

  // Close emergency modal on Escape
  useEffect(() => {
    if (!emergencyMode) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setEmergencyMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [emergencyMode]);

  // Render Inner Active Screen
  const renderActiveScreen = () => {
    if (showSplash) {
      return (
        <div className="flex-1 flex flex-col justify-center items-center text-center p-8 space-y-8 animate-fade-in relative z-25 min-h-[500px]">
          <div className="absolute top-1/3 w-48 h-48 border border-red-500/25 rounded-full flex items-center justify-center animate-pulse-slow">
            <div className="w-36 h-36 border border-red-500/35 rounded-full animate-ping"></div>
          </div>

          <div className="z-10 space-y-3 flex flex-col items-center">
            <EnginiumLogoMark size={56} className="app-brand-emblem mb-1" />
            <span className="text-[10px] text-[#ff1744] tracking-[0.25em] font-extrabold uppercase bg-red-500/15 px-3.5 py-1.5 rounded-full border border-red-500/35">
              DIGITAL MECHANIC PLATFORM
            </span>
            <h1 className="text-4xl md:text-5xl font-black tracking-tight mt-2 en-brand-text">
              ENGINIUM
            </h1>
            <p className="text-xs md:text-sm text-zinc-400 max-w-[320px] mx-auto mt-1 leading-relaxed">
              Interactive diagnostics, parts manual, sound frequency analysis, and legacy documentation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowSplash(false)}
            className="z-10 bg-[#12141d] hover:bg-[#ff1744] text-[#ff1744] hover:text-white border border-[#ff1744] shadow-lg shadow-red-500/25 rounded-2xl px-8 py-3.5 text-xs font-black tracking-widest uppercase transition-all duration-300 flex items-center gap-2 glow-red active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            GET STARTED
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'landing':
        return (
          <LandingView
            selectedVehicle={selectedVehicle}
            vehiclesList={allVehicles}
            onSelectVehicle={setSelectedVehicle}
            onNavigate={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        );
      case 'home':
        return (
          <HomeView
            selectedVehicle={selectedVehicle}
            setSelectedVehicle={setSelectedVehicle}
            vehiclesList={vehiclesData}
            setActiveTab={setActiveTab}
            setDiagnoseInput={setDiagnoseInput}
            setEmergencyMode={setEmergencyMode}
            showDropdown={showDropdown}
            setShowDropdown={setShowDropdown}
            serviceHistory={serviceHistory}
            units={preferences.units}
          />
        );
      case 'diagnose':
        return (
          <DiagnoseView
            selectedVehicle={selectedVehicle}
            diagnoseInput={diagnoseInput}
            setDiagnoseInput={setDiagnoseInput}
            onAddServiceRecord={handleAddServiceRecord}
            messages={messages}
            setMessages={setMessages}
            activeDiagnosis={activeDiagnosis}
            setActiveDiagnosis={setActiveDiagnosis}
            loading={loading}
            setLoading={setLoading}
            onInspectPart={handleInspectPart}
          />
        );
      case 'acoustic':
        return (
          <AcousticView
            selectedVehicle={selectedVehicle}
            setActiveTab={setActiveTab}
            setDiagnoseInput={setDiagnoseInput}
            onInspectPart={handleInspectPart}
          />
        );
      case 'hud':
      case 'scanner':
        return (
          <HudDiagnosticsView
            selectedVehicle={selectedVehicle}
            vehiclesList={allVehicles}
            onSelectVehicle={setSelectedVehicle}
            setActiveTab={setActiveTab}
            setDiagnoseInput={setDiagnoseInput}
            onInspectPart={handleInspectPart}
          />
        );
      case 'learn':
        return (
          <LearnView
            selectedVehicle={selectedVehicle}
            vehiclesList={allVehicles}
            onSelectVehicle={(vehicle) => setSelectedVehicle(vehicle)}
            activeSegment={activeSegment}
            setActiveSegment={setActiveSegment}
            selectedPart={selectedPart}
            setSelectedPart={setSelectedPart}
            selectedModule={selectedModule}
            setSelectedModule={setSelectedModule}
            showQuizResult={showQuizResult}
            setShowQuizResult={setShowQuizResult}
            quizIndex={quizIndex}
            setQuizIndex={setQuizIndex}
            quizScore={quizScore}
            setQuizScore={setQuizScore}
            selectedAnswer={selectedAnswer}
            setSelectedAnswer={setSelectedAnswer}
            inspectionRequest={inspectionRequest}
            onClearInspectionRequest={() => setInspectionRequest(null)}
            onAddServiceRecord={handleAddServiceRecord}
          />
        );
      case 'garage':
        return (
          <GarageView
            selectedVehicle={selectedVehicle}
            serviceHistory={serviceHistory}
            onAddServiceRecord={handleAddServiceRecord}
            onUpdateServiceRecord={handleUpdateServiceRecord}
            onDeleteServiceRecord={handleDeleteServiceRecord}
            onAssignServiceRecord={handleAssignServiceRecord}
            onAddMilestone={handleAddMilestone}
            showMilestoneForm={showMilestoneForm}
            setShowMilestoneForm={setShowMilestoneForm}
            vehiclesList={vehiclesData}
            customVehicles={customVehicles}
            onAddCustomVehicle={handleAddCustomVehicle}
            onUpdateCustomVehicle={handleUpdateCustomVehicle}
            onDeleteCustomVehicle={handleDeleteCustomVehicle}
            onSelectVehicle={setSelectedVehicle}
            vehicleMetaMap={vehicleMetaMap}
            onRecordOdometer={handleRecordOdometer}
            onUpdateVehicleMeta={handleUpdateVehicleMeta}
            units={preferences.units}
          />
        );
      case 'profile':
        return (
          <ProfileView
            preferences={preferences}
            onUpdatePreferences={(patch) => setPreferences((prev) => ({ ...prev, ...patch }))}
            onTriggerEmergency={() => setEmergencyMode(true)}
          />
        );
      default:
        return null;
    }
  };

  // Render Emergency SOS modal
  const renderEmergencyModal = () => (
    <div
      className="fixed inset-0 bg-black/95 z-[999] flex flex-col p-4 sm:p-6 text-white overflow-y-auto animate-fade-in font-sans backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setEmergencyMode(false);
      }}
    >
      <div className="max-w-2xl w-full mx-auto my-auto space-y-6">
        
        {/* Header */}
        <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse" aria-hidden="true"></span>
            <h2 id="sos-modal-title" className="text-base font-black text-red-500 tracking-widest uppercase">ROAD-ASSIST EMERGENCY SOS</h2>
          </div>
          <button
            type="button"
            autoFocus
            onClick={() => setEmergencyMode(false)}
            aria-label="Close emergency SOS modal"
            className="w-10 h-10 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center text-zinc-400 hover:text-white en-focus-ring"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Warning Alert & Honest Boundaries */}
        <div className="bg-red-500/10 border border-red-500/30 rounded-3xl p-5 text-center space-y-2 shadow-2xl">
          <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" aria-hidden="true" />
          <h3 className="font-black text-base text-white">Safety-First Roadside Checklists</h3>
          <p className="text-xs text-zinc-200 max-w-lg mx-auto leading-relaxed">
            1. Move away from live traffic to a safe, firm surface if possible. 2. Switch engine OFF immediately if overheating, leaking fuel, smoking, or braking fails. 3. Never touch hot exhausts, brake discs, or exposed wiring, and never repair inside active traffic lanes.
          </p>
          <p className="text-[11px] text-amber-300/90 max-w-lg mx-auto">
            Guidance &amp; phone dialer shortcuts only — not automatic crash detection, emergency dispatch, live GPS sharing, or roadside assistance.
          </p>
        </div>

        {/* Breakdown Checklists */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="bg-[#161822] border border-zinc-800 p-4 rounded-2xl space-y-2">
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true"></span>
              1. Engine Sudden Stall / No-Start
            </h4>
            <ul className="list-disc pl-5 text-[11px] text-zinc-400 space-y-1">
              <li>Coast to the shoulder safely; check kill switch &amp; side-stand cutoff once parked.</li>
              <li>Verify fuel tap (RESERVE if carburetted) and intact spark plug boot while engine stays cool.</li>
              <li>Do not repeatedly drain the battery if cranking weakens; arrange recovery.</li>
            </ul>
          </div>

          <div className="bg-[#161822] border border-zinc-800 p-4 rounded-2xl space-y-2">
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true"></span>
              2. Tyre Puncture / Blowout
            </h4>
            <ul className="list-disc pl-5 text-[11px] text-zinc-400 space-y-1">
              <li>Do NOT ride on a flat tyre; it can unseat the bead or cause loss of steering control.</li>
              <li>Park upright on solid ground clear of moving traffic before inspecting tread/valve stem.</li>
              <li>Call roadside/puncture recovery rather than dismounting wheels in fast traffic.</li>
            </ul>
          </div>

          <div className="bg-[#161822] border border-zinc-800 p-4 rounded-2xl space-y-2">
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" aria-hidden="true"></span>
              3. Engine Overheating / Thermal Warning
            </h4>
            <ul className="list-disc pl-5 text-[11px] text-zinc-400 space-y-1">
              <li>Pull off the roadway safely and shut the engine OFF immediately.</li>
              <li>Do NOT touch fins, crankcase, oil plugs, or coolant caps until dead-cold.</li>
              <li>Wait in shaded safety; seek mechanic check for oil/cooling circulation if repeated.</li>
            </ul>
          </div>

          <div className="bg-[#161822] border border-zinc-800 p-4 rounded-2xl space-y-2">
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true"></span>
              4. Smoke, Fuel Leak, or Electrical Burning Smell
            </h4>
            <ul className="list-disc pl-5 text-[11px] text-zinc-400 space-y-1">
              <li>Stop safely, switch ignition OFF, dismount, and keep bystanders/sparks away.</li>
              <li>Never restart the engine if petrol drips, wires melt, or smoke appears.</li>
              <li>Contact emergency services (112) immediately if fire or active hazard occurs.</li>
            </ul>
          </div>

          <div className="bg-[#161822] border border-zinc-800 p-4 rounded-2xl space-y-2 md:col-span-2">
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true"></span>
              5. Brake Malfunction / Loss of Braking Control
            </h4>
            <ul className="list-disc pl-5 text-[11px] text-zinc-400 space-y-1">
              <li>Use gentle engine braking and the working remaining brake smoothly to pull over and STOP riding.</li>
              <li>Never continue riding with spongy levers, snapped cables, or metal-on-metal grinding.</li>
              <li>Avoid touching hot discs/calipers; arrange flat-bed or workshop recovery.</li>
            </ul>
          </div>
        </div>

        {/* Emergency Hotline Buttons */}
        <div className="space-y-2 pt-2">
          <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Emergency Dialer Shortcuts (India · opens device phone app only)</h4>
          <p className="text-[11px] text-zinc-400">
            Clicking a hotline opens your phone dialer without placing an automated call or sending location telemetry.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a 
              href="tel:1033"
              className="bg-[#161822] border border-zinc-800 hover:border-red-500/50 p-4 rounded-2xl flex items-center justify-between text-xs transition-colors shadow-lg en-focus-ring"
            >
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-red-500" aria-hidden="true" />
                <div>
                  <span className="font-bold text-white block">National Highway Helpline</span>
                  <span className="text-[10px] text-zinc-400">Toll-Free Highway Assistance (India)</span>
                </div>
              </div>
              <span className="text-[#ff1744] font-mono font-bold">1033</span>
            </a>

            <a 
              href="tel:112"
              className="bg-[#161822] border border-zinc-800 hover:border-red-500/50 p-4 rounded-2xl flex items-center justify-between text-xs transition-colors shadow-lg en-focus-ring"
            >
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-red-500" aria-hidden="true" />
                <div>
                  <span className="font-bold text-white block">National Emergency Response</span>
                  <span className="text-[10px] text-zinc-400">Police, Ambulance, Fire (India)</span>
                </div>
              </div>
              <span className="text-[#ff1744] font-mono font-bold">112</span>
            </a>
          </div>
        </div>

      </div>
    </div>
  );

  // If user selected FIGMA FLOW BOARD MODE
  if (viewMode === 'flow') {
    return (
      <div className="h-screen flex flex-col bg-[#060608] relative isolate">
        <KineticBackground opacity={0.75} />
        {/* Floating Switcher Bar */}
        <div className="bg-[#121319] border-b border-[#2c2f3b] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs z-50">
          <div className="flex items-center gap-2.5">
            <EnginiumLogoMark size={22} className="app-brand-emblem" />
            <span className="font-black tracking-widest text-sm flex items-center gap-1.5 en-brand-text">
              ENGINIUM
            </span>
            <span className="text-[10px] text-[#d8b4ba] font-mono">/ Design flow canvas</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('website')}
              className="ui-btn !min-h-9 !border-[#383b48] !bg-[#181920] !text-[#e9f2ea] hover:!bg-[#22232c] en-focus-ring"
            >
              <Monitor className="w-4 h-4" aria-hidden="true" />
              Back to workspace
            </button>
          </div>
        </div>

        <Suspense fallback={<div className="p-8 text-center text-sm text-zinc-400">Loading design board...</div>}>
          <DesignBoardView
            selectedVehicle={selectedVehicle}
            setSelectedVehicle={setSelectedVehicle}
            vehiclesData={vehiclesData}
            onSelectScreen={(screenId) => {
              setActiveTab(screenId);
              setViewMode('website');
            }}
            onTriggerEmergency={() => setEmergencyMode(true)}
          />
        </Suspense>
      </div>
    );
  }

  // Standalone Full-Bleed Landing Page
  if (viewMode !== 'flow' && activeTab === 'landing') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#020204] text-slate-100 selection:bg-red-600 selection:text-white overflow-x-hidden w-full max-w-full">
          <LandingView
            selectedVehicle={selectedVehicle}
            onSelectVehicle={setSelectedVehicle}
            onNavigate={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          {emergencyMode && renderEmergencyModal()}
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="app-shell min-h-screen text-white flex font-sans overflow-x-clip selection:bg-red-500 selection:text-white relative isolate">
      <KineticBackground opacity={0.22} />
      <aside className={`app-sidebar sticky top-0 h-screen self-start flex-shrink-0 z-40 hidden lg:flex ${sidebarOpen ? 'is-expanded' : 'is-collapsed'}`}>
        {/* Sidebar Header: Brand + Collapse/Expand Action */}
        <div className="app-sidebar-header">
          {!sidebarOpen ? (
            <button 
              className="app-rail-brand" 
              type="button" 
              onClick={() => setSidebarOpen(true)}
              title="Open full menu"
              aria-label="Expand sidebar menu"
            >
              <EnginiumLogoMark size={26} className="app-brand-emblem" />
              <span className="app-rail-tooltip">Expand Menu</span>
            </button>
          ) : (
            <div className="app-expanded-brand-row">
              <button 
                className="app-expanded-brand" 
                type="button" 
                onClick={() => { setShowSplash(false); setActiveTab('landing'); }}
                title="Enginium Digital Twin"
              >
                <EnginiumLogoMark size={28} className="app-brand-emblem" />
                <div className="app-expanded-brand-copy">
                  <strong className="app-expanded-brand-title">ENGINIUM</strong>
                  <span className="app-expanded-brand-tag">Precision Digital Twin</span>
                </div>
              </button>
              <button 
                className="app-sidebar-collapse-btn" 
                type="button" 
                onClick={() => setSidebarOpen(false)}
                title="Collapse to icons"
                aria-label="Collapse sidebar to icons"
              >
                <PanelLeftClose size={17} />
              </button>
            </div>
          )}
        </div>

        <div className="app-rail-divider" />

        {/* Section title when expanded */}
        {sidebarOpen && <div className="app-expanded-section-label">Workspace</div>}

        {/* Navigation list */}
        <nav className="app-rail-nav" aria-label="Main navigation">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return !sidebarOpen ? (
              // Collapsed mode: Icon-only with smooth active pill and pip gliding
              <motion.button
                type="button"
                key={item.id}
                ref={(el) => { navItemRefs.current[item.id] = el; }}
                className={`app-rail-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => { setShowSplash(false); setActiveTab(item.id); }}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.14 }}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
              >
                {isActive && (
                  <motion.div
                    layoutId="app-rail-active-pill"
                    className="app-rail-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="app-rail-icon-box">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="app-rail-tooltip">{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="app-rail-active-pip"
                    className="app-rail-active-pip"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </motion.button>
            ) : (
              // Expanded mode: Full row with icon, label, gliding active pill & glowing dot
              <motion.button
                type="button"
                key={item.id}
                ref={(el) => { navItemRefs.current[item.id] = el; }}
                className={`app-expanded-nav-item ${isActive ? 'is-active' : ''}`}
                onClick={() => { setShowSplash(false); setActiveTab(item.id); }}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.14 }}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.div
                    layoutId="app-expanded-active-pill"
                    className="app-expanded-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="app-expanded-nav-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="app-expanded-nav-label">{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="app-expanded-active-dot"
                    className="app-expanded-nav-dot"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </motion.button>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="app-rail-bottom">
          {!sidebarOpen ? (
            // Collapsed bottom buttons
            <>
              <button
                type="button"
                className="app-rail-btn"
                onClick={() => setViewMode('flow')}
                aria-label="Design flow board"
              >
                <span className="app-rail-icon-box">
                  <LayoutGrid size={17} aria-hidden="true" />
                </span>
                <span className="app-rail-tooltip">Design Flow Board</span>
              </button>
              
              <button 
                type="button" 
                className="app-rail-btn app-rail-sos" 
                onClick={() => setEmergencyMode(true)}
                aria-label="Roadside emergency SOS"
              >
                <span className="app-rail-icon-box">
                  <ShieldAlert size={17} />
                </span>
                <span className="app-rail-tooltip">Roadside Emergency SOS</span>
              </button>

              <button
                type="button"
                className="app-rail-btn app-rail-expand-trigger"
                onClick={() => setSidebarOpen(true)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <span className="app-rail-icon-box">
                  <PanelLeftOpen size={16} />
                </span>
                <span className="app-rail-tooltip">Expand Menus</span>
              </button>
            </>
          ) : (
            // Expanded bottom buttons
            <>
              <button
                type="button"
                className="app-expanded-nav-item !min-h-9 text-xs text-[#94a3b8] hover:text-white"
                onClick={() => setViewMode('flow')}
              >
                <LayoutGrid size={16} aria-hidden="true" />
                <span>Design flow board</span>
              </button>
              
              <button 
                type="button" 
                className="app-expanded-sos" 
                onClick={() => setEmergencyMode(true)}
              >
                <ShieldAlert size={16} />
                <span>Roadside help</span>
                <small>SOS</small>
              </button>
              
              <span className="app-expanded-version">ENGINIUM v1.0</span>
            </>
          )}
        </div>
      </aside>

      <div className="app-main flex-1 flex flex-col min-w-0">
        <header className="app-topbar">
          <div className="app-mobile-brand">
            <EnginiumLogoMark size={26} className="app-brand-emblem" />
            <strong className="app-brand-title">ENGINIUM</strong>
          </div>
          <div className="app-topbar-breadcrumb hidden lg:flex">
            <span className="app-topbar-kicker">WORKSPACE</span>
            <span className="app-topbar-sep">/</span>
            <span className="app-topbar-current">{activeNavMeta?.label || 'Overview'}</span>
          </div>
          <div className="app-topbar-context">
            <span className="app-topbar-label hidden sm:inline">Active profile</span>
            <div className="relative" ref={vehicleMenuRef}>
              <button
                type="button"
                className="app-vehicle-picker"
                onClick={() => setShowDropdown(!showDropdown)}
                aria-expanded={showDropdown}
                aria-haspopup="listbox"
                aria-label={`Switch active vehicle profile: ${selectedVehicle.name}`}
              >
                <span className="app-live-dot" aria-hidden="true" />
                <span>{selectedVehicle.name}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {showDropdown && (
                <div className="app-vehicle-menu" role="listbox" aria-label="Vehicle profiles">
                  <div className="app-vehicle-menu-heading">Switch vehicle profile</div>
                  {allVehicles.map((vehicle) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedVehicle.id === vehicle.id}
                      key={vehicle.id}
                      className={selectedVehicle.id === vehicle.id ? 'is-selected' : ''}
                      onClick={() => { setSelectedVehicle(vehicle); setShowDropdown(false); }}
                    >
                      <span>
                        <strong>{vehicle.name}</strong>
                        <small>{vehicle.make} · {vehicle.type}</small>
                      </span>
                      <span>{vehicle.engine?.split(',')[0]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="app-topbar-actions">
            <button
              type="button"
              className="app-topbar-help"
              aria-label="Roadside help"
              onClick={() => setEmergencyMode(true)}
            >
              <ShieldAlert size={17} aria-hidden="true" />
              <span className="hidden sm:inline">Need help?</span>
            </button>
          </div>
        </header>

        <main className="app-content flex-1 pb-20 lg:pb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={showSplash ? 'splash' : activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="min-h-full"
            >
              <Suspense fallback={<div className="p-8 text-center text-sm text-zinc-400">Loading module...</div>}>
                {renderActiveScreen()}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        {!showSplash && <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />}
      </div>

      {/* ========================================================================= */}
      {/* ROAD-ASSIST SOS EMERGENCY MODAL OVERLAY */}
      {/* ========================================================================= */}
      {emergencyMode && renderEmergencyModal()}

    </div>
    </MotionConfig>
  );
}
