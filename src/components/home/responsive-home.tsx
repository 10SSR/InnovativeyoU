"use client";

import { useEffect, useState } from "react";

export function ResponsiveHome({
  desktop,
  mobile,
}: {
  desktop: React.ReactNode;
  mobile: React.ReactNode;
}) {
  const [mode, setMode] = useState<"both" | "desktop" | "mobile">("both");

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const sync = () => setMode(mq.matches ? "mobile" : "desktop");
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <>
      {mode !== "mobile" && <div className="iyu-desktop-only">{desktop}</div>}
      {mode !== "desktop" && <div className="iyu-mobile-only">{mobile}</div>}
    </>
  );
}
