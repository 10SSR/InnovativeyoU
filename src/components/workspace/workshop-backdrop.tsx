export function WorkshopBackdrop() {
  return (
    <div className="ws-backdrop" aria-hidden="true">
      {/* Procedural maker lab silhouette: shelves, workbench, robot arm, drone, 3D printer */}
      <svg
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-[72vh] w-full opacity-25"
      >
        <defs>
          <linearGradient id="ws-sil-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(232,176,74,0.16)" />
            <stop offset="100%" stopColor="rgba(14,16,20,0.9)" />
          </linearGradient>
        </defs>

        {/* Floating holographic rings */}
        <ellipse
          cx="720"
          cy="250"
          rx="320"
          ry="72"
          fill="none"
          stroke="rgba(232,176,74,0.18)"
          strokeWidth="1"
          strokeDasharray="12 10"
        />
        <ellipse
          cx="720"
          cy="250"
          rx="230"
          ry="48"
          fill="none"
          stroke="rgba(232,176,74,0.12)"
          strokeWidth="1"
        />

        {/* Left storage shelves */}
        <g stroke="rgba(232,176,74,0.22)" strokeWidth="1.2" fill="rgba(14,16,20,0.6)">
          <rect x="64" y="250" width="210" height="310" rx="2" fill="none" />
          <line x1="64" y1="325" x2="274" y2="325" />
          <line x1="64" y1="405" x2="274" y2="405" />
          <line x1="64" y1="485" x2="274" y2="485" />
          {/* Component bins */}
          <rect x="82" y="285" width="48" height="38" />
          <rect x="142" y="285" width="48" height="38" />
          <rect x="202" y="285" width="52" height="38" />
          <rect x="82" y="362" width="76" height="41" />
          <rect x="172" y="362" width="82" height="41" />
        </g>

        {/* Centre workbench */}
        <g stroke="rgba(232,176,74,0.26)" strokeWidth="1.5" fill="url(#ws-sil-grad)">
          <rect x="310" y="520" width="820" height="22" />
          <rect x="340" y="542" width="22" height="150" />
          <rect x="1078" y="542" width="22" height="150" />
        </g>

        {/* Robot arm on left of workbench */}
        <g stroke="rgba(232,176,74,0.32)" strokeWidth="2" fill="none" strokeLinecap="round">
          <rect x="395" y="496" width="56" height="24" fill="rgba(14,16,20,0.75)" />
          <line x1="423" y1="496" x2="455" y2="425" />
          <circle cx="455" cy="425" r="7" fill="#07090c" />
          <line x1="455" y1="425" x2="522" y2="392" />
          <circle cx="522" cy="392" r="6" fill="#07090c" />
          <path d="M522 392 L542 406 M522 392 L538 378" />
        </g>

        {/* Quadcopter drone frame on centre-right of bench */}
        <g stroke="rgba(232,176,74,0.28)" strokeWidth="1.5" fill="none">
          <rect x="688" y="494" width="64" height="16" rx="3" fill="rgba(14,16,20,0.75)" />
          <line x1="652" y1="498" x2="788" y2="498" />
          <line x1="640" y1="488" x2="668" y2="488" />
          <line x1="772" y1="488" x2="800" y2="488" />
          <line x1="654" y1="488" x2="654" y2="498" />
          <line x1="786" y1="488" x2="786" y2="498" />
        </g>

        {/* 3D printer on right side of bench */}
        <g stroke="rgba(232,176,74,0.3)" strokeWidth="1.5" fill="none">
          <rect x="920" y="388" width="150" height="132" />
          <line x1="920" y1="436" x2="1070" y2="436" />
          <rect x="975" y="424" width="38" height="24" fill="rgba(14,16,20,0.8)" />
          <line x1="994" y1="448" x2="994" y2="462" />
          <rect x="945" y="496" width="100" height="8" fill="rgba(232,176,74,0.2)" />
        </g>

        {/* Floor baseline */}
        <line x1="0" y1="692" x2="1440" y2="692" stroke="rgba(232,176,74,0.18)" strokeWidth="1" />
      </svg>
    </div>
  );
}
