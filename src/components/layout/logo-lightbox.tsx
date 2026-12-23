"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function LogoLightbox({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="iyu-logo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="InnovativeyoU Logo"
      onClick={onClose}
    >
      <button
        type="button"
        className="iyu-logo-lightbox__close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close expanded logo"
      >
        <X className="h-5 w-5" />
      </button>
      <div
        className="iyu-logo-lightbox__card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logo.png"
          alt="InnovativeyoU"
          className="iyu-logo-lightbox__img"
        />
      </div>
    </div>,
    document.body
  );
}
