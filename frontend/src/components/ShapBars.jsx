const PORT_NAMES = {
  C: 'Cherbourg',
  Q: 'Queenstown',
  S: 'Southampton',
};

function formatFeatureName(rawFeature, form) {
  const cleaned = String(rawFeature).replace(/^(num|cat)__/, '');

  if (cleaned === 'sex_female') return 'Female passenger';
  if (cleaned === 'sex_male') return 'Male passenger';
  if (cleaned === 'pclass') return `Class ${form.pclass} ticket`;
  if (cleaned.startsWith('pclass_')) {
    return `Class ${cleaned.replace('pclass_', '')} ticket`;
  }
  if (cleaned.startsWith('embarked_')) {
    const code = cleaned.replace('embarked_', '');
    return `Boarded at ${PORT_NAMES[code] || code}`;
  }
  if (cleaned === 'age') return `Age (${form.age} yrs)`;
  if (cleaned === 'fare') return `Fare (£${Number(form.fare).toFixed(0)})`;
  if (cleaned === 'fare_per_person') {
    const familySize = Number(form.sibsp) + Number(form.parch) + 1;
    return `Fare per person (£${(Number(form.fare) / familySize).toFixed(2)})`;
  }
  if (cleaned === 'family_size') {
    const familySize = Number(form.sibsp) + Number(form.parch) + 1;
    return `Party size (${familySize})`;
  }
  if (cleaned === 'is_alone') {
    const isAlone = Number(form.sibsp) + Number(form.parch) === 0;
    return isAlone ? 'Traveling solo' : 'Traveling with family';
  }
  if (cleaned === 'sibsp') return `Siblings / spouses (${form.sibsp})`;
  if (cleaned === 'parch') return `Parents / children (${form.parch})`;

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
        <span className="control-label">Key Influencing Factors</span>
        <span className="ink-faint" style={{ fontSize: '0.72rem' }}>
          Lower &middot; Higher odds
        </span>
      </div>

      <div className="d-flex flex-column gap-4">
        {drivers.map((driver) => {
          const isPositive = driver.impact >= 0;
          const pctPoints = (driver.impact * 100).toFixed(1);
          const barWidth = Math.min((Math.abs(driver.impact) / maxAbs) * 100, 100);
          const label = formatFeatureName(driver.feature, form);

          return (
            <div key={driver.feature}>
              <div className="d-flex justify-content-between align-items-baseline gap-2 mb-2">
                <span style={{ fontSize: '0.88rem', fontWeight: 500, letterSpacing: '-0.01em' }}>
                  {label}
                </span>
                <span
                  className={`tabular fw-semibold ${isPositive ? 'ink-survive' : 'ink-risk'}`}
                  style={{ fontSize: '0.82rem' }}
                >
                  {isPositive ? `+${pctPoints}` : pctPoints} pp
                </span>
              </div>

              {/* Ultra-thin diverging track directly on canvas */}
              <div
                className="d-flex align-items-center rounded-pill overflow-hidden"
                style={{ height: '4px', backgroundColor: 'var(--track)' }}
              >
                <div className="w-50 h-100 d-flex justify-content-end">
                  {!isPositive && (
                    <div
                      className="h-100"
                      style={{
                        width: `${barWidth}%`,
                        background: 'var(--risk)',
                        borderRadius: '999px 0 0 999px',
                        boxShadow: '0 0 10px var(--risk-glow)',
                        transition: 'width 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  )}
                </div>

                <div
                  className="flex-shrink-0"
                  style={{
                    width: '1.5px',
                    height: '100%',
                    backgroundColor: 'var(--ink-secondary)',
                    opacity: 0.5,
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
                        boxShadow: '0 0 10px var(--survive-glow)',
                        transition: 'width 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="ink-faint mt-4 mb-0" style={{ fontSize: '0.76rem', lineHeight: 1.55 }}>
        Contributions are shown in percentage points relative to the overall average passenger.
      </p>
    </div>
  );
}

export default ShapBars;