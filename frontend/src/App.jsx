import { useState, useEffect, useCallback, useRef } from 'react';
import { DEFAULT_PASSENGER, PRESET_SCENARIOS } from './presets';
import ShapBars from './components/ShapBars';
import SurvivalGauge from './components/SurvivalGauge';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEBOUNCE_MS = 250;

const PORT_META = {
  C: { short: 'C', full: 'Cherbourg', code: 'CHE' },
  Q: { short: 'Q', full: 'Queenstown', code: 'QUE' },
  S: { short: 'S', full: 'Southampton', code: 'SOU' },
};

const DECK_META = {
  1: { label: '1st Class', deck: 'A–C Promenade Deck' },
  2: { label: '2nd Class', deck: 'D–E Cabin Deck' },
  3: { label: '3rd Class', deck: 'F–G Steerage Deck' },
};

function getTrackBg(val, min, max) {
  const pct = ((val - min) / (max - min)) * 100;
  return `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pct}%, var(--track-bg) ${pct}%, var(--track-bg) 100%)`;
}

function getAgeTag(age) {
  if (age <= 5) return 'Infant';
  if (age <= 14) return 'Child';
  if (age <= 24) return 'Young Adult';
  if (age <= 54) return 'Adult';
  return 'Senior';
}

function getFareTag(fare) {
  if (fare < 15) return 'Steerage Ticket';
  if (fare < 45) return 'Standard Fare';
  if (fare < 120) return 'First-Class Cabin';
  return 'Grand Suite';
}

