"use client";

import { useState } from "react";
import { Mail, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEmail("");
      toast("Subscribed!", {
        description: "You'll receive new kit releases and build guides.",
        type: "success",
      });
    } catch (err) {
      toast("Subscription failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-md gap-2">
      <div className="relative flex-1">
        <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
        <Input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="engineer@college.edu.in"
          className="pl-9"
          aria-label="Email for newsletter"
        />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Joining..." : "Subscribe"}
        <ArrowRight className="h-4 w-4" />
      </Button>
    </form>
  );
}
