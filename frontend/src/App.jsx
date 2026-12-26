import { useState, useEffect, useCallback, useRef } from 'react';
import { DEFAULT_PASSENGER, PRESET_SCENARIOS } from './presets';
import ShapBars from './components/ShapBars';
import SurvivalGauge from './components/SurvivalGauge';
import { useSmoothScroll } from './useSmoothScroll';

const SERVICE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEBOUNCE_MS = 250;

const PORT_META = {
  C: { full: 'Cherbourg', code: 'CHE' },
  Q: { full: 'Queenstown', code: 'QUE' },
  S: { full: 'Southampton', code: 'SOU' },
};

const CLASS_LABEL = {
  1: 'First Class',
  2: 'Second Class',
  3: 'Third Class',
};

function getTrackBg(val, min, max) {
  const pct = ((val - min) / (max - min)) * 100;
  return `linear-gradient(to right, var(--accent-solid) 0%, var(--accent) ${pct}%, var(--track) ${pct}%, var(--track) 100%)`;
}

function getAgeTag(age) {
  if (age <= 5) return 'Infant';
  if (age <= 14) return 'Child';
  if (age <= 24) return 'Young adult';
  if (age <= 54) return 'Adult';
  return 'Senior';
}

function getFareTag(fare) {
  if (fare < 15) return 'Steerage';
  if (fare < 45) return 'Standard';
  if (fare < 120) return 'Cabin';
  return 'Suite';
}

