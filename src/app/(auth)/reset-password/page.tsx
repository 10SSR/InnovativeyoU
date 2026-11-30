"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { confirmPasswordReset, updatePassword } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oobCode = searchParams.get("oobCode");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast("Passwords do not match", { type: "warning" });
      return;
    }
    if (password.length < 8) {
      toast("Password must be at least 8 characters", { type: "warning" });
      return;
    }
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      if (oobCode) {
        await confirmPasswordReset(auth, oobCode, password);
        toast("Password reset! Please sign in.", { type: "success" });
        router.push("/sign-in");
      } else if (auth.currentUser) {
        await updatePassword(auth.currentUser, password);
        toast("Password updated", { type: "success" });
        router.push("/account");
      } else {
        throw new Error("Missing reset code or active session");
      }
    } catch (err) {
      toast("Failed to update password", {
        description: err instanceof Error ? err.message : "Try requesting a new reset link",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Choose a new password</CardTitle>
        <CardDescription>Enter a strong password of at least 8 characters.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password"
              className="pl-9"
            />
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              className="pl-9"
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Updating..." : "Update Password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="h-72 w-full max-w-md rounded-2xl bg-surface animate-pulse" />}>
        <ResetForm />
      </Suspense>
    </div>
  );
}
