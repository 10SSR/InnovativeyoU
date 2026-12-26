"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

async function createServerSession(idToken: string) {
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    throw new Error("Could not establish server session");
  }
  // Sync local guest cart to Firestore cart on sign-in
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

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // If the user is already signed in on Firebase client auth, sync server session cookie and redirect
  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      return onAuthStateChanged(auth, async (user) => {
        if (!user) return;
        try {
          let idToken = await user.getIdToken(false);
          try {
            await createServerSession(idToken);
          } catch {
            // Retry once with a force-refreshed token in case the cached token was stale
            idToken = await user.getIdToken(true);
            await createServerSession(idToken);
          }
          window.location.replace(safeNext);
        } catch (err) {
          console.error(
            "Session sync failed on sign-in page:",
            err instanceof Error ? err.message : "unknown"
          );
          toast("Your session expired. Please sign in again to continue.", {
            type: "info",
          });
        }
      });
    } catch {
      return undefined;
    }
  }, [safeNext]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const idToken = await cred.user.getIdToken();
      await createServerSession(idToken);
      toast("Signed in successfully", { type: "success" });
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      toast("Sign in failed", {
        description: err instanceof Error ? err.message : "Invalid credentials",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await createServerSession(idToken);
      toast("Signed in with Google", { type: "success" });
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      toast("Google sign-in failed", {
        description: err instanceof Error ? err.message : "Could not sign in with Google",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Sign in to InnovativeyoU</CardTitle>
        <CardDescription>
          Access your saved projects, AI chat history, and order history.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={loading}
          onClick={handleGoogleSignIn}
        >
          Continue with Google
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 shrink text-xs uppercase text-muted">or</span>
          <div className="flex-grow border-t border-border" />
        </div>

        <form onSubmit={handleEmailSignIn} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-muted">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-medium text-muted">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pl-9"
              />
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="text-center text-xs text-muted">
          New to InnovativeyoU?{" "}
          <Link
            href={
              safeNext !== "/"
                ? `/sign-up?next=${encodeURIComponent(safeNext)}`
                : "/sign-up"
            }
            className="font-medium text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function SignInPage() {
  return (
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="h-96 w-full max-w-md rounded-2xl bg-surface animate-pulse" />}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