function App() {
  const [theme, setTheme] = useState('dark');
  const [form, setForm] = useState(DEFAULT_PASSENGER);
  const [activePreset, setActivePreset] = useState('first-class-woman');
  const [liveMode, setLiveMode] = useState(true);

  const [apiStatus, setApiStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [healthAttempt, setHealthAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [baselineProb, setBaselineProb] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const shouldSetBaselineRef = useRef(true);

  useEffect(() => {
    document.documentElement.setAttribute('data-bs-theme', theme);
  }, [theme]);

  const familySize = Number(form.sibsp) + Number(form.parch) + 1;
  const farePerPerson = (Number(form.fare) / familySize).toFixed(2);
  const portInfo = PORT_META[form.embarked] || PORT_META.C;
  const deckInfo = DECK_META[form.pclass] || DECK_META[1];

  // Check backend /health on mount or manual retry
  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      setApiStatus('checking');
      try {
        const res = await fetch(`${API_BASE_URL}/health`, { signal: controller.signal });
        if (!res.ok) throw new Error('Unhealthy response');
        const data = await res.json();
        setApiStatus(data.model_loaded ? 'online' : 'offline');
      } catch (err) {
        if (err.name !== 'AbortError') setApiStatus('offline');
      }
    }

    checkHealth();
    return () => controller.abort();
  }, [healthAttempt]);

  const runPrediction = useCallback(async (currentForm, signal) => {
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
      const res = await fetch(`${API_BASE_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const errBody = await res.json();
          if (errBody.detail) {
            msg =
              typeof errBody.detail === 'string'
                ? errBody.detail
                : 'Invalid input values rejected by backend validation (422).';
          }
        } catch {
          // Keep default status error
        }
        throw new Error(msg);
      }

      const data = await res.json();
      setResult(data);
      setApiStatus('online');

      if (shouldSetBaselineRef.current) {
        setBaselineProb(data.survival_probability);
        shouldSetBaselineRef.current = false;
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(
        err.message === 'Failed to fetch'
          ? `Could not reach backend at ${API_BASE_URL}. If Render just woke up, wait a few seconds and retry.`
          : err.message
      );
      setApiStatus('offline');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!liveMode) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      runPrediction(form, controller.signal);
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form, liveMode, runPrediction]);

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

  const handleManualPredict = (e) => {
    e.preventDefault();
    runPrediction(form);
  };

  const pinCurrentAsBaseline = () => {
    if (result) setBaselineProb(result.survival_probability);
  };

  const deltaPp =
    result && baselineProb !== null
      ? Math.round((result.survival_probability - baselineProb) * 1000) / 10
      : null;

  return (
    <div className="min-vh-100 d-flex flex-column">
      {/* Top Navbar */}
      <header className="manifest-nav sticky-top">
        <div className="container py-2 py-md-3" style={{ maxWidth: '1180px' }}>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            {/* Brand Identity */}
            <div className="d-flex align-items-center gap-2">
              <div
                className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                style={{
                  width: '36px',
                  height: '36px',
                  background: 'var(--accent-tint)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--accent)',
                }}
              >
                {/* Inline Compass Rose Mark */}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="12" r="9" />
                  <polygon points="12,5 14.2,12 12,19 9.8,12" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="12" r="1.6" fill="var(--bg-canvas)" stroke="none" />
                </svg>
              </div>
              <div>
                <div className="font-mono text-accent fw-bold" style={{ fontSize: '0.66rem', letterSpacing: '0.16em' }}>
                  RMS TITANIC &bull; APRIL 1912
                </div>
                <div className="font-display fw-bold lh-1" style={{ fontSize: '1.15rem' }}>
                  Survival Telemetry
                </div>
              </div>
            </div>

            {/* Right Controls */}
            <div className="d-flex flex-wrap align-items-center gap-2">
              {/* Live What-If Toggle */}
              <div
                className="d-flex align-items-center gap-2 px-3 py-1 rounded-pill"
                style={{ background: 'var(--surface-elevated)', border: '1px solid var(--border-soft)' }}
              >
                <div className="form-check form-switch mb-0 d-flex align-items-center gap-2 ps-0">
                  <input
                    className="form-check-input m-0"
                    type="checkbox"
                    role="switch"
                    id="liveModeSwitch"
                    checked={liveMode}
                    onChange={(e) => setLiveMode(e.target.checked)}
                    style={{ cursor: 'pointer' }}
                  />
                  <label
                    className="form-check-label font-mono fw-semibold mb-0"
                    htmlFor="liveModeSwitch"
                    style={{ fontSize: '0.73rem', cursor: 'pointer' }}
                  >
                    Live
                  </label>
                </div>
              </div>

              {/* API Health Indicator */}
              <span
                className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill font-mono fw-semibold"
                style={{
                  fontSize: '0.72rem',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <span
                  className={`sonar-dot ${
                    apiStatus === 'online'
                      ? 'sonar-online'
                      : apiStatus === 'offline'
                      ? 'sonar-offline'
                      : 'sonar-checking'
                  }`}
                />
                {apiStatus === 'online' && 'API Online'}
                {apiStatus === 'checking' && 'Waking API...'}
                {apiStatus === 'offline' && 'API Offline'}
              </span>

              {/* Theme Switch */}
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                className="btn btn-sm rounded-pill px-3 font-mono"
                style={{
                  fontSize: '0.72rem',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-soft)',
                  color: 'var(--ink-primary)',
                }}
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? '☀ Light' : '☾ Dark'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container py-4 py-lg-5 flex-grow-1" style={{ maxWidth: '1180px' }}>
        {/* Compact Hero Header */}
        <section className="mb-4">
          <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end gap-3">
            <div>
              <span className="font-mono text-accent fw-semibold" style={{ fontSize: '0.72rem', letterSpacing: '0.14em' }}>
                EXPLAINABLE ML SIMULATOR &bull; FASTAPI + SHAP
              </span>
              <h1 className="font-display fw-bold mt-1 mb-2" style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.55rem)' }}>
                Who boarded the lifeboats?
              </h1>
              <p className="muted-ink mb-0" style={{ maxWidth: '58ch', fontSize: '0.94rem' }}>
                Dial passenger class, age, fare, and family size to watch survival odds and per-prediction SHAP feature contributions update in real time.
              </p>
            </div>

            {apiStatus === 'offline' && (
              <button
                type="button"
                onClick={() => setHealthAttempt((n) => n + 1)}
                className="btn btn-sm btn-brass rounded-pill px-3 font-mono align-self-start"
              >
                ↻ Retry API Connection
              </button>
            )}
          </div>
        </section>

        {/* Preset Manifest Chips */}
        <section className="mb-4">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="font-mono muted-ink text-uppercase me-1" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
              Presets:
            </span>
            {PRESET_SCENARIOS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`preset-chip ${activePreset === preset.id ? 'is-active' : ''}`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </section>

        {/* Two-Column Interactive Workspace */}
        <div className="row g-4 align-items-start">
          {/* Left Column: Boarding Pass + Passenger Controls */}
          <div className="col-lg-7 d-flex flex-column gap-4">
            {/* Live Vintage Boarding Ticket */}
            <div className="boarding-ticket p-3 p-sm-4">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                <div>
                  <div className="font-mono text-accent fw-bold" style={{ fontSize: '0.68rem', letterSpacing: '0.14em' }}>
                    BOARDING MANIFEST &bull; NO. 1912-ML
                  </div>
                  <div className="font-display fw-bold fs-4 mt-1">
                    {form.sex === 'female' ? 'Female' : 'Male'}, {form.age} yrs &middot; {deckInfo.label}
                  </div>
                </div>
                <span className="badge rounded-pill font-mono accent-pill px-3 py-2" style={{ fontSize: '0.72rem' }}>
                  {portInfo.code} → NYC
                </span>
              </div>

              <div className="ticket-divider pt-3 row g-3 font-mono" style={{ fontSize: '0.75rem' }}>
                <div className="col-6 col-sm-3">
                  <div className="muted-ink" style={{ fontSize: '0.64rem', letterSpacing: '0.08em' }}>DECK</div>
                  <div className="fw-semibold">{deckInfo.deck.split(' ')[0]}</div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="muted-ink" style={{ fontSize: '0.64rem', letterSpacing: '0.08em' }}>PORT</div>
                  <div className="fw-semibold">{portInfo.full}</div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="muted-ink" style={{ fontSize: '0.64rem', letterSpacing: '0.08em' }}>PARTY</div>
                  <div className="fw-semibold">
                    {familySize} {familySize === 1 ? '(Solo)' : 'total'}
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="muted-ink" style={{ fontSize: '0.64rem', letterSpacing: '0.08em' }}>FARE / PERSON</div>
                  <div className="fw-semibold text-accent">£{farePerPerson}</div>
                </div>
              </div>
            </div>

            {/* Interactive Passenger Controls */}
            <form onSubmit={handleManualPredict} className="deck-panel p-3 p-sm-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h5 fw-bold mb-0 font-display">Adjust Passenger Profile</h2>
                <span className="font-mono muted-ink" style={{ fontSize: '0.68rem' }}>
                  {liveMode ? 'AUTO-SYNC ON' : 'MANUAL MODE'}
                </span>
              </div>

              <div className="row g-4">
                {/* Ticket Class Segmented Selector */}
                <div className="col-sm-7">
                  <label className="font-mono muted-ink text-uppercase d-block mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                    Ticket Class
                  </label>
                  <div className="seg-group" role="group" aria-label="Ticket class">
                    {[
                      { val: 1, label: '1st' },
                      { val: 2, label: '2nd' },
                      { val: 3, label: '3rd' },
                    ].map((cls) => (
                      <button
                        key={cls.val}
                        type="button"
                        onClick={() => updateField('pclass', cls.val)}
                        className={`seg-btn ${Number(form.pclass) === cls.val ? 'is-active' : ''}`}
                      >
                        {cls.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sex Segmented Selector */}
                <div className="col-sm-5">
                  <label className="font-mono muted-ink text-uppercase d-block mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                    Sex
                  </label>
                  <div className="seg-group" role="group" aria-label="Sex">
                    {[
                      { val: 'female', label: 'Female' },
                      { val: 'male', label: 'Male' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => updateField('sex', opt.val)}
                        className={`seg-btn ${form.sex === opt.val ? 'is-active' : ''}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Age Slider */}
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <label htmlFor="age" className="font-mono muted-ink text-uppercase mb-0" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                      Age &middot; <span className="text-accent">{getAgeTag(form.age)}</span>
                    </label>
                    <span className="badge rounded-pill font-mono accent-pill px-2 py-1" style={{ fontSize: '0.76rem' }}>
                      {form.age} yrs
                    </span>
                  </div>
                  <input
                    id="age"
                    type="range"
                    className="nautical-range"
                    min="0"
                    max="100"
                    step="1"
                    value={form.age}
                    onChange={(e) => updateField('age', Number(e.target.value))}
                    style={{ background: getTrackBg(form.age, 0, 100) }}
                  />
                  <div className="d-flex justify-content-between font-mono muted-ink mt-1" style={{ fontSize: '0.65rem' }}>
                    <span>0</span>
                    <span>25</span>
                    <span>50</span>
                    <span>75</span>
                    <span>100</span>
                  </div>
                </div>

                {/* Fare Slider */}
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <label htmlFor="fare" className="font-mono muted-ink text-uppercase mb-0" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                      Ticket Fare (1912 £) &middot; <span className="text-accent">{getFareTag(form.fare)}</span>
                    </label>
                    <span className="badge rounded-pill font-mono accent-pill px-2 py-1" style={{ fontSize: '0.76rem' }}>
                      £{Number(form.fare).toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="fare"
                    type="range"
                    className="nautical-range"
                    min="0"
                    max="512"
                    step="0.5"
                    value={form.fare}
                    onChange={(e) => updateField('fare', Number(e.target.value))}
                    style={{ background: getTrackBg(form.fare, 0, 512) }}
                  />
                  <div className="d-flex justify-content-between font-mono muted-ink mt-1" style={{ fontSize: '0.65rem' }}>
                    <span>£0</span>
                    <span>£128</span>
                    <span>£256</span>
                    <span>£384</span>
                    <span>£512</span>
                  </div>
                </div>

                {/* Siblings / Spouses Stepper */}
                <div className="col-sm-6">
                  <label className="font-mono muted-ink text-uppercase d-block mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                    Siblings / Spouses
                  </label>
                  <div className="deck-inset p-2 d-flex align-items-center justify-content-between">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Decrease siblings or spouses"
                      disabled={Number(form.sibsp) <= 0}
                      onClick={() => updateField('sibsp', Math.max(0, Number(form.sibsp) - 1))}
                    >
                      &minus;
                    </button>
                    <span className="font-mono fw-bold fs-5">{form.sibsp}</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Increase siblings or spouses"
                      disabled={Number(form.sibsp) >= 20}
                      onClick={() => updateField('sibsp', Math.min(20, Number(form.sibsp) + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Parents / Children Stepper */}
                <div className="col-sm-6">
                  <label className="font-mono muted-ink text-uppercase d-block mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                    Parents / Children
                  </label>
                  <div className="deck-inset p-2 d-flex align-items-center justify-content-between">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Decrease parents or children"
                      disabled={Number(form.parch) <= 0}
                      onClick={() => updateField('parch', Math.max(0, Number(form.parch) - 1))}
                    >
                      &minus;
                    </button>
                    <span className="font-mono fw-bold fs-5">{form.parch}</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Increase parents or children"
                      disabled={Number(form.parch) >= 20}
                      onClick={() => updateField('parch', Math.min(20, Number(form.parch) + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Port of Embarkation Segmented Selector */}
                <div className="col-12">
                  <label className="font-mono muted-ink text-uppercase d-block mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.1em' }}>
                    Port of Embarkation
                  </label>
                  <div className="seg-group" role="group" aria-label="Port of embarkation">
                    {[
                      { val: 'C', label: 'Cherbourg (C)' },
                      { val: 'Q', label: 'Queenstown (Q)' },
                      { val: 'S', label: 'Southampton (S)' },
                    ].map((port) => (
                      <button
                        key={port.val}
                        type="button"
                        onClick={() => updateField('embarked', port.val)}
                        className={`seg-btn ${form.embarked === port.val ? 'is-active' : ''}`}
                      >
                        {port.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {!liveMode && (
                <button
                  type="submit"
                  className="btn btn-brass btn-lg w-100 rounded-3 mt-4"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status" />
                      Computing Prediction...
                    </>
                  ) : (
                    'Predict Survival'
                  )}
                </button>
              )}
            </form>
          </div>

          {/* Right Column: Sticky Telemetry Gauge & SHAP Breakdown */}
          <div className="col-lg-5">
            <div className="deck-panel p-3 p-sm-4 sticky-telemetry">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span className="font-mono text-accent fw-semibold text-uppercase" style={{ fontSize: '0.72rem', letterSpacing: '0.1em' }}>
                  Model Output
                </span>
                {loading && (
                  <span className="d-inline-flex align-items-center gap-1 font-mono muted-ink" style={{ fontSize: '0.7rem' }}>
                    <span className="spinner-border spinner-border-sm" style={{ width: '0.7rem', height: '0.7rem' }} />
                    Updating
                  </span>
                )}
              </div>

              {error && (
                <div className="alert alert-danger small rounded-3 py-2 mb-3" role="alert">
                  <strong>Signal Error:</strong> {error}
                </div>
              )}

              {/* Radial Survival Gauge */}
              <SurvivalGauge
                probability={result?.survival_probability}
                survived={result?.survived_prediction}
                baselineProb={baselineProb}
                deltaPp={deltaPp}
              />

              {/* Baseline Pin Bar */}
              <div className="deck-inset p-2 px-3 my-4 d-flex justify-content-between align-items-center gap-2">
                <span className="font-mono muted-ink" style={{ fontSize: '0.72rem' }}>
                  Baseline:{' '}
                  <strong style={{ color: 'var(--ink-primary)' }}>
                    {baselineProb !== null ? `${(baselineProb * 100).toFixed(1)}%` : '—'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={pinCurrentAsBaseline}
                  disabled={!result}
                  className="btn btn-sm p-0 border-0 bg-transparent font-mono fw-semibold text-accent"
                  style={{ fontSize: '0.72rem' }}
                >
                  ◉ Pin current
                </button>
              </div>

              {/* Diverging SHAP Bars */}
              {result ? (
                <ShapBars drivers={result.top_drivers} form={form} />
              ) : (
                <div className="text-center py-4 muted-ink small font-mono">
                  {liveMode
                    ? 'Waiting for initial inference...'
                    : 'Click Predict Survival to load SHAP drivers.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-3 mt-2" style={{ borderTop: '1px solid var(--border-soft)' }}>
        <div className="container d-flex flex-wrap justify-content-between align-items-center gap-2 font-mono muted-ink" style={{ maxWidth: '1180px', fontSize: '0.72rem' }}>
          <span>Scikit-Learn Pipeline &bull; shap.TreeExplainer &bull; FastAPI</span>
          <span>Live &ldquo;What-If&rdquo; Simulator</span>
        </div>
      </footer>
    </div>
  );
}

export default App;