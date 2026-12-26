"use client";

import {
  getBreadboardCols,
  getCatalogPartMeta,
  getPartDimensions,
  getResistorBands,
  GRID_PITCH,
} from "@/lib/workspace/sim/canvas/parts-catalog";
import type { CanvasPart } from "@/lib/workspace/sim/canvas/types";

interface PartDrawingProps {
  part: CanvasPart;
  selected: boolean;
  running: boolean;
  ledOn?: boolean;
  servoAngleDeg?: number;
  motorSpinning?: boolean;
  buzzerActive?: boolean;
  pinStates?: Record<string, boolean>;
  connectedPins?: Set<string>;
  hoveredNetId?: string | null;
  pinToNet?: Map<string, string>;
  onPinClick?: (partId: string, pinId: string, e: React.MouseEvent) => void;
  onInteractiveToggle?: (partId: string, action: "press" | "release" | "switch" | "pot", value?: number) => void;
}

const LED_COLORS: Record<string, { body: string; glow: string }> = {
  red: { body: "#ef4444", glow: "rgba(239,68,68,0.65)" },
  green: { body: "#22c55e", glow: "rgba(34,197,94,0.65)" },
  blue: { body: "#3b82f6", glow: "rgba(59,130,246,0.65)" },
  yellow: { body: "#eab308", glow: "rgba(234,179,8,0.65)" },
  white: { body: "#f8fafc", glow: "rgba(248,250,252,0.75)" },
};

