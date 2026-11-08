import { memo } from "react";

interface TransformLoaderProps {
  progress?: number | null;
  className?: string;
}

const TOTAL_CIRCUMFERENCE = 427.26;

export const TransformLoader = memo(function TransformLoader({
  progress = 0,
  className = "h-24 w-24 select-none sm:h-28 sm:w-28",
}: TransformLoaderProps) {
  const pct = Math.min(100, Math.max(0, Math.round(progress ?? 0)));
  const strokeDashoffset = TOTAL_CIRCUMFERENCE * (1 - pct / 100);
  const playheadAngle = (pct / 100) * 360;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 240"
      className={className}
      shapeRendering="geometricPrecision"
      role="img"
      aria-label={`Self-healing stream progress ${pct}%`}
    >
      <defs>
        <linearGradient id="smoothArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>

      <style>{`
        .fused-silk-ring {
          stroke-dasharray: ${TOTAL_CIRCUMFERENCE};
          transition: stroke-dashoffset 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .playhead-tip-group {
          transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .inner-guide-ring {
          transform-origin: 120px 120px;
          animation: innerSpin 4s linear infinite reverse;
        }
        @keyframes innerSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* Subtle Inner Counter-Rotating Ring */}
      <circle
        className="inner-guide-ring"
        cx="120"
        cy="120"
        r="46"
        fill="none"
        stroke="#38bdf8"
        strokeWidth="1.2"
        strokeOpacity="0.28"
        strokeDasharray="8 12"
      />

      {/* Stationary Grey Background Track Circle */}
      <circle
        cx="120"
        cy="120"
        r="68"
        fill="none"
        stroke="#334155"
        strokeWidth="7.5"
        strokeOpacity="0.72"
      />
      <circle
        cx="120"
        cy="120"
        r="68"
        fill="none"
        stroke="#94a3b8"
        strokeWidth="1.5"
        strokeOpacity="0.3"
        strokeDasharray="5 7"
      />

      {/* Stationary Percentage-Controlled Healed Blue Ring Arc */}
      <circle
        className="fused-silk-ring"
        cx="120"
        cy="120"
        r="68"
        fill="none"
        stroke="url(#smoothArcGrad)"
        strokeWidth="7.5"
        strokeLinecap="round"
        transform="rotate(-90 120 120)"
        style={{ strokeDashoffset }}
      />

      {/* Glowing Playhead Knob Positioned at the Leading Tip of the Healed Arc */}
      <g
        className="playhead-tip-group"
        transform={`translate(120, 120) rotate(${playheadAngle})`}
      >
        <circle
          cx="0"
          cy="-68"
          r="6"
          fill="#e0f2fe"
          stroke="#0284c7"
          strokeWidth="2.2"
        />
      </g>

      {/* Center Percentage Readout & Inner HUD Ring */}
      <g className="center-pct-hud">
        <circle
          cx="120"
          cy="120"
          r="38"
          fill="#0b1120"
          fillOpacity="0.78"
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeOpacity="0.32"
        />
        <circle
          cx="120"
          cy="120"
          r="33"
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="0.75"
          strokeOpacity="0.22"
          strokeDasharray="3 4"
        />
        <text
          x="120"
          y="120"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#f8fafc"
          fontFamily="Inter, system-ui, -apple-system, sans-serif"
          fontWeight="700"
          fontSize="21"
          letterSpacing="-0.02em"
        >
          <tspan className="pct-value-tspan">{pct}</tspan>
          <tspan fontSize="13" fontWeight="600" fill="#38bdf8">
            %
          </tspan>
        </text>
      </g>
    </svg>
  );
});
