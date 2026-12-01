import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

let cachedAdminApp: App | null = null;

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

/**
 * Normalizes a PEM private key from .env or Vercel environment variables,
 * handling surrounding quotes, escaped \\n, CRLF, or missing PEM headers/newlines.
 */
export function normalizePrivateKey(raw: string): string {
  let key = raw.trim().replace(/^["']+|["']+$/g, "");
  key = key.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();

  const beginMarker = "-----BEGIN PRIVATE KEY-----";
  const endMarker = "-----END PRIVATE KEY-----";

  if (key.includes(beginMarker) && key.includes(endMarker)) {
    const inner = key
      .replace(beginMarker, "")
      .replace(endMarker, "")
      .replace(/\s+/g, "");
    const lines = inner.match(/.{1,64}/g)?.join("\n") ?? inner;
    return `${beginMarker}\n${lines}\n${endMarker}\n`;
  }

  // If pasted without PEM headers, wrap cleanly
  const compact = key.replace(/\s+/g, "");
  if (compact.startsWith("MII")) {
    const lines = compact.match(/.{1,64}/g)?.join("\n") ?? compact;
    return `${beginMarker}\n${lines}\n${endMarker}\n`;
  }

  return key;
}

export function getFirebaseAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;
  if (getApps().length > 0) {
    cachedAdminApp = getApps()[0]!;
    return cachedAdminApp;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim().replace(/^["']+|["']+$/g, "");
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim().replace(/^["']+|["']+$/g, "");
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !rawPrivateKey) {
    throw new Error(
      "Missing FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY in environment."
    );
  }

  const privateKey = normalizePrivateKey(rawPrivateKey);

  cachedAdminApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim().replace(
      /^["']+|["']+$/g,
      ""
    ),
  });
  return cachedAdminApp;
}

export function getAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminDb() {
  return getFirestore(getFirebaseAdminApp());
}

export function getAdminStorage() {
  return getStorage(getFirebaseAdminApp());
}
