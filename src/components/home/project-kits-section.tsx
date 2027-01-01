import Link from "next/link";
import type { Kit } from "@/types/domain";

export function ProjectKitsSection({
  kits,
  shopLive = false,
}: {
  kits: Kit[];
  shopLive?: boolean;
}) {
  return (
    <section
      className="iyu-section"
      aria-labelledby="project-kits-title"
      data-testid="section-project-kits"
    >
      <div className="iyu-wrap">
        <div className="iyu-section__head">
          <div>
            <span className="iyu-eyebrow">Ready-to-Build Bundles</span>
            <h2 className="iyu-section__title" id="project-kits-title">
              Engineering Project Kits
            </h2>
            <p className="iyu-section__sub">
              Compatibility-checked robotics, IoT, and automation kits with swappable parts.
            </p>
          </div>

          <div className="iyu-section__controls">
            <Link href="/kits/build" className="iyu-btn iyu-btn--primary iyu-btn--sm">
              Build Your Own Kit
            </Link>
            <Link href="/kits" className="iyu-btn iyu-btn--glass iyu-btn--sm">
              All Kits
              <svg width="16" height="16" aria-hidden="true">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
        </div>

        {kits.length === 0 ? (
          <div className="iyu-glass iyu-empty" style={{ borderRadius: "var(--iyu-r-lg)" }}>
            <p style={{ margin: "0 0 12px" }}>No kits published yet.</p>
            <Link href="/kits/build" className="iyu-btn iyu-btn--primary iyu-btn--sm">
              Build a Custom Kit
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kits.slice(0, 4).map((kit) => (
              <article
                key={kit.id}
                className="iyu-glass flex flex-col justify-between"
                style={{ borderRadius: "var(--iyu-r-lg)", padding: 20 }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span
                      className="iyu-pill"
                      style={{ textTransform: "capitalize", fontSize: 11.5 }}
                    >
                      {kit.level}
                    </span>
                    {shopLive && Number(kit.discount_percent) > 0 && (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--iyu-accent-ink)",
                        }}
                      >
                        Save {Number(kit.discount_percent)}%
                      </span>
                    )}
                  </div>
                  <h3
                    style={{
                      margin: "12px 0 6px",
                      fontFamily: "var(--iyu-font-display)",
                      fontSize: 18,
                      fontWeight: 700,
                      lineHeight: 1.25,
                    }}
                  >
                    {kit.name}
                  </h3>
                  <p
                    className="line-clamp-3"
                    style={{ margin: 0, fontSize: 13.5, color: "var(--iyu-muted)" }}
                  >
                    {kit.description}
                  </p>
                </div>

                <div style={{ marginTop: 18 }}>
                  <Link
                    href={`/kits/${kit.slug}`}
                    className="iyu-btn iyu-btn--glass iyu-btn--sm"
                    style={{ width: "100%" }}
                  >
                    Customize &amp; View Kit
                    <svg width="15" height="15" aria-hidden="true">
                      <use href="#i-arrow" />
                    </svg>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
