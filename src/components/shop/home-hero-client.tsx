"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Cpu, Layers, Play, Sparkles, X } from "lucide-react";

export function HomeHeroClient() {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 pt-5 pb-4 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--iyu-glass-border)] shadow-xl min-h-[380px] sm:min-h-[430px] flex items-center">
          {/* Local generated robotics lab workbench background */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-rover.jpg"
            alt="Robotics rover on an engineering workbench"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-100/75 via-slate-100/20 to-transparent dark:from-slate-950/85 dark:via-slate-950/40" />

          {/* Subtle right-side motto matching reference */}
          <div className="pointer-events-none absolute right-8 top-10 hidden lg:block text-right select-none">
            <p className="font-heading text-lg font-medium italic leading-snug text-slate-700/80 dark:text-slate-200/80">
              Innovate.
              <br />
              Create.
              <br />
              Grow.
            </p>
          </div>

          {/* Frosted Glass Left Hero Card */}
          <div className="relative z-10 m-4 sm:m-8 max-w-lg rounded-3xl p-6 sm:p-8 iyu-glass">
            <div className="iyu-glass-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-slate-700 dark:text-text">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Build Smarter. Build Better.
            </div>

            <h1 className="mt-4 font-heading text-4xl font-bold tracking-tight leading-[1.06] text-slate-900 sm:text-5xl dark:text-white">
              Turn Ideas into{" "}
              <span className="iyu-gradient-word">Innovations</span>
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed dark:text-slate-300">
              Explore electronics, robotics and engineering projects with the power of AI.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/categories"
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-slate-800 transition-all dark:bg-primary dark:text-primary-fg"
              >
                Start Exploring
                <ArrowRight className="h-4 w-4" />
              </Link>

              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="iyu-glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-slate-900 hover:-translate-y-0.5 transition-all dark:text-text"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-900/20 dark:border-border">
                  <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                </span>
                Watch Demo
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Platform Walkthrough Modal */}
      {demoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Platform Walkthrough"
        >
          <div className="w-full max-w-xl rounded-3xl border border-border bg-surface p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Interactive Walkthrough
                </p>
                <h2 className="font-heading text-xl font-bold mt-0.5">
                  From Idea to Working Prototype
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                className="rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                aria-label="Close walkthrough"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3">
              <Link
                href="/assistant"
                onClick={() => setDemoOpen(false)}
                className="flex items-start gap-3 rounded-2xl border border-border bg-bg p-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-heading text-sm font-semibold">
                    1. Ask the AI Project Assistant
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    Describe what you want to build and get component suggestions, wiring checks, and code help.
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted self-center" />
              </Link>

              <Link
                href="/compatibility"
                onClick={() => setDemoOpen(false)}
                className="flex items-start gap-3 rounded-2xl border border-border bg-bg p-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Cpu className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-heading text-sm font-semibold">
                    2. Verify Voltage &amp; Pinout Compatibility
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    Check 3.3V vs 5V logic levels, motor driver current, and I2C/SPI interfaces before ordering.
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted self-center" />
              </Link>

              <Link
                href="/kits/build"
                onClick={() => setDemoOpen(false)}
                className="flex items-start gap-3 rounded-2xl border border-border bg-bg p-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Layers className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-heading text-sm font-semibold">
                    3. Build or Customize a Project Kit
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    Pick a ready-made kit or assemble your own parts bundle with transparent GST-inclusive pricing.
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted self-center" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
