"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase/client";

async function createServerSession(idToken: string) {
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    throw new Error("Could not establish server session");
  }
  try {
    const raw = window.localStorage.getItem("iyou-cart");
    const localItems = raw ? (JSON.parse(raw)?.state?.items ?? []) : [];
    if (localItems.length > 0) {
      await fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: localItems }),
      });
    }
  } catch {
    // non-blocking
  }
}

export function SignInModal({
  open,
  onClose,
  redirectTo,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  redirectTo?: string;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const modalRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Focus first input on open, restore focus on close, trap focus & handle Esc
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => setError(null));
    const prevActive = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      emailRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (returnFocusRef?.current) {
        returnFocusRef.current.focus();
      } else if (prevActive && typeof prevActive.focus === "function") {
        prevActive.focus();
      }
    };
  }, [open, onClose, returnFocusRef]);

  const handleSuccess = () => {
    onClose();
    if (redirectTo) {
      router.push(redirectTo);
    }
    router.refresh();
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken();
      await createServerSession(idToken);
      handleSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await createServerSession(idToken);
      handleSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="iyu-modal-backdrop"
      hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      data-testid="signin-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="iyu-modal" ref={modalRef}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h2 id="signin-modal-title" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
            Sign in to InnovativeyoU
          </h2>
          <button
            type="button"
            className="iyu-iconbtn"
            aria-label="Close sign in modal"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--iyu-muted)" }}>
          Access your saved kits, wishlist, orders, and AI project history.
        </p>

        {error && (
          <p className="iyu-error" role="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        )}

        <form onSubmit={handleEmailSignIn}>
          <label className="iyu-field">
            Email
            <input
              ref={emailRef}
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? "true" : undefined}
            />
          </label>
          <label className="iyu-field">
            Password
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? "true" : undefined}
            />
          </label>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 13 }}>
            <Link href="/forgot-password" onClick={onClose} style={{ color: "var(--iyu-accent-ink)" }}>
              Forgot password?
            </Link>
            <Link href="/sign-up" onClick={onClose} style={{ color: "var(--iyu-accent-ink)" }}>
              Create account
            </Link>
          </div>

          <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
            <button
              type="submit"
              className="iyu-btn iyu-btn--primary"
              aria-busy={loading ? "true" : undefined}
              disabled={loading}
            >
              Sign In
            </button>
            <button
              type="button"
              className="iyu-btn iyu-btn--glass"
              onClick={handleGoogleSignIn}
              disabled={loading}
            >
              Continue with Google
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
