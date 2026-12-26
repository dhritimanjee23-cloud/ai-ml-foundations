function SurvivalGauge({ probability, survived, baselineProb, deltaPp }) {
  const radius = 98;
  const cx = 130;
  const cy = 128;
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

  // Compute baseline marker dot along the semicircle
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
    <div className="text-center">
      <div className="position-relative mx-auto" style={{ maxWidth: '280px' }}>
        <svg
          viewBox="0 0 260 148"
          className="w-100 h-auto d-block"
          role="img"
          aria-label={`Survival probability gauge: ${pctDisplay}%`}
        >
          {/* Background track */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="var(--track-bg)"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* 50% decision threshold notch */}
          <line
            x1={cx}
            y1={cy - radius - 11}
            x2={cx}
            y2={cy - radius + 11}
            stroke="var(--ink-secondary)"
            strokeWidth="2"
            strokeDasharray="3 2"
            opacity="0.7"
          />
          <text
            x={cx}
            y={cy - radius - 16}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.06em"
          >
            50% CUTOFF
          </text>

          {/* Animated active arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke-dashoffset 0.45s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.25s ease',
            }}
          />

          {/* Baseline marker dot */}
          {baselineCoords && (
            <g>
              <circle
                cx={baselineCoords.x}
                cy={baselineCoords.y}
                r="6"
                fill="var(--bg-canvas)"
                stroke="var(--accent)"
                strokeWidth="3"
              >
                <title>Baseline: {(baselineProb * 100).toFixed(1)}%</title>
              </circle>
            </g>
          )}

          {/* Scale endpoints */}
          <text
            x={cx - radius}
            y={cy + 16}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            0%
          </text>
          <text
            x={cx + radius}
            y={cy + 16}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            100%
          </text>

          {/* Center percentage readout */}
          <text
            x={cx}
            y={cy - 18}
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="36"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {pctDisplay}%
          </text>
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.12em"
          >
            SURVIVAL ODDS
          </text>
        </svg>
      </div>

      {/* Verdict & Baseline Delta Pills */}
      <div className="d-flex flex-wrap justify-content-center align-items-center gap-2 mt-2">
        {hasResult ? (
          <span
            className={`badge rounded-pill px-3 py-2 font-mono fw-semibold ${
              survived === 1 ? 'verdict-pill-survive' : 'verdict-pill-risk'
            }`}
            style={{ fontSize: '0.74rem', letterSpacing: '0.06em' }}
          >
            {survived === 1 ? 'LIKELY SURVIVED' : 'LIKELY PERISHED'}
          </span>
        ) : (
          <span
            className="badge rounded-pill px-3 py-2 font-mono accent-pill"
            style={{ fontSize: '0.74rem' }}
          >
            AWAITING SIGNAL
          </span>
        )}

        {hasResult && deltaPp !== null && deltaPp !== 0 && (
          <span
            className={`badge rounded-pill px-3 py-2 font-mono ${
              deltaPp > 0 ? 'verdict-pill-survive' : 'verdict-pill-risk'
            }`}
            style={{ fontSize: '0.74rem' }}
          >
            {deltaPp > 0 ? `↑ +${deltaPp}` : `↓ ${deltaPp}`} pp
          </span>
        )}
      </div>
    </div>
  );
}

export default SurvivalGauge;