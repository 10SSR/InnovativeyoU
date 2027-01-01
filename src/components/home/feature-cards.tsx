import Link from "next/link";

export function MeetIuCard() {
  return (
    <article
      className="iyu-card iyu-meet-iu"
      data-allow-colour
      style={{ "--iyu-ai-art": "url(/images/meet-iu-chip-dark.jpg)" } as React.CSSProperties}
    >
      <span className="iyu-meet-iu__pill">
        <svg width="13" height="13" aria-hidden="true">
          <use href="#i-spark" />
        </svg>
        Meet IU
      </span>
      <h2 className="iyu-meet-iu__title">
        Your Ideas. Your Tools.
        <br />
        Your Engineering Assistant.
      </h2>
      <p className="iyu-meet-iu__text">
        Plan projects, discover compatible components, understand connections, and troubleshoot your
        builds.
      </p>
      <Link
        className="iyu-btn iyu-btn--primary iyu-btn--sm iyu-meet-iu__cta"
        href="/ai"
        data-testid="card-ai-cta"
      >
        Try AI Assistant
        <svg width="16" height="16" aria-hidden="true">
          <use href="#i-arrow" />
        </svg>
      </Link>
    </article>
  );
}

export function FeatureCards() {
  return (
    <div className="iyu-features">
      <article
        className="iyu-card iyu-card--ai iyu-glass"
        style={{ "--iyu-ai-art": "url(/images/ai-chip-bg.jpg)" } as React.CSSProperties}
      >
        <span className="iyu-pill">
          <svg aria-hidden="true">
            <use href="#i-spark" />
          </svg>
          AI Project Assistant
        </span>
        <h2 className="iyu-card__title">Plan. Learn. Build.</h2>
        <p className="iyu-card__text">
          Get expert guidance, find compatible components and troubleshoot your projects with our AI
          assistant.
        </p>
        <Link
          className="iyu-btn iyu-btn--primary iyu-btn--sm"
          href="/ai"
          data-testid="card-ai-cta"
        >
          Try AI Assistant
          <svg width="16" height="16" aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
        </Link>
      </article>

      <div className="iyu-stack">
        <Link
          className="iyu-card iyu-card--link iyu-glass"
          href="/kits"
          data-testid="card-kits"
        >
          <span className="iyu-card__icon" aria-hidden="true">
            <svg>
              <use href="#i-cube" />
            </svg>
          </span>
          <span className="iyu-card__body">
            <h2 className="iyu-card__title">Project Kits</h2>
            <p className="iyu-card__text">Ready-to-build kits for every skill level.</p>
          </span>
          <svg className="iyu-card__go" aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="iyu-card__thumb"
            src="/images/hero-rover.jpg"
            alt=""
            width={96}
            height={66}
            data-source="kit-image-from-db"
          />
        </Link>

        <Link
          className="iyu-card iyu-card--link iyu-glass"
          href="/compatibility"
          data-testid="card-checker"
        >
          <span className="iyu-card__icon" aria-hidden="true">
            <svg>
              <use href="#i-shield" />
            </svg>
          </span>
          <span className="iyu-card__body">
            <h2 className="iyu-card__title">Compatibility Checker</h2>
            <p className="iyu-card__text">Make sure everything works together.</p>
          </span>
          <svg className="iyu-card__go" aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="iyu-card__thumb"
            src="/images/ai-chip-bg.jpg"
            alt=""
            width={96}
            height={66}
          />
        </Link>
      </div>

      <article className="iyu-card iyu-card--promo">
        <span className="iyu-tag-new">New</span>
        <h2 className="iyu-card__title">
          Build Smarter
          <br />
          with <em>InnovativeyoU</em>
        </h2>
        <p className="iyu-card__text">
          Get project ideas, wiring guidance and code help instantly!
        </p>
        <Link
          className="iyu-btn iyu-btn--outline-light iyu-btn--sm"
          href="/ai?intent=project-ideas"
          data-testid="promo-cta"
        >
          Explore Now
          <svg width="16" height="16" aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
        </Link>
      </article>
    </div>
  );
}
