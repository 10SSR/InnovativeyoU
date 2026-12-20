export function IuCoreRing({
  size = 200,
  working = false,
  compact = false,
}: {
  size?: number;
  working?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${
        working ? "ws-core-pulse" : ""
      }`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 220 220"
        width={size}
        height={size}
        aria-hidden="true"
        className="overflow-visible"
      >
        <defs>
          <radialGradient id="iu-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(232,176,74,0.22)" />
            <stop offset="68%" stopColor="rgba(232,176,74,0.05)" />
            <stop offset="100%" stopColor="rgba(232,176,74,0)" />
          </radialGradient>
        </defs>

        <circle cx="110" cy="110" r="104" fill="url(#iu-core-glow)" />

        {/* Outer segmented arc */}
        <g className="ws-core-orbit">
          <circle
            cx="110"
            cy="110"
            r="96"
            fill="none"
            stroke="rgba(232,176,74,0.45)"
            strokeWidth="1.5"
            strokeDasharray="64 20 28 20 92 24"
          />
        </g>

        {/* Middle concentric arc */}
        <circle
          cx="110"
          cy="110"
          r="78"
          fill="none"
          stroke="rgba(201,138,43,0.65)"
          strokeWidth="2"
          strokeDasharray="110 34 65 34"
          strokeLinecap="round"
        />

        {/* Inner precision ring */}
        <circle
          cx="110"
          cy="110"
          r="60"
          fill="rgba(14,16,20,0.75)"
          stroke="rgba(232,176,74,0.7)"
          strokeWidth="1.25"
        />

        {/* Cardinal ticks */}
        {!compact && (
          <g stroke="rgba(232,176,74,0.7)" strokeWidth="1.5">
            <line x1="110" y1="6" x2="110" y2="16" />
            <line x1="110" y1="204" x2="110" y2="214" />
            <line x1="6" y1="110" x2="16" y2="110" />
            <line x1="204" y1="110" x2="214" y2="110" />
          </g>
        )}

        {/* IU Monogram in centre */}
        <g fill="none" stroke="#e8b04a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="92" y1="92" x2="92" y2="128" />
          <path d="M106 92 V116 C106 123 111 128 118 128 C125 128 130 123 130 116 V92" />
        </g>
      </svg>
    </div>
  );
}
