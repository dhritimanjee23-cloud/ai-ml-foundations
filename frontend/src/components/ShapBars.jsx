const PORT_NAMES = {
  C: 'Cherbourg',
  Q: 'Queenstown',
  S: 'Southampton',
};

function formatFeatureName(rawFeature, form) {
  const cleaned = String(rawFeature).replace(/^(num|cat)__/, '');

  if (cleaned === 'sex_female') return 'Sex: Female';
  if (cleaned === 'sex_male') return 'Sex: Male';
  if (cleaned === 'pclass') return `Ticket Class: ${form.pclass}`;
  if (cleaned.startsWith('pclass_')) {
    return `Ticket Class: ${cleaned.replace('pclass_', '')}`;
  }
  if (cleaned.startsWith('embarked_')) {
    const code = cleaned.replace('embarked_', '');
    return `Embarked: ${PORT_NAMES[code] || code}`;
  }
  if (cleaned === 'age') return `Age (${form.age} yrs)`;
  if (cleaned === 'fare') return `Ticket Fare (£${Number(form.fare).toFixed(0)})`;
  if (cleaned === 'fare_per_person') {
    const familySize = Number(form.sibsp) + Number(form.parch) + 1;
    return `Fare / Person (£${(Number(form.fare) / familySize).toFixed(2)})`;
  }
  if (cleaned === 'family_size') {
    const familySize = Number(form.sibsp) + Number(form.parch) + 1;
    return `Family Size (${familySize})`;
  }
  if (cleaned === 'is_alone') {
    const isAlone = Number(form.sibsp) + Number(form.parch) === 0;
    return isAlone ? 'Traveling Solo' : 'Traveling w/ Family';
  }
  if (cleaned === 'sibsp') return `Siblings / Spouses (${form.sibsp})`;
  if (cleaned === 'parch') return `Parents / Children (${form.parch})`;

  // Fallback for any unexpected transformer output
  return cleaned
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function ShapBars({ drivers, form }) {
  if (!drivers || drivers.length === 0) return null;

  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.impact)), 0.01);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h3 className="h6 fw-bold text-secondary text-uppercase mb-0">
          Top 3 SHAP Drivers
        </h3>
        <span className="small text-secondary" style={{ fontSize: '0.72rem' }}>
          ← Hurts odds &nbsp;|&nbsp; Helps odds →
        </span>
      </div>

      <div className="d-flex flex-column gap-3">
        {drivers.map((driver) => {
          const isPositive = driver.impact >= 0;
          const pctPoints = (driver.impact * 100).toFixed(1);
          const barWidth = Math.min((Math.abs(driver.impact) / maxAbs) * 100, 100);
          const label = formatFeatureName(driver.feature, form);

          return (
            <div key={driver.feature}>
              {/* Feature label + signed shift */}
              <div className="d-flex justify-content-between align-items-center small mb-1">
                <span className="fw-semibold text-dark">{label}</span>
                <span
                  className={`badge rounded-pill font-monospace ${
                    isPositive ? 'text-bg-success' : 'text-bg-danger'
                  }`}
                >
                  {isPositive ? `+${pctPoints}` : pctPoints} pp
                </span>
              </div>

              {/* Center-zero diverging bar */}
              <div className="d-flex align-items-center bg-light border rounded-pill overflow-hidden" style={{ height: '14px' }}>
                {/* Negative side (grows left from center) */}
                <div className="w-50 h-100 d-flex justify-content-end pe-0">
                  {!isPositive && (
                    <div
                      className="bg-danger h-100"
                      style={{
                        width: `${barWidth}%`,
                        transition: 'width 0.3s ease',
                        borderRadius: '999px 0 0 999px',
                      }}
                      title={`${pctPoints} percentage points`}
                    />
                  )}
                </div>

                {/* Zero center line */}
                <div
                  className="bg-secondary flex-shrink-0"
                  style={{ width: '2px', height: '100%', opacity: 0.45 }}
                />

                {/* Positive side (grows right from center) */}
                <div className="w-50 h-100 d-flex justify-content-start ps-0">
                  {isPositive && (
                    <div
                      className="bg-success h-100"
                      style={{
                        width: `${barWidth}%`,
                        transition: 'width 0.3s ease',
                        borderRadius: '0 999px 999px 0',
                      }}
                      title={`+${pctPoints} percentage points`}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-secondary mt-3 mb-0" style={{ fontSize: '0.75rem' }}>
        Values are shown in <strong>percentage points (pp)</strong>—how much each feature pushed the predicted survival probability up or down.
      </p>
    </div>
  );
}

export default ShapBars;