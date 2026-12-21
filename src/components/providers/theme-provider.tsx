"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase/client";

export type ColorSchemePreference = "light" | "dark" | "system";
export type ResolvedColorScheme = "light" | "dark";

export const COLOR_SCHEME_COOKIE = "iyu-color-scheme";
export const COLOR_SCHEME_STORAGE_KEY = "iyu-color-scheme";
export const COLOR_SCHEME_TS_KEY = "iyu-color-scheme-ts";
const LEGACY_STORAGE_KEY = "iyou-theme";

const THEME_COLOR_LIGHT = "#e9edf5";
const THEME_COLOR_DARK = "#0a0f1c";

interface ColorSchemeContextValue {
  colorScheme: ColorSchemePreference;
  resolvedColorScheme: ResolvedColorScheme;
  setColorScheme: (next: ColorSchemePreference) => void;
}

const ColorSchemeContext = createContext<ColorSchemeContextValue>({
  colorScheme: "system",
  resolvedColorScheme: "light",
  setColorScheme: () => {},
});

const prefListeners = new Set<() => void>();

function subscribePref(cb: () => void) {
  prefListeners.add(cb);
  return () => prefListeners.delete(cb);
}

function notifyPrefListeners() {
  prefListeners.forEach((cb) => cb());
}

function subscribeSystem(cb: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", cb);
  return () => media.removeEventListener("change", cb);
}

function isValidScheme(value: unknown): value is ColorSchemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function readCookieScheme(): ColorSchemePreference | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)iyu-color-scheme=([^;]+)/);
    const val = match ? decodeURIComponent(match[1]) : null;
    return isValidScheme(val) ? val : null;
  } catch {
    return null;
  }
}

function readLocalScheme(): {
  scheme: ColorSchemePreference | null;
  timestamp: number;
} {
  const fromCookie = readCookieScheme();
  let fromStorage: ColorSchemePreference | null = null;
  let ts = 0;

  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
      if (isValidScheme(stored)) {
        fromStorage = stored;
      } else {
        const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy === "light" || legacy === "dark") {
          fromStorage = legacy;
        }
      }
      const rawTs = window.localStorage.getItem(COLOR_SCHEME_TS_KEY);
      if (rawTs) {
        const parsed = Number(rawTs);
        if (Number.isFinite(parsed) && parsed > 0) ts = parsed;
      }
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
  }

  return {
    scheme: fromCookie ?? fromStorage,
    timestamp: ts,
  };
}

function getPrefSnapshot(): ColorSchemePreference {
  return readLocalScheme().scheme ?? "system";
}

function getPrefServerSnapshot(): ColorSchemePreference {
  return "system";
}

function getSystemSnapshot(): ResolvedColorScheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getSystemServerSnapshot(): ResolvedColorScheme {
  return "light";
}

function persistLocalScheme(next: ColorSchemePreference, timestamp: number) {
  if (typeof document !== "undefined") {
    try {
      document.cookie = `${COLOR_SCHEME_COOKIE}=${encodeURIComponent(
        next
      )}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch {
      // Ignore cookie errors
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, next);
      window.localStorage.setItem(COLOR_SCHEME_TS_KEY, String(timestamp));
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

function applySchemeToDom(resolved: ResolvedColorScheme, withTransition = false) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  if (withTransition) {
    root.classList.add("iyu-theme-transitioning");
    window.setTimeout(() => {
      root.classList.remove("iyu-theme-transitioning");
    }, 180);
  }

  root.setAttribute("data-color-scheme", resolved);
  root.classList.remove("light", "dark");
  root.classList.add(resolved);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute(
      "content",
      resolved === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT
    );
  }
}

async function saveCloudScheme(
  uid: string,
  scheme: ColorSchemePreference,
  timestamp: number
) {
  try {
    const db = getFirebaseDb();
    await setDoc(
      doc(db, "users", uid),
      {
        prefs: {
          colorScheme: scheme,
          colorSchemeUpdatedAt: timestamp,
        },
      },
      { merge: true }
    );
  } catch {
    // Cloud sync is best-effort; never block UI
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const colorScheme = useSyncExternalStore(
    subscribePref,
    getPrefSnapshot,
    getPrefServerSnapshot
  );
  const systemScheme = useSyncExternalStore(
    subscribeSystem,
    getSystemSnapshot,
    getSystemServerSnapshot
  );
  const resolvedColorScheme: ResolvedColorScheme =
    colorScheme === "system" ? systemScheme : colorScheme;

  const uidRef = useRef<string | null>(null);
  const hasMountedRef = useRef(false);

  // Sync DOM attributes when resolved scheme changes (no transition on initial mount)
  useEffect(() => {
    applySchemeToDom(resolvedColorScheme, hasMountedRef.current);
    hasMountedRef.current = true;
  }, [resolvedColorScheme]);

  // Sync with Firestore for signed-in users (users/{uid}/prefs.colorScheme)
  useEffect(() => {
    let unsub: (() => void) | undefined;
    try {
      const auth = getFirebaseAuth();
      unsub = onAuthStateChanged(auth, async (user) => {
        uidRef.current = user?.uid ?? null;
        if (!user) return;

        try {
          const db = getFirebaseDb();
          const snap = await getDoc(doc(db, "users", user.uid));
          const data = snap.exists() ? snap.data() : null;
          const cloudScheme = data?.prefs?.colorScheme;
          const cloudTs =
            typeof data?.prefs?.colorSchemeUpdatedAt === "number"
              ? data.prefs.colorSchemeUpdatedAt
              : 0;

          const local = readLocalScheme();

          if (local.scheme && local.timestamp > cloudTs) {
            await saveCloudScheme(user.uid, local.scheme, local.timestamp);
          } else if (isValidScheme(cloudScheme)) {
            const ts = cloudTs || Date.now();
            persistLocalScheme(cloudScheme, ts);
            notifyPrefListeners();
          } else if (local.scheme) {
            await saveCloudScheme(user.uid, local.scheme, local.timestamp || Date.now());
          }
        } catch {
          // Ignore Firestore sync errors when offline or rules/config unavailable
        }
      });
    } catch {
      // Firebase client not configured in this environment
    }
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const setColorScheme = useCallback((next: ColorSchemePreference) => {
    const now = Date.now();
    persistLocalScheme(next, now);
    notifyPrefListeners();

    if (uidRef.current) {
      void saveCloudScheme(uidRef.current, next, now);
    }
  }, []);

  return (
    <ColorSchemeContext.Provider
      value={{ colorScheme, resolvedColorScheme, setColorScheme }}
    >
      {children}
    </ColorSchemeContext.Provider>
  );
}

export function useColorScheme() {
  return useContext(ColorSchemeContext);
}

export function useTheme() {
  const { resolvedColorScheme, setColorScheme } = useColorScheme();
  return {
    theme: resolvedColorScheme,
    setTheme: (next: "dark" | "light") => setColorScheme(next),
    toggleTheme: () => setColorScheme(resolvedColorScheme === "dark" ? "light" : "dark"),
  };
}
