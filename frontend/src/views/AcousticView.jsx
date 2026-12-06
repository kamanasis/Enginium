import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Crosshair,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import {
  ACOUSTIC_CONTEXT_FACTORS,
  getAcousticPatternsForVehicle,
  resolveSubsystemCatalogueData,
  summarizeLiveFftSpectrum,
} from '../utils/inspectionData';
import './ToolViews.css';

const DEFAULT_BAR_HEIGHTS = [
  24, 34, 42, 54, 46, 32, 62, 48, 56, 72, 52, 36, 58, 76, 54, 40,
  64, 48, 32, 58, 70, 46, 54, 38, 62, 46, 32, 52, 66, 42, 28, 36,
];

function classifyMicError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'unavailable';
  }
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') {
    return 'unavailable';
  }
  return 'error';
}

export default function AcousticView({
  selectedVehicle,
  setActiveTab,
  setDiagnoseInput,
  onInspectPart,
}) {
  const [inputMode, setInputMode] = useState('synth'); // 'mic' | 'synth'
  const [selectedPatternKey, setSelectedPatternKey] = useState('tappet');
  const [isRecording, setIsRecording] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [analyzedResult, setAnalyzedResult] = useState(null);
  const [micStatus, setMicStatus] = useState('standby'); // 'standby' | 'requesting' | 'listening' | 'denied' | 'unavailable' | 'disconnected' | 'unsupported' | 'error'
  const [liveMetrics, setLiveMetrics] = useState({ peakHz: 0, dbLevel: 0 });
  const [barHeights, setBarHeights] = useState(DEFAULT_BAR_HEIGHTS);

  // Audio Context, Stream & Timer Refs
  const audioContextRef = useRef(null);
  const mediaSourceRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const trackEndedCleanupRef = useRef([]);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const synthTimerRef = useRef(null);
  const isRecordingRef = useRef(false);
  const recordedPeaksRef = useRef([]);
  const bandTotalsRef = useRef({ low: 0, mid: 0, high: 0 });
  const startTimeRef = useRef(0);
  const lastUiPaintRef = useRef(0);

  const vehicleName = selectedVehicle?.name || 'Selected vehicle';
  const vehicleId = selectedVehicle?.id ?? null;
  const vehicleParts = useMemo(
    () => (Array.isArray(selectedVehicle?.parts) ? selectedVehicle.parts : []),
    [selectedVehicle],
  );
  const patterns = useMemo(
    () => getAcousticPatternsForVehicle(selectedVehicle),
    [selectedVehicle],
  );
  const patternList = useMemo(() => Object.values(patterns), [patterns]);

  const stopSynthTimer = useCallback(() => {
    if (synthTimerRef.current !== null) {
      window.clearTimeout(synthTimerRef.current);
      synthTimerRef.current = null;
    }
  }, []);

  const stopMicStream = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (trackEndedCleanupRef.current.length > 0) {
      trackEndedCleanupRef.current.forEach((cleanup) => cleanup());
      trackEndedCleanupRef.current = [];
    }
    if (mediaSourceRef.current) {
      try {
        mediaSourceRef.current.disconnect();
      } catch {
        // safe ignore
      }
      mediaSourceRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // safe ignore
      }
      analyserRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  // Stop active audio capture and timers on unmount or vehicle switch
  useEffect(() => () => {
    isRecordingRef.current = false;
    stopSynthTimer();
    stopMicStream();
  }, [stopSynthTimer, stopMicStream]);

  useEffect(() => {
    isRecordingRef.current = false;
    stopSynthTimer();
    stopMicStream();
  }, [vehicleId, stopSynthTimer, stopMicStream]);

  const buildSynthResult = useCallback((patternKey) => {
    const pattern = patterns[patternKey] || patterns.tappet;
    return {
      mode: 'synth',
      patternId: pattern.id,
      title: pattern.label,
      eyebrow: 'Timer-driven visual pattern demo · Simulated',
      frequencyBadge: pattern.bandLabel,
      amplitudeBadge: 'Simulated visual demo (no audio playback or sensor reading)',
      possibleArea: pattern.possibleArea,
      severity: pattern.severity,
      severityClass: pattern.severityClass,
      description: pattern.description,
      checks: pattern.checks,
      diagnosePrompt: pattern.diagnosePrompt,
      partIds: pattern.partIds,
    };
  }, [patterns]);

  const finishLiveMicRecording = useCallback((reason = 'complete') => {
    if (!isRecordingRef.current && reason === 'complete') return;
    isRecordingRef.current = false;
    stopMicStream();
    setIsRecording(false);
    setScanProgress(100);
    if (reason !== 'disconnected') {
      setMicStatus('standby');
    }

    const summary = summarizeLiveFftSpectrum(recordedPeaksRef.current, bandTotalsRef.current);
    const matchedPattern = patterns[summary.dominantBand] || patterns.idle;

    if (!summary.hasSignal) {
      setAnalyzedResult({
        mode: 'mic',
        patternId: matchedPattern.id,
        title: 'Low / unclear microphone signal captured',
        eyebrow: 'Live Web Audio FFT · Uncalibrated sensor',
        frequencyBadge: summary.bandLabel,
        amplitudeBadge: 'No consistent peak detected during capture window',
        possibleArea: 'Verify mic proximity, quiet background noise, or try visual pattern exploration below',
        severity: 'Re-capture suggested',
        severityClass: 'ui-tag-warning',
        description:
          'Too little acoustic energy reached the browser microphone to summarize a clear dominant frequency band. Browser FFT cannot isolate vehicle components without clean engine audio.',
        checks: [
          'Hold the device at a safe distance near the side of the stationary, safely supported vehicle.',
          'Minimize wind and background conversation, then capture again for 6 seconds.',
        ],
        diagnosePrompt: `I ran a sound check on my ${vehicleName} and want general inspection guidance by symptom.`,
        partIds: matchedPattern.partIds,
      });
      return;
    }

    setAnalyzedResult({
      mode: 'mic',
      patternId: matchedPattern.id,
      title: `Dominant FFT region aligns with ${matchedPattern.label.toLowerCase()} band`,
      eyebrow: 'Live Web Audio FFT · Uncalibrated mic (not a fault diagnosis)',
      frequencyBadge: `Mean peak ~${summary.avgHz.toLocaleString()} Hz · ${summary.bandLabel}`,
      amplitudeBadge: `Relative ~${summary.avgDb} dB (uncalibrated device mic)`,
      possibleArea: `${matchedPattern.possibleArea} (one possibility among RPM, exhaust, and ambient sound)`,
      severity: 'Possibility to explore',
      severityClass: matchedPattern.severityClass,
      description: `Measured dominant browser FFT energy around ${summary.avgHz.toLocaleString()} Hz falls inside the broad frequency region often explored alongside ${matchedPattern.label.toLowerCase()}. Frequency alone does not confirm a faulty part.`,
      checks: matchedPattern.checks,
      diagnosePrompt: matchedPattern.diagnosePrompt,
      partIds: matchedPattern.partIds,
    });
  }, [patterns, stopMicStream, vehicleName]);

  // Synthetic demonstration timer (timer-driven bars only, explicitly labeled simulated)
  useEffect(() => {
    if (!isRecording || inputMode !== 'synth') return undefined;
    const activePattern = patterns[selectedPatternKey] || patterns.tappet;

    synthTimerRef.current = window.setTimeout(() => {
      if (scanProgress >= 96) {
        isRecordingRef.current = false;
        setScanProgress(100);
        setIsRecording(false);
        setBarHeights(activePattern.demoBars);
        setAnalyzedResult(buildSynthResult(selectedPatternKey));
      } else {
        const nextProgress = Math.min(100, scanProgress + 5);
        setScanProgress(nextProgress);
        const phase = nextProgress / 100;
        setBarHeights(
          activePattern.demoBars.map((val, idx) =>
            Math.max(12, Math.min(98, Math.round(val * (0.85 + 0.15 * Math.sin(phase * Math.PI * 2 + idx * 0.4))))),
          ),
        );
      }
    }, 240);

    return () => stopSynthTimer();
  }, [isRecording, inputMode, scanProgress, selectedPatternKey, patterns, buildSynthResult, stopSynthTimer]);

  // Real Web Audio API recording & FFT analysis (requested strictly on user Start)
  const startLiveMicRecording = async () => {
    if (isRecordingRef.current) return;
    stopSynthTimer();
    stopMicStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) {
      setMicStatus('unsupported');
      return;
    }

    setMicStatus('requesting');
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      stopMicStream();
      setMicStatus(classifyMicError(err));
      return;
    }

    let audioCtx = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      mediaStreamRef.current = stream;
      audioContextRef.current = audioCtx;
      mediaSourceRef.current = source;
      analyserRef.current = analyser;

      // Monitor unexpected hardware disconnect
      trackEndedCleanupRef.current = stream.getAudioTracks().map((track) => {
        const onEnded = () => {
          if (!isRecordingRef.current) return;
          setMicStatus('disconnected');
          finishLiveMicRecording('disconnected');
        };
        track.addEventListener('ended', onEnded);
        return () => track.removeEventListener('ended', onEnded);
      });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      stopMicStream();
      setMicStatus('error');
      return;
    }

    isRecordingRef.current = true;
    startTimeRef.current = performance.now();
    lastUiPaintRef.current = 0;
    recordedPeaksRef.current = [];
    bandTotalsRef.current = { low: 0, mid: 0, high: 0 };

    setMicStatus('listening');
    setIsRecording(true);
    setScanProgress(0);
    setAnalyzedResult(null);

    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const maxDuration = 6000;

    const updateAudioVisuals = () => {
      if (!analyserRef.current || !audioContextRef.current || !isRecordingRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);

      const step = Math.floor(bufferLength / 32) || 1;
      const newBars = [];
      let maxVal = 0;
      let maxIndex = 0;
      let sumSquares = 0;
      const nyquist = audioContextRef.current.sampleRate / 2;

      for (let i = 0; i < 32; i += 1) {
        const idx = i * step;
        const binVal = dataArray[idx] || 0;
        newBars.push(Math.max(12, Math.min(100, Math.round((binVal / 255) * 100))));
        if (binVal > maxVal) {
          maxVal = binVal;
          maxIndex = idx;
        }
        sumSquares += binVal * binVal;
        const binHz = (idx / bufferLength) * nyquist;
        if (binHz < 650) bandTotalsRef.current.low += binVal;
        else if (binHz < 1800) bandTotalsRef.current.mid += binVal;
        else bandTotalsRef.current.high += binVal;
      }

      const peakHz = maxVal > 16 ? Math.round((maxIndex / bufferLength) * nyquist) : 0;
      const rms = Math.sqrt(sumSquares / bufferLength);
      const approxDb = Math.min(105, Math.max(38, Math.round(rms > 0 ? 20 * Math.log10(rms) + 45 : 38)));

      if (peakHz > 100) {
        recordedPeaksRef.current.push({ hz: peakHz, db: approxDb });
      }

      const now = performance.now();
      const elapsed = now - startTimeRef.current;
      const progress = Math.min(100, Math.round((elapsed / maxDuration) * 100));

      // Throttle React state updates (~20 Hz) to avoid mobile render saturation
      if (now - lastUiPaintRef.current >= 45 || progress >= 100) {
        lastUiPaintRef.current = now;
        setBarHeights(newBars);
        setLiveMetrics({ peakHz, dbLevel: approxDb });
        setScanProgress(progress);
      }

      if (progress >= 100) {
        finishLiveMicRecording('complete');
      } else {
        animationFrameRef.current = requestAnimationFrame(updateAudioVisuals);
      }
    };

    animationFrameRef.current = requestAnimationFrame(updateAudioVisuals);
  };

  const startSyntheticRecording = () => {
    stopMicStream();
    stopSynthTimer();
    const pattern = patterns[selectedPatternKey] || patterns.tappet;
    isRecordingRef.current = true;
    setIsRecording(true);
    setScanProgress(0);
    setBarHeights(pattern.demoBars);
    setAnalyzedResult(null);
  };

  const startRecording = () => {
    if (inputMode === 'mic') {
      startLiveMicRecording();
    } else {
      startSyntheticRecording();
    }
  };

  const stopRecording = () => {
    if (inputMode === 'mic') {
      finishLiveMicRecording('stopped');
    } else {
      isRecordingRef.current = false;
      stopSynthTimer();
      setIsRecording(false);
      setScanProgress(100);
      setAnalyzedResult(buildSynthResult(selectedPatternKey));
    }
  };

  const handleSelectPattern = (patternKey) => {
    stopSynthTimer();
    isRecordingRef.current = false;
    setIsRecording(false);
    setSelectedPatternKey(patternKey);
    const chosen = patterns[patternKey] || patterns.tappet;
    setBarHeights(chosen.demoBars);
    setScanProgress(100);
    setAnalyzedResult(buildSynthResult(patternKey));
  };

  const activePattern = patterns[analyzedResult?.patternId || selectedPatternKey] || patterns.tappet;
  const resolvedInspection = useMemo(
    () => resolveSubsystemCatalogueData(analyzedResult?.partIds || activePattern.partIds, vehicleParts),
    [analyzedResult?.partIds, activePattern.partIds, vehicleParts],
  );

  const inspectPatternPart = (part) => {
    if (!part) return;
    if (onInspectPart) {
      onInspectPart({
        vehicleId: selectedVehicle?.id,
        targetPartId: part.id,
        inspectionLevel: 'subsystem',
        reason: `Explored from sound pattern "${analyzedResult?.title || activePattern.label}" — possible area to inspect physically.`,
        relatedPartIds: resolvedInspection.components.filter((p) => p.id !== part.id).map((p) => p.id),
      });
    } else {
      setActiveTab?.('learn');
    }
  };

  const askMechanic = () => {
    const prompt = analyzedResult?.diagnosePrompt || activePattern.diagnosePrompt;
    setDiagnoseInput?.(prompt);
    setActiveTab?.('diagnose');
  };

  const recordingSeconds = Math.min(6, Math.round((scanProgress / 100) * 6));

  const switchMode = (nextMode) => {
    isRecordingRef.current = false;
    stopSynthTimer();
    stopMicStream();
    setIsRecording(false);
    setScanProgress(0);
    setLiveMetrics({ peakHz: 0, dbLevel: 0 });
    setInputMode(nextMode);
    if (nextMode === 'synth') {
      const p = patterns[selectedPatternKey] || patterns.tappet;
      setBarHeights(p.demoBars);
    } else {
      setBarHeights(DEFAULT_BAR_HEIGHTS);
    }
  };

  return (
    <main className="tool-view">
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <span className="ui-eyebrow">Acoustic Explorer · Web Audio API &amp; Pattern Reference</span>
            <h1 className="ui-title">Engine sound frequency explorer</h1>
            <p className="ui-muted">
              Plot live browser microphone FFT bands or inspect timer-driven reference patterns for <strong>{vehicleName}</strong>.
            </p>
          </div>
          <div className="tool-inline" role="group" aria-label="Audio input mode">
            <button
              type="button"
              className={`ui-btn ${inputMode === 'mic' ? 'ui-btn-primary' : ''}`}
              aria-pressed={inputMode === 'mic'}
              onClick={() => switchMode('mic')}
            >
              <Mic size={15} aria-hidden="true" />
              Live Microphone (FFT)
            </button>
            <button
              type="button"
              className={`ui-btn ${inputMode === 'synth' ? 'ui-btn-primary' : ''}`}
              aria-pressed={inputMode === 'synth'}
              onClick={() => switchMode('synth')}
            >
              <Volume2 size={15} aria-hidden="true" />
              Visual Pattern Demo
            </button>
          </div>
        </header>

        {micStatus === 'denied' && (
          <div className="tool-notice" role="alert">
            <MicOff size={19} aria-hidden="true" />
            <div className="flex-1">
              <strong>Microphone permission denied</strong>
              <span> Browser access was declined. Enable microphone permission in your browser site settings to capture live audio, or switch to the visual pattern demo.</span>
            </div>
            <button type="button" className="ui-btn ui-btn-quiet" onClick={() => switchMode('synth')}>
              Use Demo
            </button>
          </div>
        )}

        {(micStatus === 'unavailable' || micStatus === 'disconnected') && (
          <div className="tool-notice" role="alert">
            <MicOff size={19} aria-hidden="true" />
            <div className="flex-1">
              <strong>{micStatus === 'disconnected' ? 'Microphone disconnected' : 'No usable microphone detected'}</strong>
              <span>
                {micStatus === 'disconnected'
                  ? ' The audio input track ended during capture and resources were released.'
                  : ' No active microphone hardware could be accessed or another app holds it exclusively.'}
              </span>
            </div>
            <button type="button" className="ui-btn ui-btn-quiet" onClick={() => switchMode('synth')}>
              Use Demo
            </button>
          </div>
        )}

        {micStatus === 'unsupported' && (
          <div className="tool-notice" role="note">
            <MicOff size={19} aria-hidden="true" />
            <div className="flex-1">
              <strong>Web Audio / Microphone API unavailable</strong>
              <span> This browser or insecure context does not support <code>getUserMedia</code> and Web Audio API. Explore the visual pattern demo instead.</span>
            </div>
            <button type="button" className="ui-btn ui-btn-quiet" onClick={() => switchMode('synth')}>
              Use Demo
            </button>
          </div>
        )}

        {micStatus === 'error' && (
          <div className="tool-notice" role="alert">
            <ShieldAlert size={19} aria-hidden="true" />
            <div className="flex-1">
              <strong>Audio initialization error</strong>
              <span> Could not initialize the browser AudioContext analyser cleanly. Please retry or use the simulated pattern demo.</span>
            </div>
            <button type="button" className="ui-btn ui-btn-quiet" onClick={() => switchMode('synth')}>
              Use Demo
            </button>
          </div>
        )}

        <div className="acoustic-grid">
          <section className="ui-card">
            <div className="tool-meta tool-meta-split">
              <div>
                <span className="ui-label">Input Source</span>
                <strong>
                  {inputMode === 'mic'
                    ? 'Browser Microphone (Web Audio FFT · fftSize 256 · 32 bands)'
                    : 'Timer-Driven Visual Pattern Demo (Simulated · No Audio Output)'}
                </strong>
              </div>
              {isRecording && inputMode === 'mic' && (
                <div className="tool-inline text-xs font-mono text-[#ff1744]">
                  <span>{liveMetrics.peakHz > 0 ? `${liveMetrics.peakHz} Hz` : 'Listening…'}</span>
                  <span>·</span>
                  <span>~{liveMetrics.dbLevel} dB (rel.)</span>
                </div>
              )}
            </div>

            {inputMode === 'mic' && !isRecording && (
              <p className="ui-muted acoustic-privacy-note">
                Microphone permission is requested only when you click <strong>Start listening</strong>. Audio stays locally in browser memory to compute live FFT frequency bands and is never uploaded or stored.
              </p>
            )}

            <div
              className="acoustic-wave"
              role="img"
              aria-label={isRecording ? (inputMode === 'mic' ? 'Live 32-band frequency analyzer' : 'Simulated frequency pattern animation') : '32-band frequency spectrum preview'}
            >
              {barHeights.map((height, index) => (
                <span
                  key={`bar-${index}`}
                  className={`acoustic-bar ${isRecording ? 'is-active' : ''}`}
                  style={{
                    '--bar-height': `${height}%`,
                    '--bar-delay': inputMode === 'mic' ? '0ms' : `${index * 24}ms`,
                  }}
                />
              ))}
            </div>

            {(isRecording || scanProgress > 0) && (
              <div className="acoustic-scan-progress">
                <div className="tool-meta tool-meta-split acoustic-progress-label">
                  <span className="ui-label">
                    {inputMode === 'mic' ? 'Live microphone FFT capture' : 'Simulated visual scan progress'}
                  </span>
                  <span className="ui-muted">{recordingSeconds}/6 sec ({scanProgress}%)</span>
                </div>
                <div className="acoustic-progress" aria-label={`Capture ${scanProgress}% complete`}>
                  <span style={{ width: `${scanProgress}%` }} />
                </div>
              </div>
            )}

            <div className="acoustic-record">
              <div className="acoustic-record-copy">
                <strong>
                  {isRecording
                    ? (inputMode === 'mic' ? 'Sampling live audio via microphone…' : 'Running timer-driven visual pattern demo…')
                    : (inputMode === 'mic' ? 'Capture 6 seconds of engine audio' : 'Explore or step through a 6-second visual demo')}
                </strong>
                <span className="ui-muted">
                  {inputMode === 'mic'
                    ? 'Hold device safely near the stationary, supported motorcycle away from moving parts.'
                    : 'Animates a timer-driven spectrum shape for educational comparison only; does not play audio or read vehicle sensors.'}
                </span>
              </div>
              <button
                type="button"
                className={`ui-btn ${isRecording ? 'ui-btn-danger' : 'ui-btn-primary'}`}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={micStatus === 'requesting'}
              >
                {isRecording ? (
                  <><Square size={15} aria-hidden="true" /> {inputMode === 'mic' ? 'Stop listening' : 'Stop demo'}</>
                ) : (
                  <>
                    {inputMode === 'mic' ? <Mic size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                    {micStatus === 'requesting'
                      ? 'Requesting access…'
                      : inputMode === 'mic'
                        ? 'Start listening'
                        : 'Start visual demo'}
                  </>
                )}
              </button>
            </div>

            <div className="acoustic-samples">
              <div className="tool-meta tool-meta-split acoustic-samples-heading">
                <strong>Sound pattern guide ({patternList.length} categories)</strong>
                <span className="ui-muted">Click any pattern to inspect possible areas</span>
              </div>
              <div className="acoustic-profile-grid">
                {patternList.map((profile) => {
                  const isActive = (analyzedResult?.patternId || selectedPatternKey) === profile.id;
                  return (
                    <button
                      type="button"
                      key={profile.id}
                      className={`acoustic-profile ${isActive ? 'is-selected' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => handleSelectPattern(profile.id)}
                    >
                      <strong>{profile.label}</strong>
                      <span>{profile.note}</span>
                      <span className="acoustic-profile-area">{profile.possibleArea}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="ui-card acoustic-result" aria-live="polite">
            {analyzedResult ? (
              <>
                <div className="acoustic-result-header">
                  <div>
                    <span className="ui-eyebrow">{analyzedResult.eyebrow}</span>
                    <h2>{analyzedResult.title}</h2>
                  </div>
                  <span className={`ui-tag ${analyzedResult.severityClass}`}>{analyzedResult.severity}</span>
                </div>

                <div className="ui-grid-two acoustic-metrics">
                  <div className="diagnose-stat">
                    <span className="ui-label">Frequency band</span>
                    <strong>{analyzedResult.frequencyBadge}</strong>
                  </div>
                  <div className="diagnose-stat">
                    <span className="ui-label">Possible area to inspect (not a diagnosis)</span>
                    <strong>{analyzedResult.possibleArea}</strong>
                  </div>
                </div>

                <div>
                  <span className="ui-label">Acoustic observation</span>
                  <p className="ui-muted">{analyzedResult.description}</p>
                </div>

                <div>
                  <span className="ui-label">Safe physical checks to consider</span>
                  <ul className="acoustic-check-list">
                    {analyzedResult.checks.map((check) => (
                      <li key={check}>{check}</li>
                    ))}
                  </ul>
                </div>

                {resolvedInspection.components.length > 0 && (
                  <div>
                    <span className="ui-label">Inspect related components in {vehicleName}</span>
                    <div className="acoustic-part-chips">
                      {resolvedInspection.components.map((part) => (
                        <button
                          type="button"
                          key={part.id}
                          className="acoustic-part-chip"
                          onClick={() => inspectPatternPart(part)}
                          title={`Inspect ${part.name} in Parts Explorer & 3D CAD`}
                        >
                          <Crosshair size={13} aria-hidden="true" />
                          {part.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="acoustic-factors-box">
                  <span className="ui-label">Why FFT frequency alone is not definitive</span>
                  <div className="acoustic-factor-pills">
                    {ACOUSTIC_CONTEXT_FACTORS.map((factor) => (
                      <span key={factor} className="acoustic-factor-pill">{factor}</span>
                    ))}
                  </div>
                </div>

                <p className="ui-muted acoustic-sample-level">{analyzedResult.amplitudeBadge}</p>

                <div className="tool-inline">
                  <button type="button" className="ui-btn ui-btn-primary" onClick={askMechanic}>
                    Open diagnostic questions <ArrowRight size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="ui-btn ui-btn-quiet" onClick={startRecording}>
                    <RotateCcw size={15} aria-hidden="true" /> Re-run {inputMode === 'mic' ? 'capture' : 'demo'}
                  </button>
                </div>
              </>
            ) : (
              <div className="acoustic-result-empty">
                <div>
                  <Activity size={30} aria-hidden="true" />
                  <p>
                    <strong>
                      {inputMode === 'mic'
                        ? 'Start live listening or choose a sound pattern'
                        : 'Select any sound pattern or run the visual demo'}
                    </strong>
                  </p>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
