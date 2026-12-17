"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const DEMO_VIDEO_URL = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL;

export function Hero() {
  const [videoOpen, setVideoOpen] = useState(false);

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
      <div className="iyu-hero__grid">
        <div className="iyu-hero__panel iyu-glass">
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
