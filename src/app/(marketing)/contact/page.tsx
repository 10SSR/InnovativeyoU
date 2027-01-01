"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<"name" | "email" | "subject" | "message", string>>>({});
  const [sending, setSending] = useState(false);

  const validate = () => {
    const next: Partial<Record<"name" | "email" | "subject" | "message", string>> = {};
    if (form.name.trim().length < 2) next.name = "Please enter your name (at least 2 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (form.subject.trim().length < 3) next.subject = "Please enter a short subject.";
    if (form.message.trim().length < 10) {
      next.message = "Please enter at least 10 characters describing how we can help.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setForm({ name: "", email: "", subject: "", message: "" });
      setErrors({});
      toast("Message received", {
        description: "Our engineering support team will reply soon.",
        type: "success",
      });
    } catch (err) {
      toast("Could not send message", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <Card>
        <CardHeader>
          <h1 className="font-heading text-2xl font-bold text-text">Contact InnovativeyoU</h1>
          <CardDescription>
            Bulk college lab quotes, component inquiries, or datasheet corrections.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="contact-name" className="text-xs font-medium text-text">
                Your Name
              </label>
              <Input
                id="contact-name"
                placeholder="Your Name"
                required
                aria-invalid={Boolean(errors.name)}
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  if (errors.name) setErrors({ ...errors, name: undefined });
                }}
              />
              {errors.name && <p className="text-xs text-danger">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-email" className="text-xs font-medium text-text">
                Email Address
              </label>
              <Input
                id="contact-email"
                type="email"
                placeholder="you@example.com"
                required
                aria-invalid={Boolean(errors.email)}
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value });
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
              />
              {errors.email && <p className="text-xs text-danger">{errors.email}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-subject" className="text-xs font-medium text-text">
                Subject
              </label>
              <Input
                id="contact-subject"
                placeholder="Subject"
                required
                aria-invalid={Boolean(errors.subject)}
                value={form.subject}
                onChange={(e) => {
                  setForm({ ...form, subject: e.target.value });
                  if (errors.subject) setErrors({ ...errors, subject: undefined });
                }}
              />
              {errors.subject && <p className="text-xs text-danger">{errors.subject}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-message" className="text-xs font-medium text-text">
                Message
              </label>
              <Textarea
                id="contact-message"
                placeholder="How can we help?"
                required
                minLength={10}
                rows={5}
                aria-invalid={Boolean(errors.message)}
                value={form.message}
                onChange={(e) => {
                  setForm({ ...form, message: e.target.value });
                  if (errors.message) setErrors({ ...errors, message: undefined });
                }}
              />
              {errors.message && <p className="text-xs text-danger">{errors.message}</p>}
            </div>
            <Button type="submit" disabled={sending} className="w-full">
              <Send className="h-4 w-4" />
              {sending ? "Sending..." : "Send Message"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
