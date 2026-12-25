import { useState, useEffect } from 'react';
import { DEFAULT_PASSENGER, PRESET_SCENARIOS } from './presets';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

function App() {
  const [form, setForm] = useState(DEFAULT_PASSENGER);
  const [activePreset, setActivePreset] = useState('first-class-woman');

  const [apiStatus, setApiStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Derived features (mirrors what main.py computes server-side)
  const familySize = form.sibsp + form.parch + 1;
  const farePerPerson = (form.fare / familySize).toFixed(2);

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

  const updateField = (field, value) => {
    setActivePreset(null);
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setForm({ ...preset.data });
    setError(null);
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      pclass: Number(form.pclass),
      sex: form.sex,
      age: Number(form.age),
      sibsp: Number(form.sibsp),
      parch: Number(form.parch),
      fare: Number(form.fare),
      embarked: form.embarked,
    };

    try {
      const res = await fetch(`${API_BASE_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const errBody = await res.json();
          if (errBody.detail) {
            msg = typeof errBody.detail === 'string'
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
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? `Could not reach backend at ${API_BASE_URL}. Make sure uvicorn main:app --reload is running.`
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  const probabilityPct = result ? Math.round(result.survival_probability * 1000) / 10 : null;

  return (
    <div className="min-vh-100 bg-light py-4">
      <div className="container" style={{ maxWidth: '980px' }}>
        {/* Header + Backend Status Pill */}
        <header className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4 pb-3 border-bottom">
          <div>
            <h1 className="h3 fw-bold mb-1">Titanic Survival Predictor</h1>
            <p className="text-secondary small mb-0">
              FastAPI + Scikit-Learn Pipeline + Per-Prediction SHAP Explanations
            </p>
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
        </header>

        {/* Preset Scenario Buttons */}
        <section className="mb-4">
          <div className="small fw-semibold text-secondary text-uppercase mb-2">
            Preset Scenarios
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
            <form onSubmit={handlePredict} className="card shadow-sm border-0 rounded-4 p-4">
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
                    <span className="badge text-bg-light border">{form.age} yrs</span>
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

                {/* Fare Slider + Number Input */}
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label htmlFor="fare" className="form-label fw-semibold small mb-0">
                      Ticket Fare (£)
                    </label>
                    <span className="badge text-bg-light border">£{Number(form.fare).toFixed(2)}</span>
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
            </form>
          </div>

          {/* Right Column: Prediction Output */}
          <div className="col-lg-5">
            <div className="card shadow-sm border-0 rounded-4 p-4 h-100">
              <h2 className="h5 fw-bold mb-3">Prediction Result</h2>

              {error && (
                <div className="alert alert-danger small rounded-3" role="alert">
                  <strong>Error:</strong> {error}
                </div>
              )}

              {!result && !error && (
                <div className="text-secondary small my-auto text-center py-5">
                  Adjust passenger details or pick a preset, then click <strong>Predict Survival</strong> to query your FastAPI model.
                </div>
              )}

              {result && (
                <div>
                  <div
                    className={`p-3 rounded-3 mb-3 border ${
                      result.survived_prediction === 1
                        ? 'bg-success-subtle border-success-subtle'
                        : 'bg-danger-subtle border-danger-subtle'
                    }`}
                  >
                    <div className="small text-uppercase fw-semibold text-secondary mb-1">
                      Model Verdict
                    </div>
                    <div className="h4 fw-bold mb-1">
                      {result.survived_prediction === 1
                        ? 'Likely Survived'
                        : 'Likely Did Not Survive'}
                    </div>
                    <div className="fs-5 fw-semibold">
                      Survival Probability: {probabilityPct}%
                    </div>
                  </div>

                  {/* Plain Top 3 SHAP Drivers (upgraded to visual bars on Day 12) */}
                  <h3 className="h6 fw-bold text-secondary text-uppercase mb-2">
                    Top 3 SHAP Drivers
                  </h3>
                  <ul className="list-group list-group-flush">
                    {result.top_drivers.map((driver) => {
                      const isPositive = driver.direction === 'increases_survival';
                      return (
                        <li
                          key={driver.feature}
                          className="list-group-item px-0 d-flex justify-content-between align-items-center small"
                        >
                          <span className="font-monospace">{driver.feature}</span>
                          <span
                            className={`badge rounded-pill ${
                              isPositive ? 'text-bg-success' : 'text-bg-danger'
                            }`}
                          >
                            {driver.impact > 0 ? `+${driver.impact}` : driver.impact}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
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