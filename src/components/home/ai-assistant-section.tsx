import Link from "next/link";

const CAPABILITIES = [
  {
    title: "Project planning",
    desc: "Break down goals into clear build steps, tools, and realistic timelines.",
  },
  {
    title: "Component recommendations",
    desc: "Match microcontrollers, sensors, and drivers from live inventory.",
  },
  {
    title: "Compatibility guidance",
    desc: "Spot 3.3V vs 5V logic mismatches and current limits before wiring.",
  },
  {
    title: "Wiring explanations",
    desc: "Structured pin-to-pin tables grounded in stored component specs.",
  },
  {
    title: "Code assistance",
    desc: "Starter Arduino and ESP32 sketches tailored to your chosen pins.",
  },
  {
    title: "Troubleshooting",
    desc: "Diagnose brownouts, I2C address conflicts, and motor driver faults.",
  },
];

export function AiAssistantSection() {
  return (
    <section
      className="iyu-section"
      style={{ paddingBottom: 40 }}
      aria-labelledby="ai-intro-title"
      data-testid="section-ai-intro"
    >
      <div className="iyu-wrap">
        <div
          className="iyu-glass"
          style={{
            borderRadius: "var(--iyu-r-xl)",
            padding: "28px",
          }}
        >
          <div className="iyu-section__head" style={{ marginBottom: 20 }}>
            <div style={{ maxWidth: 620 }}>
              <span className="iyu-pill">
                <svg aria-hidden="true">
                  <use href="#i-spark" />
                </svg>
                IU Engineering Assistant
              </span>
              <h2
                className="iyu-section__title"
                id="ai-intro-title"
                style={{ marginTop: 10 }}
              >
                Your Ideas. Your Tools. Your Engineering Assistant.
              </h2>
              <p className="iyu-section__sub">
                Built to support your hardware workflow—from selecting compatible parts to
                debugging your bench prototype.
              </p>
            </div>

            <div className="iyu-section__controls">
              <Link href="/ai" className="iyu-btn iyu-btn--primary iyu-btn--sm">
                Open IU AI Assistant
                <svg width="16" height="16" aria-hidden="true">
                  <use href="#i-arrow" />
                </svg>
              </Link>
              <Link href="/compatibility" className="iyu-btn iyu-btn--glass iyu-btn--sm">
                Compatibility Checker
              </Link>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.title}
                style={{
                  borderRadius: "var(--iyu-r-md)",
                  padding: "16px 18px",
                  background: "rgba(255, 255, 255, 0.52)",
                  border: "1px solid rgba(255, 255, 255, 0.78)",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "var(--iyu-font-display)",
                    fontSize: 15.5,
                    fontWeight: 700,
                  }}
                >
                  {cap.title}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--iyu-muted)" }}>
                  {cap.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
