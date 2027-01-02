"use client";

export interface GizmoMatrix {
  /** Camera right/up/forward basis expressed as screen projections for world X, Y, Z axes */
  x: { sx: number; sy: number; sz: number };
  y: { sx: number; sy: number; sz: number };
  z: { sx: number; sy: number; sz: number };
}

interface StudioOrientationGizmoProps {
  basis: GizmoMatrix;
  studioMode: "light" | "dark";
  onSelectView: (view: "front" | "back" | "left" | "right" | "top" | "bottom") => void;
}

const AXES: Array<{
  key: "x" | "y" | "z";
  label: string;
  color: string;
  posView: "right" | "top" | "front";
  negView: "left" | "bottom" | "back";
}> = [
  { key: "x", label: "X", color: "#ef4444", posView: "right", negView: "left" },
  { key: "y", label: "Y", color: "#22c55e", posView: "top", negView: "bottom" },
  { key: "z", label: "Z", color: "#3b82f6", posView: "front", negView: "back" },
];

/**
 * Interactive corner RGB orientation triad (X/Y/Z positive spheres + negative hollow rings).
 * Click any axis endpoint to snap the camera directly to that orthographic view.
 */
export function StudioOrientationGizmo({
  basis,
  studioMode,
  onSelectView,
}: StudioOrientationGizmoProps) {
  const cx = 36;
  const cy = 36;
  const arm = 22;

  const nodes = AXES.flatMap((a) => {
    const v = basis[a.key];
    return [
      {
        id: `${a.key}+`,
        x: cx + v.sx * arm,
        y: cy - v.sy * arm,
        z: v.sz,
        color: a.color,
        label: a.label,
        positive: true,
        view: a.posView,
      },
      {
        id: `${a.key}-`,
        x: cx - v.sx * arm,
        y: cy + v.sy * arm,
        z: -v.sz,
        color: a.color,
        label: "",
        positive: false,
        view: a.negView,
      },
    ];
  }).sort((a, b) => a.z - b.z);

  const ringStroke = studioMode === "light" ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.12)";
  const bgFill = studioMode === "light" ? "rgba(255,255,255,0.55)" : "rgba(15,23,42,0.45)";

  return (
    <div
      data-testid="studio-3d-gizmo"
      className="pointer-events-auto absolute bottom-10 right-3 z-10 select-none"
      aria-label="3D orientation gizmo"
    >
      <svg width={72} height={72} viewBox="0 0 72 72" className="drop-shadow-sm">
        <circle cx={cx} cy={cy} r={32} fill={bgFill} stroke={ringStroke} strokeWidth={1} />
        {AXES.map((a) => {
          const v = basis[a.key];
          return (
            <line
              key={`ln-${a.key}`}
              x1={cx - v.sx * arm}
              y1={cy + v.sy * arm}
              x2={cx + v.sx * arm}
              y2={cy - v.sy * arm}
              stroke={a.color}
              strokeOpacity={0.55}
              strokeWidth={1.6}
            />
          );
        })}
        {nodes.map((n) => (
          <g
            key={n.id}
            role="button"
            tabIndex={-1}
            aria-label={`Snap to ${n.view} view`}
            onClick={() => onSelectView(n.view)}
            className="cursor-pointer"
          >
            <title>{`View: ${n.view}`}</title>
            {n.positive ? (
              <>
                <circle cx={n.x} cy={n.y} r={7.5} fill={n.color} />
                <text
                  x={n.x}
                  y={n.y + 3}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={8.5}
                  fontWeight={700}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {n.label}
                </text>
              </>
            ) : (
              <circle
                cx={n.x}
                cy={n.y}
                r={4.8}
                fill={studioMode === "light" ? "#ffffff" : "#0f172a"}
                stroke={n.color}
                strokeWidth={1.6}
                strokeOpacity={0.78}
              />
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
