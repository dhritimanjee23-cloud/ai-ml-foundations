import { useState, useEffect, useCallback, useRef } from 'react';
import { DEFAULT_PASSENGER, PRESET_SCENARIOS } from './presets';
import ShapBars from './components/ShapBars';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEBOUNCE_MS = 250; // Bump to 400–500 if your Day 10 latency was >200 ms

function App() {
  const [form, setForm] = useState(DEFAULT_PASSENGER);
  const [activePreset, setActivePreset] = useState('first-class-woman');
  const [liveMode, setLiveMode] = useState(true);

  const [apiStatus, setApiStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [result, setResult] = useState(null);
  const [baselineProb, setBaselineProb] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Set true on initial load or preset click so the next response becomes the baseline
  const shouldSetBaselineRef = useRef(true);

  // Derived features (mirrors main.py server-side engineering)
  const familySize = Number(form.sibsp) + Number(form.parch) + 1;
  const farePerPerson = (Number(form.fare) / familySize).toFixed(2);

  // Check backend /health once on mount
  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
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
  }, []);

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

    // Guard against invalid intermediate values while typing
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
          ? `Could not reach backend at ${API_BASE_URL}. Make sure uvicorn main:app --reload is running.`
          : err.message
      );
      setApiStatus('offline');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Debounced auto-prediction whenever Live "What-If" Mode is enabled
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

  const probabilityPct = result ? Math.round(result.survival_probability * 1000) / 10 : null;
  const deltaPp =
    result && baselineProb !== null
      ? Math.round((result.survival_probability - baselineProb) * 1000) / 10
      : null;

  return (
    <div className="min-vh-100 bg-light py-4">
      <div className="container" style={{ maxWidth: '1020px' }}>
        {/* Header + Status Pill */}
        <header className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4 pb-3 border-bottom">
          <div>
            <h1 className="h3 fw-bold mb-1">Titanic Survival Predictor</h1>
            <p className="text-secondary small mb-0">
              Live &ldquo;What-If&rdquo; Simulator &bull; FastAPI + Scikit-Learn + Per-Prediction SHAP
            </p>
          </div>

          <div className="d-flex align-items-center gap-3">
            {/* Live What-If Toggle */}
            <div className="form-check form-switch mb-0 bg-white border rounded-pill px-3 py-1 ps-5 shadow-sm">
              <input
                className="form-check-input"
                type="checkbox"
                role="switch"
                id="liveModeSwitch"
                checked={liveMode}
                onChange={(e) => setLiveMode(e.target.checked)}
              />
              <label
                className="form-check-label small fw-semibold"
                htmlFor="liveModeSwitch"
              >
                Live What-If
              </label>
            </div>

            <span
              className={`badge rounded-pill px-3 py-2 ${
                apiStatus === 'online'
                  ? 'text-bg-success'
                  : apiStatus === 'offline'
                  ? 'text-bg-danger'
                  : 'text-bg-secondary'
              }`}
            >
              {apiStatus === 'online' && 'API Online'}
              {apiStatus === 'offline' && 'API Offline'}
              {apiStatus === 'checking' && 'Checking API...'}
            </span>
          </div>
        </header>

        {/* Preset Scenario Buttons */}
        <section className="mb-4">
          <div className="small fw-semibold text-secondary text-uppercase mb-2">
            Preset Scenarios <span className="fw-normal text-lowercase">(resets baseline)</span>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {PRESET_SCENARIOS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`btn btn-sm rounded-pill px-3 ${
                  activePreset === preset.id ? 'btn-dark' : 'btn-outline-secondary'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </section>

        <div className="row g-4">
          {/* Left Column: Passenger Input Form */}
          <div className="col-lg-7">
            <form onSubmit={handleManualPredict} className="card shadow-sm border-0 rounded-4 p-4">
              <h2 className="h5 fw-bold mb-3">Passenger Profile</h2>

              <div className="row g-3">
                {/* Ticket Class */}
                <div className="col-sm-6">
                  <label htmlFor="pclass" className="form-label fw-semibold small">
                    Ticket Class
                  </label>
                  <select
                    id="pclass"
                    className="form-select"
                    value={form.pclass}
                    onChange={(e) => updateField('pclass', Number(e.target.value))}
                  >
                    <option value={1}>1st Class (Upper)</option>
                    <option value={2}>2nd Class (Middle)</option>
                    <option value={3}>3rd Class (Lower)</option>
                  </select>
                </div>

                {/* Sex */}
                <div className="col-sm-6">
                  <label htmlFor="sex" className="form-label fw-semibold small">
                    Sex
                  </label>
                  <select
                    id="sex"
                    className="form-select"
                    value={form.sex}
                    onChange={(e) => updateField('sex', e.target.value)}
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </div>

                {/* Age Slider */}
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label htmlFor="age" className="form-label fw-semibold small mb-0">
                      Age (years)
                    </label>
                    <span className="badge text-bg-light border font-monospace">{form.age} yrs</span>
                  </div>
                  <input
                    id="age"
                    type="range"
                    className="form-range"
                    min="0"
                    max="100"
                    step="1"
                    value={form.age}
                    onChange={(e) => updateField('age', Number(e.target.value))}
                  />
                </div>

                {/* Fare Slider */}
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label htmlFor="fare" className="form-label fw-semibold small mb-0">
                      Ticket Fare (£)
                    </label>
                    <span className="badge text-bg-light border font-monospace">
                      £{Number(form.fare).toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="fare"
                    type="range"
                    className="form-range"
                    min="0"
                    max="512"
                    step="0.5"
                    value={form.fare}
                    onChange={(e) => updateField('fare', Number(e.target.value))}
                  />
                </div>

                {/* Siblings / Spouses */}
                <div className="col-sm-4">
                  <label htmlFor="sibsp" className="form-label fw-semibold small">
                    Siblings / Spouses
                  </label>
                  <input
                    id="sibsp"
                    type="number"
                    className="form-control"
                    min="0"
                    max="20"
                    value={form.sibsp}
                    onChange={(e) => updateField('sibsp', Number(e.target.value))}
                  />
                </div>

                {/* Parents / Children */}
                <div className="col-sm-4">
                  <label htmlFor="parch" className="form-label fw-semibold small">
                    Parents / Children
                  </label>
                  <input
                    id="parch"
                    type="number"
                    className="form-control"
                    min="0"
                    max="20"
                    value={form.parch}
                    onChange={(e) => updateField('parch', Number(e.target.value))}
                  />
                </div>

                {/* Port of Embarkation */}
                <div className="col-sm-4">
                  <label htmlFor="embarked" className="form-label fw-semibold small">
                    Embarked Port
                  </label>
                  <select
                    id="embarked"
                    className="form-select"
                    value={form.embarked}
                    onChange={(e) => updateField('embarked', e.target.value)}
                  >
                    <option value="C">Cherbourg (C)</option>
                    <option value="Q">Queenstown (Q)</option>
                    <option value="S">Southampton (S)</option>
                  </select>
                </div>
              </div>

              {/* Derived Engineered Features Preview */}
              <div className="mt-3 p-2 px-3 rounded-3 bg-light border d-flex flex-wrap gap-3 small text-secondary">
                <span>
                  <strong className="text-dark">Family Size:</strong> {familySize}
                  {familySize === 1 ? ' (Solo)' : ''}
                </span>
                <span>
                  <strong className="text-dark">Fare / Person:</strong> £{farePerPerson}
                </span>
              </div>

              {/* Show manual Predict button prominently when Live Mode is OFF */}
              {!liveMode && (
                <button
                  type="submit"
                  className="btn btn-dark btn-lg w-100 rounded-3 mt-4 fw-semibold"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status" />
                      Predicting...
                    </>
                  ) : (
                    'Predict Survival'
                  )}
                </button>
              )}

              {liveMode && (
                <p className="text-secondary small text-center mt-3 mb-0">
                  Drag any slider or change a dropdown to update predictions automatically.
                </p>
              )}
            </form>
          </div>

          {/* Right Column: Live Prediction & SHAP Visuals */}
          <div className="col-lg-5">
            <div className="card shadow-sm border-0 rounded-4 p-4 h-100">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h5 fw-bold mb-0">Prediction Result</h2>
                {loading && (
                  <span className="badge text-bg-light border text-secondary d-inline-flex align-items-center gap-1">
                    <span className="spinner-border spinner-border-sm" style={{ width: '0.7rem', height: '0.7rem' }} />
                    Updating...
                  </span>
                )}
              </div>

              {error && (
                <div className="alert alert-danger small rounded-3" role="alert">
                  <strong>Error:</strong> {error}
                </div>
              )}

              {!result && !error && (
                <div className="text-secondary small my-auto text-center py-5">
                  {liveMode
                    ? 'Fetching initial prediction...'
                    : 'Toggle Live What-If ON or click Predict Survival to query your model.'}
                </div>
              )}

              {result && (
                <div>
                  {/* Verdict + Probability Progress Bar */}
                  <div
                    className={`p-3 rounded-3 mb-4 border ${
                      result.survived_prediction === 1
                        ? 'bg-success-subtle border-success-subtle'
                        : 'bg-danger-subtle border-danger-subtle'
                    }`}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small text-uppercase fw-semibold text-secondary">
                        Model Verdict
                      </span>

                      {deltaPp !== null && deltaPp !== 0 && (
                        <span
                          className={`badge rounded-pill font-monospace ${
                            deltaPp > 0 ? 'text-bg-success' : 'text-bg-danger'
                          }`}
                        >
                          {deltaPp > 0 ? `↑ +${deltaPp}` : `↓ ${deltaPp}`} pp vs baseline
                        </span>
                      )}
                    </div>

                    <div className="h4 fw-bold mb-2">
                      {result.survived_prediction === 1
                        ? 'Likely Survived'
                        : 'Likely Did Not Survive'}
                    </div>

                    <div className="d-flex justify-content-between align-items-baseline small mb-1">
                      <span className="fw-semibold">Survival Probability</span>
                      <span className="fs-5 fw-bold font-monospace">{probabilityPct}%</span>
                    </div>

                    {/* Progress bar with subtle 50% threshold line */}
                    <div className="position-relative">
                      <div className="progress bg-white border" style={{ height: '16px' }}>
                        <div
                          className={`progress-bar ${
                            result.survived_prediction === 1 ? 'bg-success' : 'bg-danger'
                          }`}
                          role="progressbar"
                          style={{
                            width: `${probabilityPct}%`,
                            transition: 'width 0.3s ease',
                          }}
                          aria-valuenow={probabilityPct}
                          aria-valuemin="0"
                          aria-valuemax="100"
                        />
                      </div>
                      <div
                        className="position-absolute top-0 bottom-0 bg-dark"
                        style={{ left: '50%', width: '2px', opacity: 0.35 }}
                        title="50% decision threshold"
                      />
                    </div>

                    <div className="d-flex justify-content-between align-items-center mt-2">
                      <span className="text-secondary" style={{ fontSize: '0.72rem' }}>
                        Baseline: {baselineProb !== null ? `${(baselineProb * 100).toFixed(1)}%` : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={pinCurrentAsBaseline}
                        className="btn btn-sm btn-link p-0 text-decoration-none fw-semibold"
                        style={{ fontSize: '0.75rem' }}
                      >
                        Pin current as baseline
                      </button>
                    </div>
                  </div>

                  {/* Visual Diverging SHAP Bars */}
                  <ShapBars drivers={result.top_drivers} form={form} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;