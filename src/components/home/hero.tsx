"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const DEMO_VIDEO_URL = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL;

export function Hero({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
  const [videoOpen, setVideoOpen] = useState(false);

  if (variant === "mobile") {
    return (
      <>
        <div className="iyu-hero__grid">
          <div className="iyu-hero__panel iyu-glass">
            <span className="iyu-chip">
              <span className="iyu-chip__dot" aria-hidden="true" />
              Build Smarter. Build Better.
            </span>

            <h1 className="iyu-h1" id="hero-title">
              Turn Ideas into <span className="iyu-gradient-text">Innovations</span>
            </h1>

            <p className="iyu-lead">
              Explore electronics, robotics and engineering projects with the power of AI.
            </p>

            <div className="iyu-hero__actions">
              <Link
                className="iyu-btn iyu-btn--primary"
                href="/shop"
                data-testid="hero-start-exploring"
              >
                Start Exploring
                <svg width="18" height="18" aria-hidden="true">
                  <use href="#i-arrow" />
                </svg>
              </Link>
              {DEMO_VIDEO_URL ? (
                <button
                  type="button"
                  className="iyu-btn iyu-btn--glass"
                  data-testid="hero-watch-demo"
                  onClick={() => setVideoOpen(true)}
                >
                  Watch Demo
                </button>
              ) : null}
            </div>
          </div>

          <div className="iyu-hero__media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-rover.jpg"
              alt=""
              width={680}
              height={340}
              data-testid="hero-image"
              data-source="cms-or-static-asset"
            />
          </div>
        </div>

        {DEMO_VIDEO_URL && videoOpen && (
          <div
            className="iyu-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Product demo"
            onClick={() => setVideoOpen(false)}
          >
            <div className="iyu-modal iyu-solid-panel" onClick={(e) => e.stopPropagation()}>
              <div className="iyu-modal__head">
                <h2 className="iyu-modal__title">InnovativeyoU Walkthrough</h2>
                <button
                  type="button"
                  className="iyu-iconbtn"
                  aria-label="Close"
                  onClick={() => setVideoOpen(false)}
                >
                  <svg width="18" height="18" aria-hidden="true">
                    <use href="#i-close" />
                  </svg>
                </button>
              </div>
              <video src={DEMO_VIDEO_URL} controls autoPlay style={{ width: "100%", borderRadius: 12 }} />
            </div>
          </div>
        )}
      </>
    );
  }

  useEffect(() => {
    if (!videoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVideoOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [videoOpen]);

  return (
    <>
      <div className="iyu-hero__grid iyu-hero__grid--banner">
        {/* Desktop: exact reference banner with locked button hitboxes */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-banner.jpg"
          alt="Turn Ideas Into Intelligent Innovations — robotics rover"
          className="iyu-hero__banner-img iyu-hero__banner-img--desktop"
          data-testid="hero-image"
          data-source="cms-or-static-asset"
        />

        {/* Mobile: clean text-free studio rover photo above mobile hero copy */}
        <div className="iyu-hero__mobile-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/hero-rover.jpg" alt="InnovativeyoU robotics rover" />
        </div>

        <div className="iyu-hero__panel">
          <span className="iyu-chip">
            <span className="iyu-chip__dot" aria-hidden="true" />
            Build Smarter. Build Better.
          </span>
          <h1 className="iyu-h1" id="hero-title">
            Turn Ideas into
            <br />
            <span className="iyu-gradient-text">Innovations</span>
          </h1>
          <p className="iyu-lead">
            Explore electronics, robotics and engineering projects with the power of AI.
          </p>
          <div className="iyu-hero__actions">
            <Link
              className="iyu-btn iyu-btn--primary"
              href="/shop"
              data-testid="hero-start-exploring"
            >
              Explore Components
              <svg width="18" height="18" aria-hidden="true">
                <use href="#i-arrow" />
              </svg>
            </Link>
            <Link
              className="iyu-btn iyu-btn--outline-light"
              href="/kits"
              data-testid="hero-explore-projects"
            >
              Explore Projects
              <svg width="18" height="18" aria-hidden="true">
                <use href="#i-arrow" />
              </svg>
            </Link>
            {DEMO_VIDEO_URL ? (
              <button
                type="button"
                className="iyu-btn iyu-btn--glass"
                data-testid="hero-watch-demo"
                data-feature-flag="demoVideo"
                onClick={() => setVideoOpen(true)}
              >
                <svg width="20" height="20" aria-hidden="true">
                  <use href="#i-play" />
                </svg>
                Watch Demo
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {DEMO_VIDEO_URL && videoOpen && (
        <div
          className="iyu-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Product demo video"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoOpen(false);
          }}
        >
          <div className="iyu-modal" style={{ width: "min(720px, 100%)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>InnovativeyoU Demo</h2>
              <button
                type="button"
                className="iyu-iconbtn"
                aria-label="Close demo video"
                onClick={() => setVideoOpen(false)}
              >
                ✕
              </button>
            </div>
            <video src={DEMO_VIDEO_URL} controls autoPlay style={{ width: "100%", borderRadius: 14 }} />
          </div>
        </div>
      )}
    </>
  );
}
