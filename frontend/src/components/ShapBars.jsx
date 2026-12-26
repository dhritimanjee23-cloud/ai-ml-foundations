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

  return cleaned
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function ShapBars({ drivers, form }) {
  if (!drivers || drivers.length === 0) return null;

  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.impact)), 0.01);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span
          className="font-mono fw-semibold text-accent text-uppercase"
          style={{ fontSize: '0.72rem', letterSpacing: '0.1em' }}
        >
          Top 3 SHAP Drivers
        </span>
        <span className="font-mono muted-ink" style={{ fontSize: '0.68rem' }}>
          ← Risk &nbsp;|&nbsp; Safety →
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
              <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                <span className="small fw-semibold">{label}</span>
                <span
                  className={`font-mono small fw-bold ${
                    isPositive ? 'text-survive' : 'text-risk'
                  }`}
                >
                  {isPositive ? `+${pctPoints}` : pctPoints} pp
                </span>
              </div>

              {/* Center-zero diverging track */}
              <div
                className="d-flex align-items-center rounded-pill overflow-hidden"
                style={{ height: '10px', backgroundColor: 'var(--track-bg)' }}
              >
                <div className="w-50 h-100 d-flex justify-content-end">
                  {!isPositive && (
                    <div
                      className="h-100"
                      style={{
                        width: `${barWidth}%`,
                        background: 'var(--risk)',
                        borderRadius: '999px 0 0 999px',
                        boxShadow: '0 0 12px rgba(242, 109, 109, 0.35)',
                        transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  )}
                </div>

                <div
                  className="flex-shrink-0"
                  style={{
                    width: '2px',
                    height: '100%',
                    backgroundColor: 'var(--ink-secondary)',
                    opacity: 0.55,
                  }}
                />

                <div className="w-50 h-100 d-flex justify-content-start">
                  {isPositive && (
                    <div
                      className="h-100"
                      style={{
                        width: `${barWidth}%`,
                        background: 'var(--survive)',
                        borderRadius: '0 999px 999px 0',
                        boxShadow: '0 0 12px rgba(45, 212, 167, 0.35)',
                        transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="muted-ink mt-3 mb-0" style={{ fontSize: '0.73rem' }}>
        Shown in <strong>percentage points (pp)</strong>—exact push up or down from the model&apos;s baseline expectation.
      </p>
    </div>
  );
}

export default ShapBars;