export function PartDrawing({
  part,
  selected,
  running,
  ledOn = false,
  servoAngleDeg = 90,
  motorSpinning = false,
  buzzerActive = false,
  connectedPins,
  onPinClick,
  onInteractiveToggle,
}: PartDrawingProps) {
  const meta = getCatalogPartMeta(part.kind);
  const { width, height } = getPartDimensions(part);
  const pins = meta.getPins(part.props);
  const cx = width / 2;
  const cy = height / 2;

  const transform = `translate(${part.x}, ${part.y}) rotate(${part.rotation}, ${cx}, ${cy})${
    part.flipped ? ` translate(${width}, 0) scale(-1, 1)` : ""
  }`;

  const renderBody = () => {
    switch (part.kind) {
      case "uno":
        return (
          <g>
            <rect x="0" y="0" width={width} height={height} rx="8" fill="#0b7285" stroke="#0f172a" strokeWidth="2" />
            <rect x="-8" y="34" width="38" height="34" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
            <rect x="-6" y="114" width="34" height="28" rx="2" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="92" y="84" width="110" height="28" rx="3" fill="#111827" stroke="#334155" strokeWidth="1" />
            <circle cx="24" cy="18" r="5" fill="#e2e8f0" stroke="#475569" />
            <circle cx="244" cy="18" r="5" fill="#e2e8f0" stroke="#475569" />
            <circle cx="244" cy="152" r="5" fill="#e2e8f0" stroke="#475569" />
            <text x="145" y="64" fill="#e0f2fe" fontSize="13" fontWeight="700" fontFamily="ui-sans-serif, system-ui" textAnchor="middle">ARDUINO</text>
            <text x="145" y="79" fill="#bae6fd" fontSize="10" fontWeight="600" fontFamily="ui-monospace, monospace" textAnchor="middle">UNO R3</text>
            <circle cx="62" cy="52" r="4" fill={running ? "#22c55e" : "#1e3a8a"} />
            <text x="72" y="55" fill="#e0f2fe" fontSize="7" fontFamily="ui-monospace, monospace">ON</text>
          </g>
        );

      case "nano":
        return (
          <g>
            <rect x="0" y="0" width={width} height={height} rx="6" fill="#0e7490" stroke="#0f172a" strokeWidth="2" />
            <rect x="-6" y="25" width="22" height="30" rx="2" fill="#cbd5e1" stroke="#475569" />
            <rect x="78" y="26" width="28" height="28" rx="2" fill="#111827" transform="rotate(45 92 40)" />
            <text x="148" y="43" fill="#e0f2fe" fontSize="9.5" fontWeight="700" fontFamily="ui-monospace, monospace" textAnchor="middle">NANO</text>
          </g>
        );

      case "breadboard": {
        const cols = getBreadboardCols(part.props.breadboardSize ?? "half400");
        const split = Boolean(part.props.splitRails);
        const half = Math.floor(cols / 2);
        const railEnd = 24 + (cols - 1) * GRID_PITCH;
        return (
          <g>
            <rect x="0" y="0" width={width} height={height} rx="6" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.5" />
            {/* Center gap groove */}
            <rect x="8" y="139" width={width - 16} height="14" rx="2" fill="#e2e8f0" stroke="#cbd5e1" />
            {/* Top rails */}
            {!split ? (
              <>
                <line x1="20" y1="10" x2={railEnd + 4} y2="10" stroke="#dc2626" strokeWidth="2" />
                <line x1="20" y1="42" x2={railEnd + 4} y2="42" stroke="#2563eb" strokeWidth="2" />
                <line x1="20" y1="250" x2={railEnd + 4} y2="250" stroke="#dc2626" strokeWidth="2" />
                <line x1="20" y1="282" x2={railEnd + 4} y2="282" stroke="#2563eb" strokeWidth="2" />
              </>
            ) : (
              <>
                <line x1="20" y1="10" x2={24 + (half - 1) * GRID_PITCH} y2="10" stroke="#dc2626" strokeWidth="2" />
                <line x1={24 + half * GRID_PITCH} y1="10" x2={railEnd + 4} y2="10" stroke="#dc2626" strokeWidth="2" />
                <line x1="20" y1="42" x2={24 + (half - 1) * GRID_PITCH} y2="42" stroke="#2563eb" strokeWidth="2" />
                <line x1={24 + half * GRID_PITCH} y1="42" x2={railEnd + 4} y2="42" stroke="#2563eb" strokeWidth="2" />
              </>
            )}
            <text x="11" y="21" fill="#dc2626" fontSize="9" fontWeight="700">+</text>
            <text x="12" y="37" fill="#2563eb" fontSize="10" fontWeight="700">−</text>
            <text x="11" y="261" fill="#dc2626" fontSize="9" fontWeight="700">+</text>
            <text x="12" y="277" fill="#2563eb" fontSize="10" fontWeight="700">−</text>
          </g>
        );
      }

      case "led": {
        const c = LED_COLORS[part.props.ledColor ?? "red"] ?? LED_COLORS.red!;
        return (
          <g>
            {ledOn && <circle cx="20" cy="20" r="22" fill={c.glow} />}
            <line x1="12" y1="36" x2="12" y2="50" stroke="#cbd5e1" strokeWidth="2.5" />
            <line x1="28" y1="36" x2="28" y2="50" stroke="#cbd5e1" strokeWidth="2.5" />
            <path d="M 8 36 L 8 18 A 12 12 0 0 1 32 18 L 32 36 Z" fill={c.body} fillOpacity={ledOn ? 1 : 0.72} stroke="#1f2937" strokeWidth="1.5" />
            <line x1="6" y1="36" x2="34" y2="36" stroke="#1f2937" strokeWidth="2" />
            <circle cx="15" cy="14" r="2.5" fill="rgba(255,255,255,0.6)" />
          </g>
        );
      }

      case "rgb_led":
        return (
          <g>
            <line x1="12" y1="38" x2="12" y2="52" stroke="#cbd5e1" strokeWidth="2" />
            <line x1="28" y1="38" x2="28" y2="52" stroke="#cbd5e1" strokeWidth="2" />
            <line x1="44" y1="38" x2="44" y2="52" stroke="#cbd5e1" strokeWidth="2" />
            <line x1="60" y1="38" x2="60" y2="52" stroke="#cbd5e1" strokeWidth="2" />
            <path d="M 16 38 L 16 20 A 20 20 0 0 1 56 20 L 56 38 Z" fill={ledOn ? "rgba(196,181,253,0.9)" : "rgba(226,232,240,0.85)"} stroke="#1f2937" strokeWidth="1.5" />
            <text x="36" y="29" fill="#0f172a" fontSize="8" fontWeight="700" textAnchor="middle">RGB</text>
          </g>
        );

      case "resistor": {
        const bands = getResistorBands(part.props.resistorOhms ?? 220);
        return (
          <g>
            <line x1="0" y1="13" x2="64" y2="13" stroke="#cbd5e1" strokeWidth="2.5" />
            <rect x="12" y="4" width="40" height="18" rx="6" fill="#d6b98c" stroke="#78350f" strokeWidth="1.2" />
            <rect x="19" y="4" width="4" height="18" fill={bands[0]} />
            <rect x="27" y="4" width="4" height="18" fill={bands[1]} />
            <rect x="35" y="4" width="4" height="18" fill={bands[2]} />
            <rect x="44" y="4" width="3" height="18" fill={bands[3]} />
          </g>
        );
      }

      case "button": {
        const pressed = Boolean(part.props.buttonPressed);
        return (
          <g
            style={{ cursor: "pointer" }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteractiveToggle?.(part.id, "press");
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onInteractiveToggle?.(part.id, "release");
            }}
          >
            <rect x="4" y="4" width="40" height="36" rx="5" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
            <circle cx="24" cy="22" r="11" fill={pressed ? "#e8b04a" : "#dc2626"} stroke="#0f172a" strokeWidth="1.5" />
            <line x1="8" y1="40" x2="8" y2="44" stroke="#cbd5e1" strokeWidth="2" />
            <line x1="40" y1="40" x2="40" y2="44" stroke="#cbd5e1" strokeWidth="2" />
          </g>
        );
      }

      case "switch": {
        const on = Boolean(part.props.switchOn);
        return (
          <g
            style={{ cursor: "pointer" }}
            onClick={(e) => {
              e.stopPropagation();
              onInteractiveToggle?.(part.id, "switch");
            }}
          >
            <rect x="4" y="6" width="48" height="22" rx="4" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="10" y="10" width="36" height="14" rx="3" fill="#0f172a" />
            <rect x={on ? 28 : 12} y="11" width="16" height="12" rx="2" fill={on ? "#22c55e" : "#cbd5e1"} />
          </g>
        );
      }

      case "potentiometer": {
        const val = part.props.potValue ?? 0.5;
        const deg = -135 + val * 270;
        return (
          <g>
            <rect x="6" y="4" width="48" height="54" rx="8" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.5" />
            <circle cx="30" cy="30" r="18" fill="#f8fafc" stroke="#334155" strokeWidth="1.5" />
            <g transform={`rotate(${deg}, 30, 30)`}>
              <line x1="30" y1="30" x2="30" y2="14" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />
            </g>
          </g>
        );
      }

      case "servo":
        return (
          <g>
            <rect x="6" y="18" width="66" height="44" rx="5" fill="#2563eb" stroke="#1e3a8a" strokeWidth="1.5" />
            <rect x="0" y="28" width="78" height="10" rx="2" fill="#2563eb" stroke="#1e3a8a" />
            <circle cx="52" cy="20" r="11" fill="#f8fafc" stroke="#1e293b" strokeWidth="1.5" />
            <g transform={`rotate(${servoAngleDeg - 90}, 52, 20)`}>
              <rect x="48" y="2" width="8" height="22" rx="4" fill="#e2e8f0" stroke="#334155" />
            </g>
            <text x="26" y="44" fill="#dbeafe" fontSize="8" fontWeight="700" textAnchor="middle">SG90</text>
          </g>
        );

      case "hc_sr04":
        return (
          <g>
            <rect x="2" y="4" width="84" height="40" rx="4" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.5" />
            <circle cx="24" cy="24" r="14" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
            <circle cx="24" cy="24" r="7" fill="#334155" />
            <circle cx="64" cy="24" r="14" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
            <circle cx="64" cy="24" r="7" fill="#334155" />
            <text x="44" y="42" fill="#e0f2fe" fontSize="6.5" fontFamily="ui-monospace, monospace" textAnchor="middle">
              {Math.round(part.props.hcDistanceCm ?? 42)}cm
            </text>
          </g>
        );

      case "buzzer":
        return (
          <g>
            {buzzerActive && (
              <circle cx="24" cy="24" r="24" fill="none" stroke="#e8b04a" strokeWidth="1.5" strokeDasharray="3 3" />
            )}
            <circle cx="24" cy="24" r="19" fill="#111827" stroke="#475569" strokeWidth="2" />
            <circle cx="24" cy="24" r="6" fill="#cbd5e1" />
          </g>
        );

      case "dc_motor":
        return (
          <g>
            <rect x="6" y="8" width="56" height="36" rx="18" fill="#64748b" stroke="#334155" strokeWidth="1.5" />
            <circle cx="34" cy="26" r="11" fill="#e2e8f0" stroke="#0f172a" />
            <line x1="34" y1="26" x2={motorSpinning ? 42 : 34} y2="17" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );

      case "lcd_16x2":
        return (
          <g>
            <rect x="0" y="0" width={width} height={height - 6} rx="5" fill="#15803d" stroke="#14532d" strokeWidth="1.5" />
            <rect x="10" y="10" width={width - 20} height="34" rx="2" fill="#84cc16" stroke="#3f6212" />
            <text x="16" y="26" fill="#1a2e05" fontSize="9.5" fontFamily="ui-monospace, monospace" fontWeight="700">
              {running ? "IU SIM READY   " : "LCD 16x2 I2C   "}
            </text>
          </g>
        );

      case "oled_ssd1306":
        return (
          <g>
            <rect x="0" y="0" width={width} height={height - 6} rx="5" fill="#1e3a8a" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="8" y="8" width={width - 16} height="36" rx="2" fill="#020617" />
            <text x="48" y="29" fill="#38bdf8" fontSize="9" fontFamily="ui-monospace, monospace" textAnchor="middle">
              {running ? "OLED ON" : "SSD1306"}
            </text>
          </g>
        );

      case "battery":
        return (
          <g>
            <rect x="4" y="6" width="64" height="38" rx="6" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="12" y="12" width="48" height="12" rx="3" fill="#059669" />
            <rect x="12" y="26" width="48" height="12" rx="3" fill="#059669" />
            <text x="36" y="21" fill="#ecfdf5" fontSize="7.5" fontWeight="700" textAnchor="middle">6V PACK</text>
          </g>
        );

      case "capacitor":
        return (
          <g>
            <rect x="6" y="4" width="28" height="32" rx="4" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.5" />
            <rect x="24" y="4" width="6" height="32" rx="1" fill="#e2e8f0" />
            <text x="15" y="23" fill="#e0f2fe" fontSize="7" fontFamily="ui-monospace, monospace" textAnchor="middle">
              {part.props.capacitanceUf ?? 10}u
            </text>
          </g>
        );

      case "diode":
        return (
          <g>
            <line x1="0" y1="12" x2="60" y2="12" stroke="#cbd5e1" strokeWidth="2.5" />
            <rect x="16" y="5" width="28" height="14" rx="3" fill="#111827" stroke="#475569" />
            <rect x="36" y="5" width="4" height="14" fill="#e2e8f0" />
          </g>
        );

      case "transistor":
        return (
          <g>
            <path d="M 10 32 L 10 14 A 16 12 0 0 1 42 14 L 42 32 Z" fill="#111827" stroke="#475569" strokeWidth="1.5" />
            <text x="26" y="24" fill="#e2e8f0" fontSize="7" fontFamily="ui-monospace, monospace" textAnchor="middle">NPN</text>
          </g>
        );

      default:
        return (
          <g>
            <rect x="2" y="2" width={width - 4} height={height - 10} rx="5" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
            <text x={width / 2} y={(height - 6) / 2 + 3} fill="#f8fafc" fontSize="9" fontWeight="600" textAnchor="middle">
              {meta.name.split(" ")[0]}
            </text>
          </g>
        );
    }
  };

  return (
    <g
      data-testid={`circuit-part-${part.id}`}
      data-part-kind={part.kind}
      transform={transform}
      style={{ cursor: "grab" }}
    >
      {selected && (
        <rect
          x="-4"
          y="-4"
          width={width + 8}
          height={height + 8}
          rx="8"
          fill="none"
          stroke="#e8b04a"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
      )}
      {renderBody()}
      {/* Render pins */}
      {pins.map((pin) => {
        const isConnected = connectedPins?.has(`${part.id}:${pin.id}`);
        const isBb = part.kind === "breadboard";
        return (
          <g
            key={pin.id}
            data-testid={`circuit-pin-${part.id}-${pin.id}`}
            style={{ cursor: "crosshair" }}
            onClick={(e) => {
              e.stopPropagation();
              onPinClick?.(part.id, pin.id, e);
            }}
          >
            {isBb ? (
              <rect
                x={pin.x - 3.5}
                y={pin.y - 3.5}
                width="7"
                height="7"
                rx="1.5"
                fill={isConnected ? "#22c55e" : "#334155"}
                stroke={isConnected ? "#15803d" : "#64748b"}
                strokeWidth="0.6"
              />
            ) : (
              <>
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={4.2}
                  fill={isConnected ? "#22c55e" : "#ef4444"}
                  stroke="#0f172a"
                  strokeWidth="1.2"
                />
                {(part.kind === "uno" || part.kind === "nano") && (
                  <text
                    x={pin.x}
                    y={pin.y < 30 ? pin.y + 13 : pin.y - 8}
                    fill="#f8fafc"
                    fontSize="6.3"
                    fontFamily="ui-monospace, monospace"
                    textAnchor="middle"
                  >
                    {pin.label}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}