function App() {
  useSmoothScroll();

  const [form, setForm] = useState(DEFAULT_PASSENGER);
  const [activePreset, setActivePreset] = useState('first-class-woman');
  const [liveMode, setLiveMode] = useState(true);

  const [status, setStatus] = useState('connecting'); // 'connecting' | 'online' | 'offline'
  const [retryCount, setRetryCount] = useState(0);
  const [result, setResult] = useState(null);
  const [baselineProb, setBaselineProb] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const shouldSetBaselineRef = useRef(true);

  const familySize = Number(form.sibsp) + Number(form.parch) + 1;
  const farePerPerson = (Number(form.fare) / familySize).toFixed(2);
  const portInfo = PORT_META[form.embarked] || PORT_META.C;

  useEffect(() => {
    const controller = new AbortController();

    async function checkAvailability() {
      setStatus('connecting');
      try {
        const res = await fetch(`${SERVICE_URL}/health`, { signal: controller.signal });
        if (!res.ok) throw new Error('Unavailable');
        const data = await res.json();
        setStatus(data.model_loaded ? 'online' : 'offline');
      } catch (err) {
        if (err.name !== 'AbortError') setStatus('offline');
      }
    }

    checkAvailability();
    return () => controller.abort();
  }, [retryCount]);

  const runEstimate = useCallback(async (currentForm, signal) => {
    const payload = {
      pclass: Number(currentForm.pclass),
      sex: currentForm.sex,
      age: Number(currentForm.age),
      sibsp: Number(currentForm.sibsp),
      parch: Number(currentForm.parch),
      fare: Number(currentForm.fare),
      embarked: currentForm.embarked,
    };

    const invalid =
      Number.isNaN(payload.age) ||
      payload.age < 0 ||
      payload.age > 120 ||
      Number.isNaN(payload.sibsp) ||
      payload.sibsp < 0 ||
      payload.sibsp > 20 ||
      Number.isNaN(payload.parch) ||
      payload.parch < 0 ||
      payload.parch > 20 ||
      Number.isNaN(payload.fare) ||
      payload.fare < 0;

    if (invalid) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${SERVICE_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      if (!res.ok) {
        let msg = 'Please review your passenger details and try again.';
        try {
          const errBody = await res.json();
          if (typeof errBody.detail === 'string') {
            msg = errBody.detail;
          }
        } catch {
          // Keep friendly fallback
        }
        throw new Error(msg);
      }

      const data = await res.json();
      setResult(data);
      setStatus('online');

      if (shouldSetBaselineRef.current) {
        setBaselineProb(data.survival_probability);
        shouldSetBaselineRef.current = false;
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(
        err.message === 'Failed to fetch'
          ? 'Unable to reach the service right now. It may be waking up—please wait a moment and try again.'
          : err.message
      );
      setStatus('offline');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!liveMode) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      runEstimate(form, controller.signal);
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form, liveMode, runEstimate]);

  const updateField = (field, value) => {
    setActivePreset(null);
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const applyPreset = (preset) => {
    shouldSetBaselineRef.current = true;
    setActivePreset(preset.id);
    setForm({ ...preset.data });
    setError(null);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    runEstimate(form);
  };

  const pinCurrentAsBaseline = () => {
    if (result) setBaselineProb(result.survival_probability);
  };

  const deltaPp =
    result && baselineProb !== null
      ? Math.round((result.survival_probability - baselineProb) * 1000) / 10
      : null;

  return (
    <div className="min-vh-100 d-flex flex-column position-relative">
      {/* Seamless atmospheric backdrop */}
      <div className="canvas-bg" aria-hidden="true">
        <div className="canvas-grid" />
      </div>

      <div className="canvas-content d-flex flex-column flex-grow-1">
        {/* Minimal sticky header */}
        <header className="canvas-nav sticky-top">
          <div className="container py-3" style={{ maxWidth: '1220px' }}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              {/* Brand mark */}
              <div className="d-flex align-items-center gap-2">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style={{ color: 'var(--accent)' }}
                >
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" opacity="0.45" />
                  <path
                    d="M5 14.5C7.2 12.6 9.5 12.6 12 14.5C14.5 16.4 16.8 16.4 19 14.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="9" r="2" fill="currentColor" />
                </svg>
                <span className="fw-semibold" style={{ fontSize: '0.96rem', letterSpacing: '-0.02em' }}>
                  Titanic
                </span>
                <span className="ink-faint d-none d-sm-inline" style={{ fontSize: '0.82rem' }}>
                  &middot; 1912
                </span>
              </div>

              {/* Minimal controls */}
              <div className="d-flex align-items-center gap-3">
                <label
                  htmlFor="liveToggle"
                  className="d-inline-flex align-items-center gap-2 mb-0"
                  style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}
                >
                  <input
                    id="liveToggle"
                    type="checkbox"
                    role="switch"
                    className="form-check-input live-switch m-0"
                    checked={liveMode}
                    onChange={(e) => setLiveMode(e.target.checked)}
                  />
                  <span>Live updates</span>
                </label>

                <span
                  className="d-inline-flex align-items-center gap-2"
                  style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}
                >
                  <span
                    className={`status-dot ${
                      status === 'online'
                        ? 'status-online'
                        : status === 'offline'
                        ? 'status-offline'
                        : 'status-connecting'
                    }`}
                  />
                  <span>
                    {status === 'online' && 'Online'}
                    {status === 'connecting' && 'Connecting'}
                    {status === 'offline' && 'Offline'}
                  </span>
                </span>
              </div>
            </div>
          </div>
          <div className="scroll-progress" aria-hidden="true" />
        </header>

        {/* Main seamless canvas */}
        <main className="container flex-grow-1 py-5" style={{ maxWidth: '1220px' }}>
          {/* Hero */}
          <section className="mb-5 pt-lg-2 hero-parallax">
            <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end gap-4">
              <div>
                <div className="eyebrow mb-3">North Atlantic Voyage &middot; April 1912</div>
                <h1 className="hero-title mb-3">
                  Explore the odds of survival.
                </h1>
                <p className="hero-subtitle mb-0">
                  Adjust passenger class, age, fare, and companions to watch estimated survival odds and the factors behind them shift effortlessly in real time.
                </p>
              </div>

              {status === 'offline' && (
                <button
                  type="button"
                  onClick={() => setRetryCount((n) => n + 1)}
                  className="btn btn-sapphire align-self-start align-self-lg-end"
                >
                  Reconnect
                </button>
              )}
            </div>
          </section>

          {/* Underline preset navigation directly on the canvas */}
          <section
            className="preset-row mb-5 overflow-x-auto"
            data-reveal
            style={{ '--reveal-delay': '80ms' }}
          >
            <div className="d-flex align-items-center gap-4">
              {PRESET_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`preset-tab ${activePreset === preset.id ? 'is-active' : ''}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {/* Open borderless two-column workspace */}
          <div className="row g-5 align-items-start">
            {/* Left column: profile summary + controls */}
            <div className="col-lg-7 stage-left scroll-lag-soft">
              {/* Open typographic passenger strip */}
              <div className="pb-4 mb-5" style={{ borderBottom: '1px solid var(--line)' }}>
                <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-3">
                  <div
                    className="fw-semibold"
                    style={{ fontSize: '1.35rem', letterSpacing: '-0.03em' }}
                  >
                    {form.sex === 'female' ? 'Female' : 'Male'}, {form.age} &middot; {CLASS_LABEL[form.pclass]}
                  </div>
                  <span className="ink-accent fw-medium tabular" style={{ fontSize: '0.82rem', letterSpacing: '0.04em' }}>
                    {portInfo.code} &rarr; NYC
                  </span>
                </div>

                <div className="d-flex flex-wrap gap-4 gap-sm-5">
                  <div>
                    <div className="control-label mb-1">Embarked</div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{portInfo.full}</div>
                  </div>
                  <div>
                    <div className="control-label mb-1">Party</div>
                    <div className="tabular" style={{ fontSize: '0.9rem', fontWeight: 500 }}>
                      {familySize} {familySize === 1 ? '(solo)' : 'people'}
                    </div>
                  </div>
                  <div>
                    <div className="control-label mb-1">Fare / Person</div>
                    <div className="tabular ink-accent" style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                      £{farePerPerson}
                    </div>
                  </div>
                </div>
              </div>

              {/* Seamless controls */}
              <form onSubmit={handleManualSubmit}>
                <div className="row g-5">
                  {/* Class */}
                  <div className="col-sm-7">
                    <div className="control-label mb-2">Ticket Class</div>
                    <div className="choice-strip" role="group" aria-label="Ticket class">
                      {[
                        { val: 1, label: 'First' },
                        { val: 2, label: 'Second' },
                        { val: 3, label: 'Third' },
                      ].map((cls) => (
                        <button
                          key={cls.val}
                          type="button"
                          onClick={() => updateField('pclass', cls.val)}
                          className={`choice-item ${Number(form.pclass) === cls.val ? 'is-active' : ''}`}
                        >
                          {cls.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sex */}
                  <div className="col-sm-5">
                    <div className="control-label mb-2">Sex</div>
                    <div className="choice-strip" role="group" aria-label="Sex">
                      {[
                        { val: 'female', label: 'Female' },
                        { val: 'male', label: 'Male' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateField('sex', opt.val)}
                          className={`choice-item ${form.sex === opt.val ? 'is-active' : ''}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Age slider */}
                  <div className="col-12">
                    <div className="d-flex justify-content-between align-items-baseline mb-3">
                      <label htmlFor="age" className="control-label mb-0">
                        Age &middot;{' '}
                        <span className="ink-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>
                          {getAgeTag(form.age)}
                        </span>
                      </label>
                      <span className="tabular fw-semibold" style={{ fontSize: '1.05rem', letterSpacing: '-0.02em' }}>
                        {form.age} <span className="ink-faint fw-normal" style={{ fontSize: '0.82rem' }}>yrs</span>
                      </span>
                    </div>
                    <input
                      id="age"
                      type="range"
                      className="canvas-range"
                      min="0"
                      max="100"
                      step="1"
                      value={form.age}
                      onChange={(e) => updateField('age', Number(e.target.value))}
                      style={{ background: getTrackBg(form.age, 0, 100) }}
                    />
                    <div className="d-flex justify-content-between ink-faint tabular mt-2" style={{ fontSize: '0.72rem' }}>
                      <span>0</span>
                      <span>25</span>
                      <span>50</span>
                      <span>75</span>
                      <span>100</span>
                    </div>
                  </div>

                  {/* Fare slider */}
                  <div className="col-12">
                    <div className="d-flex justify-content-between align-items-baseline mb-3">
                      <label htmlFor="fare" className="control-label mb-0">
                        Ticket Fare &middot;{' '}
                        <span className="ink-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>
                          {getFareTag(form.fare)}
                        </span>
                      </label>
                      <span className="tabular fw-semibold" style={{ fontSize: '1.05rem', letterSpacing: '-0.02em' }}>
                        £{Number(form.fare).toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="fare"
                      type="range"
                      className="canvas-range"
                      min="0"
                      max="512"
                      step="0.5"
                      value={form.fare}
                      onChange={(e) => updateField('fare', Number(e.target.value))}
                      style={{ background: getTrackBg(form.fare, 0, 512) }}
                    />
                    <div className="d-flex justify-content-between ink-faint tabular mt-2" style={{ fontSize: '0.72rem' }}>
                      <span>£0</span>
                      <span>£128</span>
                      <span>£256</span>
                      <span>£384</span>
                      <span>£512</span>
                    </div>
                  </div>

                  {/* Companions steppers */}
                  <div className="col-sm-6">
                    <div className="control-label mb-2">Siblings / Spouses</div>
                    <div className="inline-stepper">
                      <button
                        type="button"
                        className="step-trigger"
                        aria-label="Decrease siblings or spouses"
                        disabled={Number(form.sibsp) <= 0}
                        onClick={() => updateField('sibsp', Math.max(0, Number(form.sibsp) - 1))}
                      >
                        &minus;
                      </button>
                      <span className="tabular fw-medium" style={{ fontSize: '1.35rem', letterSpacing: '-0.03em' }}>
                        {form.sibsp}
                      </span>
                      <button
                        type="button"
                        className="step-trigger"
                        aria-label="Increase siblings or spouses"
                        disabled={Number(form.sibsp) >= 20}
                        onClick={() => updateField('sibsp', Math.min(20, Number(form.sibsp) + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="col-sm-6">
                    <div className="control-label mb-2">Parents / Children</div>
                    <div className="inline-stepper">
                      <button
                        type="button"
                        className="step-trigger"
                        aria-label="Decrease parents or children"
                        disabled={Number(form.parch) <= 0}
                        onClick={() => updateField('parch', Math.max(0, Number(form.parch) - 1))}
                      >
                        &minus;
                      </button>
                      <span className="tabular fw-medium" style={{ fontSize: '1.35rem', letterSpacing: '-0.03em' }}>
                        {form.parch}
                      </span>
                      <button
                        type="button"
                        className="step-trigger"
                        aria-label="Increase parents or children"
                        disabled={Number(form.parch) >= 20}
                        onClick={() => updateField('parch', Math.min(20, Number(form.parch) + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Port of embarkation */}
                  <div className="col-12">
                    <div className="control-label mb-2">Port of Embarkation</div>
                    <div className="choice-strip" role="group" aria-label="Port of embarkation">
                      {[
                        { val: 'C', label: 'Cherbourg' },
                        { val: 'Q', label: 'Queenstown' },
                        { val: 'S', label: 'Southampton' },
                      ].map((port) => (
                        <button
                          key={port.val}
                          type="button"
                          onClick={() => updateField('embarked', port.val)}
                          className={`choice-item ${form.embarked === port.val ? 'is-active' : ''}`}
                        >
                          {port.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {!liveMode && (
                  <div className="mt-5">
                    <button
                      type="submit"
                      className="btn btn-sapphire px-5"
                      disabled={loading}
                    >
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status" />
                          Calculating...
                        </>
                      ) : (
                        'Calculate Odds'
                      )}
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* Right column: borderless live odds & factors */}
            <div className="col-lg-5 stage-divider">
              <div className="sticky-result">
                <div className="scroll-lag-deep">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="control-label">Estimated Outcome</span>
                    {loading && (
                      <span className="d-inline-flex align-items-center gap-2 ink-faint" style={{ fontSize: '0.76rem' }}>
                        <span className="spinner-border spinner-border-sm" style={{ width: '0.7rem', height: '0.7rem' }} />
                        Updating
                      </span>
                    )}
                  </div>

                  {error && (
                    <div className="canvas-alert mb-4" role="alert">
                      {error}
                    </div>
                  )}

                  <SurvivalGauge
                    probability={result?.survival_probability}
                    survived={result?.survived_prediction}
                    baselineProb={baselineProb}
                    deltaPp={deltaPp}
                  />

                  {/* Minimal baseline hairline row */}
                  <div className="section-rule pt-3 pb-4 mt-4 d-flex justify-content-between align-items-center">
                    <span className="ink-muted tabular" style={{ fontSize: '0.82rem' }}>
                      Baseline:{' '}
                      <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                        {baselineProb !== null ? `${(baselineProb * 100).toFixed(1)}%` : '—'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={pinCurrentAsBaseline}
                      disabled={!result}
                      className="pin-btn"
                    >
                      Save as baseline
                    </button>
                  </div>

                  {/* Diverging bars right on canvas */}
                  <div className="section-rule pt-4">
                    {result ? (
                      <ShapBars drivers={result.top_drivers} form={form} />
                    ) : (
                      <div className="py-4 ink-faint" style={{ fontSize: '0.86rem' }}>
                        {liveMode
                          ? 'Calculating initial estimate...'
                          : 'Click Calculate Odds to see the influencing factors.'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Minimal footer */}
        <footer className="py-4 mt-4" style={{ borderTop: '1px solid var(--line)' }} data-reveal>
          <div
            className="container d-flex flex-wrap justify-content-between align-items-center gap-2 ink-faint"
            style={{ maxWidth: '1220px', fontSize: '0.78rem' }}
          >
            <span>Titanic Survival Probability Explorer</span>
            <span>Based on historical 1912 passenger records</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;