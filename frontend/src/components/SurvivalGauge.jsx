function SurvivalGauge({ probability, survived, baselineProb, deltaPp }) {
  const radius = 108;
  const cx = 135;
  const cy = 136;
  const arcLen = Math.PI * radius;

  const hasResult = typeof probability === 'number';
  const clamped = hasResult ? Math.min(Math.max(probability, 0), 1) : 0;
  const dashOffset = arcLen * (1 - clamped);
  const pctDisplay = hasResult ? (clamped * 100).toFixed(1) : '--.-';

  const strokeColor = !hasResult
    ? 'var(--accent)'
    : survived === 1
    ? 'var(--survive)'
    : 'var(--risk)';

  const haloColor = !hasResult
    ? 'var(--aura-1)'
    : survived === 1
    ? 'var(--survive-glow)'
    : 'var(--risk-glow)';

  let baselineCoords = null;
  if (typeof baselineProb === 'number') {
    const bClamped = Math.min(Math.max(baselineProb, 0), 1);
    const theta = Math.PI * (1 - bClamped);
    baselineCoords = {
      x: cx + radius * Math.cos(theta),
      y: cy - radius * Math.sin(theta),
    };
  }

  return (
    <div className="text-center gauge-wrap py-2">
      <div className="gauge-halo" style={{ background: haloColor }} />

      <div className="position-relative mx-auto" style={{ maxWidth: '300px' }}>
        <svg
          viewBox="0 0 270 162"
          className="w-100 h-auto d-block"
          role="img"
          aria-label={`Estimated chance of survival: ${pctDisplay}%`}
        >
          {/* Thin hairline track */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="var(--track)"
            strokeWidth="6"
            strokeLinecap="round"
          />

          {/* 50% threshold tick */}
          <line
            x1={cx}
            y1={cy - radius - 9}
            x2={cx}
            y2={cy - radius + 9}
            stroke="var(--ink-tertiary)"
            strokeWidth="1.5"
          />
          <text
            x={cx}
            y={cy - radius - 15}
            textAnchor="middle"
            fill="var(--ink-tertiary)"
            fontSize="9"
            fontWeight="500"
            fontFamily="Plus Jakarta Sans, sans-serif"
            letterSpacing="0.08em"
          >
            50%
          </text>

          {/* Animated probability arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            style={{
              filter: `drop-shadow(0 0 8px ${haloColor})`,
              transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.3s ease',
            }}
          />

          {/* Pinned baseline marker */}
          {baselineCoords && (
            <circle
              cx={baselineCoords.x}
              cy={baselineCoords.y}
              r="5"
              fill="var(--bg-base)"
              stroke="var(--accent)"
              strokeWidth="2.5"
            >
              <title>Saved baseline: {(baselineProb * 100).toFixed(1)}%</title>
            </circle>
          )}

          {/* Scale endpoints */}
          <text
            x={cx - radius}
            y={cy + 18}
            textAnchor="middle"
            fill="var(--ink-tertiary)"
            fontSize="9"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            0%
          </text>
          <text
            x={cx + radius}
            y={cy + 18}
            textAnchor="middle"
            fill="var(--ink-tertiary)"
            fontSize="9"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            100%
          </text>

          {/* Large sharp numeric readout */}
          <text
            x={cx}
            y={cy - 20}
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="44"
            fontWeight="300"
            fontFamily="Plus Jakarta Sans, sans-serif"
            style={{ letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}
          >
            {pctDisplay}%
          </text>
          <text
            x={cx}
            y={cy + 1}
            textAnchor="middle"
            fill="var(--ink-tertiary)"
            fontSize="9.5"
            fontWeight="600"
            fontFamily="Plus Jakarta Sans, sans-serif"
            letterSpacing="0.14em"
          >
            CHANCE OF SURVIVAL
          </text>
        </svg>
      </div>

      {/* Verdict & Baseline Shift */}
      <div className="d-flex flex-wrap justify-content-center align-items-center gap-2 mt-2 position-relative">
        {hasResult ? (
          <span
            className={`badge rounded-pill px-3 py-2 fw-medium ${
              survived === 1 ? 'verdict-chip-survive' : 'verdict-chip-risk'
            }`}
            style={{ fontSize: '0.76rem', letterSpacing: '0.02em' }}
          >
            {survived === 1 ? 'Likely survived' : 'Unlikely to survive'}
          </span>
        ) : (
          <span
            className="badge rounded-pill px-3 py-2 fw-medium verdict-chip-neutral"
            style={{ fontSize: '0.76rem' }}
          >
            Waiting for estimate
          </span>
        )}

        {hasResult && deltaPp !== null && deltaPp !== 0 && (
          <span
            className={`badge rounded-pill px-3 py-2 fw-medium tabular ${
              deltaPp > 0 ? 'verdict-chip-survive' : 'verdict-chip-risk'
            }`}
            style={{ fontSize: '0.76rem' }}
          >
            {deltaPp > 0 ? `+${deltaPp}` : deltaPp} pp
          </span>
        )}
      </div>
    </div>
  );
}

export default SurvivalGauge;