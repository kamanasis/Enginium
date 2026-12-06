import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, Crosshair, RotateCcw, Send, ShieldAlert, Sparkles, Wrench } from 'lucide-react';
import { UNKNOWN_SYMPTOM_HELP, buildDiagnosis, buildStopResult, classifySymptom } from '../data/diagnosis';
import { queryAiMechanicAgent } from '../utils/aiAgentClient';
import './ToolViews.css';

const QUICK_SYMPTOMS = [
  'Slow to start',
  'Poor pickup',
  'Metallic rattle',
  'Clutch or gears',
  'Brake concern',
  'Dim lights',
];

const DEFAULT_STEPS = [
  'Let the engine cool before inspecting the affected part.',
  'Check the visible connector, fastener, or adjustment named in the result.',
  'Stop if the symptom worsens or the part is damaged, then use a qualified technician.',
];

const DEFAULT_TOOLS = ['Torch', 'Basic hand tools', 'Vehicle manual'];

export default function DiagnoseView({
  selectedVehicle,
  diagnoseInput,
  setDiagnoseInput,
  onAddServiceRecord,
  messages,
  setMessages,
  activeDiagnosis,
  setActiveDiagnosis,
  loading,
  setLoading,
  onInspectPart,
}) {
  const [inputValue, setInputValue] = useState('');
  const [diagnosticQuestions, setDiagnosticQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answersLog, setAnswersLog] = useState({});
  const [reportedSymptomText, setReportedSymptomText] = useState('');
  const [savedKey, setSavedKey] = useState('');
  const [prevVehicleId, setPrevVehicleId] = useState(selectedVehicle?.id);
  const messagesEndRef = useRef(null);
  const timersRef = useRef([]);
  const handleSendRef = useRef(null);

  if (selectedVehicle?.id !== prevVehicleId) {
    setPrevVehicleId(selectedVehicle?.id);
    setDiagnosticQuestions([]);
    setCurrentQuestionIndex(0);
    setAnswersLog({});
    setReportedSymptomText('');
  }

  const queueTimer = (callback, delay) => {
    const timer = window.setTimeout(callback, delay);
    timersRef.current.push(timer);
    return timer;
  };

  useEffect(() => () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    setLoading(false);
  }, [setLoading]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!diagnoseInput?.trim()) return;
    const incomingText = diagnoseInput;
    const timer = window.setTimeout(() => {
      setInputValue(incomingText);
      setDiagnoseInput('');
      handleSendRef.current?.(incomingText);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [diagnoseInput, setDiagnoseInput]);

  const addMessage = (message) => {
    setMessages((previous) => [...previous, { id: `${Date.now()}-${previous.length}`, ...message }]);
  };

  const familyRef = useRef(null);

  const startQuestionFlow = (family, symptomText) => {
    familyRef.current = family;
    setReportedSymptomText(symptomText);
    setDiagnosticQuestions(family.questions);
    setCurrentQuestionIndex(0);
    setAnswersLog({});
    addMessage({
      sender: 'ai',
      text: `This sounds like ${family.label.toLowerCase()} on your ${selectedVehicle.name}. Several causes are possible, so a few quick questions will help rank what to check first. Answer "Not sure" if you do not know — you can also go back to adjust earlier answers.`,
    });
  };

  const completeQuestionFlow = (answers) => {
    setLoading(true);
    setDiagnosticQuestions([]);
    queueTimer(() => {
      setLoading(false);
      const vehicleParts = Array.isArray(selectedVehicle?.parts) ? selectedVehicle.parts : [];
      const vehicleName = selectedVehicle?.name || 'your vehicle';
      if (vehicleParts.length === 0) {
        addMessage({
          sender: 'ai',
          text: `${vehicleName} does not have an indexed parts catalogue yet, so component-level diagnostic ranking is unavailable. Check the safety stop-rules or switch to a supported motorcycle profile if applicable.`,
        });
        return;
      }
      const diagnosis = buildDiagnosis(familyRef.current, answers, selectedVehicle, reportedSymptomText);
      if (!diagnosis) {
        addMessage({
          sender: 'ai',
          text: `The parts list for ${vehicleName} does not include anything I can point to for this symptom yet. Please have a qualified mechanic look at it.`,
        });
        return;
      }
      addMessage({
        sender: 'ai',
        text: `Based on your answers for ${vehicleName}, a possible cause worth inspecting first is ${diagnosis.confidenceList[0].name.toLowerCase()}. This is a ranked possibility from fixed rules, not a confirmed fault.`,
      });
      setActiveDiagnosis({ ...diagnosis, demoAnswers: answers });
    }, 600);
  };

  const handleQuestionAnswer = (answerText, answerValue) => {
    if (loading) return;
    const currentQuestion = diagnosticQuestions[currentQuestionIndex];
    const hadPreviousAnswer = Object.prototype.hasOwnProperty.call(answersLog, currentQuestion.id);
    const nextAnswers = { ...answersLog, [currentQuestion.id]: answerValue };
    setAnswersLog(nextAnswers);
    addMessage({
      sender: 'user',
      text: hadPreviousAnswer ? `Updated Q${currentQuestionIndex + 1}: ${answerText}` : answerText,
    });

    if (currentQuestionIndex + 1 < diagnosticQuestions.length) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      completeQuestionFlow(nextAnswers);
    }
  };

  const handlePreviousQuestion = () => {
    if (loading || currentQuestionIndex <= 0) return;
    setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
  };

  const handleRestartQuestions = () => {
    if (loading || !familyRef.current) return;
    setCurrentQuestionIndex(0);
    setAnswersLog({});
  };

  const handleSend = (textToSend = inputValue) => {
    const cleanText = textToSend.trim();
    if (!cleanText || loading) return;

    addMessage({ sender: 'user', text: cleanText });
    setInputValue('');
    setLoading(true);
    setActiveDiagnosis(null);
    setDiagnosticQuestions([]);

    queueTimer(() => {
      setLoading(false);
      const outcome = classifySymptom(cleanText);

      if (outcome.type === 'stop') {
        addMessage({ sender: 'ai', text: outcome.stop.message });
        setActiveDiagnosis(buildStopResult(outcome.stop));
        return;
      }

      if (outcome.type === 'family') {
        startQuestionFlow(outcome.family, cleanText);
        return;
      }

      // Non-triage / component / maintenance / general questions route to the isolated AI Agent
      setLoading(true);
      queryAiMechanicAgent(cleanText, selectedVehicle).then((agentRes) => {
        setLoading(false);
        if (!agentRes.ok) {
          addMessage({
            sender: 'ai',
            text: agentRes.offline
              ? `${UNKNOWN_SYMPTOM_HELP} (AI Agent service at 127.0.0.1:8787 is currently offline; deterministic symptom triage remains active.)`
              : UNKNOWN_SYMPTOM_HELP,
          });
          return;
        }
        const payload = agentRes.data;
        addMessage({
          sender: 'ai',
          text: payload.message || payload.direct_answer || UNKNOWN_SYMPTOM_HELP,
          citations: Array.isArray(payload.citations) ? payload.citations : [],
          warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
          toolsUsed: Array.isArray(payload.tools_used) ? payload.tools_used : [],
          uiAction: payload.ui_action || null,
        });
      });
    }, 500);
  };

  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  const handleSaveRepair = () => {
    if (!activeDiagnosis) return;
    const tools = activeDiagnosis.tools || DEFAULT_TOOLS;
    const targetId = activeDiagnosis.inspectionRequest?.targetPartId || activeDiagnosis.cause;
    const key = `${selectedVehicle?.id || 'none'}:${targetId}`;
    onAddServiceRecord({
      id: Date.now(),
      vehicleId: selectedVehicle?.id || null,
      vehicleName: selectedVehicle?.name || '',
      title: `${activeDiagnosis.cause} (inspection check)`,
      desc: `Logged from Service Guide triage. Estimated parts: ${activeDiagnosis.partCost || 'not provided'}. Tools: ${tools.join(', ')}.`,
      category: 'Inspection',
      status: 'inspected',
      dedupeKey: `diagnose:${key}`,
      date: new Date().toISOString().split('T')[0],
    });
    setSavedKey(key);
    addMessage({
      sender: 'system',
      text: "Recorded as an Inspection entry in your local Garage log (does not mark an unverified repair as completed).",
    });
  };

  const questionsActive = diagnosticQuestions.length > 0;
  const currentQuestion = diagnosticQuestions[currentQuestionIndex];
  const resultSteps = activeDiagnosis?.diySteps || DEFAULT_STEPS;
  const resultTools = activeDiagnosis?.tools || DEFAULT_TOOLS;

  return (
    <main className="tool-view">
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <span className="ui-eyebrow">Diagnosis</span>
            <h1 className="ui-title">Investigate a symptom</h1>
            <p className="ui-muted">{selectedVehicle.name} · Describe what you noticed and see which part to inspect first.</p>
          </div>
        </header>

        <div className="tool-notice" role="note">
          <Sparkles size={19} aria-hidden="true" />
          <div><strong>Rule-based guide</strong> Results come from fixed rules and your answers, not a live AI model or live vehicle data. Photo, audio and document attachments are unavailable; describe the symptom in text. Do not rely on the result to confirm riding safety.</div>
        </div>

        <div className="diagnose-layout">
          <section className="diagnose-main" aria-label="Diagnostic conversation">
            <div className="ui-card diagnose-thread" aria-live="polite">
              {messages.length === 0 && (
                <div className="diagnose-thread-empty">
                  <div>
                    <Sparkles size={30} aria-hidden="true" />
                    <p><strong>Start with a plain-language symptom</strong></p>
                    <p className="ui-muted">Mention a sound, vibration, starting issue, or change in handling.</p>
                  </div>
                </div>
              )}
              {messages.map((message) => (
                <div key={message.id} className={`diagnose-message ${message.sender === 'user' ? 'user' : message.sender === 'system' ? 'system' : ''}`}>
                  <div>{message.text}</div>
                  {Array.isArray(message.warnings) && message.warnings.length > 0 && (
                    <div className="diagnose-warning" role="alert" style={{ marginTop: '8px' }}>
                      <strong><AlertTriangle size={14} aria-hidden="true" /> Safety note</strong>
                      {message.warnings[0]}
                    </div>
                  )}
                  {Array.isArray(message.toolsUsed) && message.toolsUsed.length > 0 && (
                    <div className="ui-muted" style={{ fontSize: '0.72rem', marginTop: '6px' }}>
                      Tools: {message.toolsUsed.map((t) => t.tool).join(' → ')}
                    </div>
                  )}
                  {Array.isArray(message.citations) && message.citations.length > 0 && (
                    <div className="ui-muted" style={{ fontSize: '0.72rem', marginTop: '4px' }}>
                      Sources: {message.citations.map((c) => `${c.title} (${c.location || c.source_id})`).join(' · ')}
                    </div>
                  )}
                  {message.uiAction && onInspectPart && (
                    <div style={{ marginTop: '8px' }}>
                      <button
                        type="button"
                        className="ui-btn ui-btn-quiet"
                        onClick={() => onInspectPart(message.uiAction.payload)}
                      >
                        <Crosshair size={14} aria-hidden="true" /> {message.uiAction.label}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {questionsActive && currentQuestion && (() => {
                const recordedAnswer = Object.prototype.hasOwnProperty.call(answersLog, currentQuestion.id)
                  ? answersLog[currentQuestion.id]
                  : undefined;
                const answeredTotal = Object.keys(answersLog).length;
                return (
                  <div className="diagnose-step">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="ui-label" style={{ marginBottom: 0 }}>
                        Question {currentQuestionIndex + 1} of {diagnosticQuestions.length}
                      </span>
                      <span className="ui-muted" style={{ fontSize: '0.75rem' }}>
                        {answeredTotal} answered · {Math.round(((currentQuestionIndex + 1) / diagnosticQuestions.length) * 100)}%
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      style={{
                        height: '4px',
                        borderRadius: '999px',
                        background: 'rgba(255,255,255,0.08)',
                        overflow: 'hidden',
                        marginBottom: '10px',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.round(((currentQuestionIndex + 1) / diagnosticQuestions.length) * 100)}%`,
                          background: '#ff1744',
                          transition: 'width 180ms ease-out',
                        }}
                      />
                    </div>
                    <p>{currentQuestion.text}</p>
                    <div className="diagnose-step-actions">
                      <button
                        type="button"
                        className={`ui-btn ${recordedAnswer === true ? 'ui-btn-primary' : 'ui-btn-quiet'}`}
                        aria-pressed={recordedAnswer === true}
                        onClick={() => handleQuestionAnswer('Yes', true)}
                        disabled={loading}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        className={`ui-btn ${recordedAnswer === false ? 'ui-btn-primary' : ''}`}
                        aria-pressed={recordedAnswer === false}
                        onClick={() => handleQuestionAnswer('No', false)}
                        disabled={loading}
                      >
                        No
                      </button>
                      <button
                        type="button"
                        className={`ui-btn ${recordedAnswer === null ? 'ui-btn-primary' : 'ui-btn-quiet diagnose-step-unsure'}`}
                        aria-pressed={recordedAnswer === null}
                        onClick={() => handleQuestionAnswer('Not sure', null)}
                        disabled={loading}
                      >
                        Not sure
                      </button>
                    </div>
                    <div className="diagnose-step-nav">
                      <button
                        type="button"
                        className="ui-btn ui-btn-quiet"
                        onClick={handlePreviousQuestion}
                        disabled={loading || currentQuestionIndex === 0}
                      >
                        <ChevronLeft size={14} aria-hidden="true" /> Previous question
                      </button>
                      {answeredTotal > 0 && (
                        <button
                          type="button"
                          className="ui-btn ui-btn-quiet"
                          onClick={handleRestartQuestions}
                          disabled={loading}
                        >
                          <RotateCcw size={13} aria-hidden="true" /> Restart questions
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
              {loading && <div className="diagnose-message" role="status">Working through the symptom…</div>}
              <div ref={messagesEndRef} />
            </div>

            <div className="ui-label" id="diagnose-composer-label">Describe the issue</div>
            <div className="diagnose-composer">
              <input
                className="ui-input"
                aria-labelledby="diagnose-composer-label"
                type="text"
                value={inputValue}
                placeholder="Example: a metallic rattle when I start the bike"
                onChange={(event) => setInputValue(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') handleSend(); }}
                disabled={loading}
              />
              <button type="button" className="ui-btn ui-btn-primary" onClick={() => handleSend()} disabled={loading || !inputValue.trim()}>
                <Send size={16} aria-hidden="true" /> Send
              </button>
            </div>
            <div className="quick-prompts" aria-label="Quick symptoms">
              {QUICK_SYMPTOMS.map((prompt) => (
                <button key={prompt} type="button" className="ui-btn ui-btn-quiet" onClick={() => handleSend(prompt)} disabled={loading}>{prompt}</button>
              ))}
            </div>
          </section>

          <aside className="diagnose-side ui-stack" aria-label="Diagnostic result">
            {activeDiagnosis ? (() => {
              const safetyTier = activeDiagnosis.safetyClassification || {
                tier: 'intermediate',
                label: activeDiagnosis.difficulty || 'Inspection required',
                safeForBasicInspection: true,
                professionalRecommended: activeDiagnosis.difficulty === 'Professional inspection',
                summary: '',
              };
              const primaryCause = activeDiagnosis.confidenceList?.[0];
              const secondaryCauses = activeDiagnosis.confidenceList?.slice(1) || [];
              const inspectChecklist = activeDiagnosis.whatToInspect || resultSteps;
              const whyClues = activeDiagnosis.whyClues || [];
              return (
                <section className="ui-card diagnose-result">
                  <div className="diagnose-result-header">
                    <div>
                      <span className="ui-eyebrow">
                        {selectedVehicle.name} · {activeDiagnosis.familyLabel || 'Rule-based result'}
                      </span>
                      <h2>{activeDiagnosis.possibleIssue || activeDiagnosis.cause}</h2>
                      {activeDiagnosis.reportedSymptom && (
                        <p className="ui-muted" style={{ marginTop: '4px', fontSize: '0.82rem' }}>
                          Reported symptom: <strong>&ldquo;{activeDiagnosis.reportedSymptom}&rdquo;</strong>
                        </p>
                      )}
                    </div>
                    <span className={`en-safety-badge is-${safetyTier.tier}`}>
                      {safetyTier.label}
                    </span>
                  </div>

                  {activeDiagnosis.dataQualityNote && (
                    <div
                      className={activeDiagnosis.insufficientData ? 'diagnose-warning' : 'diagnose-quality-note'}
                      role={activeDiagnosis.insufficientData ? 'status' : undefined}
                    >
                      <strong>
                        {primaryCause ? `${primaryCause.confidence} rule match (capped at 90% · not a confirmed fault)` : 'Diagnostic note'}
                      </strong>
                      <span>{activeDiagnosis.dataQualityNote}</span>
                    </div>
                  )}

                  <div className="diagnose-stats">
                    <div className="diagnose-stat">
                      <span className="ui-label">Basic check safe?</span>
                      <strong>{safetyTier.safeForBasicInspection ? 'Yes (visual, cool & off)' : 'No — stay clear'}</strong>
                    </div>
                    <div className="diagnose-stat">
                      <span className="ui-label">Mechanic advised?</span>
                      <strong>{safetyTier.professionalRecommended ? 'Yes, recommended' : 'If unsure or worn'}</strong>
                    </div>
                    <div className="diagnose-stat">
                      <span className="ui-label">Parts (est.)</span>
                      <strong>{activeDiagnosis.partCost || 'Ask a shop'}</strong>
                    </div>
                  </div>

                  <div className="diagnose-drive-banner">
                    <span className="ui-label">Riding &amp; safety guidance</span>
                    <p>{activeDiagnosis.canDrive || 'Inspect first before riding.'}</p>
                  </div>

                  {whyClues.length > 0 && (
                    <div>
                      <span className="ui-label">Why this was suggested</span>
                      <ul className="diagnose-list">
                        {whyClues.map((clue) => <li key={clue}>{clue}</li>)}
                      </ul>
                    </div>
                  )}

                  <div>
                    <span className="ui-label">What to inspect</span>
                    <ul className="diagnose-list">
                      {inspectChecklist.map((step) => <li key={step}>{step}</li>)}
                    </ul>
                  </div>

                  {secondaryCauses.length > 0 && (
                    <div>
                      <span className="ui-label">Other possible causes ({secondaryCauses.length})</span>
                      <ul className="diagnose-causes">
                        {secondaryCauses.map((item) => (
                          <li key={item.partId} className="diagnose-cause diagnose-cause-rich">
                            <div>
                              <span>{item.name}</span>
                              {item.reason && <small className="ui-muted">{item.reason}</small>}
                            </div>
                            <div className="diagnose-cause-actions">
                              <strong>{item.confidence} match</strong>
                              {onInspectPart && (
                                <button
                                  type="button"
                                  className="ui-btn ui-btn-quiet"
                                  aria-label={`Locate ${item.name} in 3D`}
                                  onClick={() => onInspectPart({
                                    vehicleId: selectedVehicle.id,
                                    targetPartId: item.partId,
                                    confidence: Number.isFinite(parseFloat(item.confidence)) ? parseFloat(item.confidence) / 100 : undefined,
                                    reason: item.reason,
                                    inspectionLevel: 'component',
                                    relatedPartIds: activeDiagnosis.confidenceList.filter((other) => other.partId !== item.partId).map((other) => other.partId),
                                  })}
                                >
                                  <Crosshair size={14} aria-hidden="true" /> Locate
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeDiagnosis.warning && (
                    <div className="diagnose-warning" role="alert">
                      <strong><AlertTriangle size={15} aria-hidden="true" /> Safety first</strong>
                      {activeDiagnosis.warning}
                    </div>
                  )}

                  <div>
                    <span className="ui-label">Tools to have ready</span>
                    <p className="ui-muted"><Wrench size={15} aria-hidden="true" /> {resultTools.join(' · ')}</p>
                  </div>

                  <p className="ui-muted" style={{ fontSize: '0.78rem', margin: 0 }}>
                    <ShieldAlert size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '5px' }} />
                    Educational triage only — consult your official owner&apos;s manual for vehicle-specific tolerances and repair steps.
                  </p>

                  {activeDiagnosis.inspectionRequest && onInspectPart && primaryCause && (
                    <button type="button" className="ui-btn ui-btn-primary" onClick={() => onInspectPart(activeDiagnosis.inspectionRequest)}>
                      <Crosshair size={16} aria-hidden="true" /> Inspect {primaryCause.name} in 3D &amp; Service Guide
                    </button>
                  )}
                  <button
                    type="button"
                    className="ui-btn"
                    onClick={handleSaveRepair}
                    disabled={savedKey === `${selectedVehicle?.id || 'none'}:${activeDiagnosis.inspectionRequest?.targetPartId || activeDiagnosis.cause}`}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {savedKey === `${selectedVehicle?.id || 'none'}:${activeDiagnosis.inspectionRequest?.targetPartId || activeDiagnosis.cause}`
                      ? 'Inspection recorded in Garage'
                      : 'Add check to Digital Garage'}
                  </button>
                </section>
              );
            })() : (
              <div className="diagnose-placeholder"><Wrench size={22} aria-hidden="true" /><p className="ui-muted">Your possible causes, inspection checklist, and safety guidance will appear here.</p></div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
