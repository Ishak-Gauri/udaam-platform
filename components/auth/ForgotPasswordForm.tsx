"use client";

import { useState, type FormEvent } from "react";
import { ArrowRightIcon } from "@/components/site/icons";
import { API_URL } from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!EMAIL_RE.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        setError("Too many requests. Please wait a few minutes and try again.");
        return;
      }
      if (!res.ok && res.status !== 404) {
        setError("Something went wrong. Please try again.");
        return;
      }
      // Same message whether or not the account exists, so emails can't be probed.
      setSent(true);
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-5 py-4 text-white/90">
        If an account exists for that email, a reset link is on its way. Check your inbox.
      </p>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-6">
      <div>
        <label htmlFor="email" className="mb-2 block text-sm font-medium text-white/90 sm:text-[15px]">
          Email <span className="text-gold-400" aria-hidden>*</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={!!error}
          aria-describedby={error ? "email-error" : undefined}
          className={`h-13 w-full rounded-lg border bg-navy-950 px-4 sm:px-5 text-base text-white placeholder:text-white/55 outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20 2xl:h-15 ${
            error ? "border-red-400/70" : "border-white/20"
          }`}
        />
        {error && <p id="email-error" role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="bg-gold flex h-13 w-full items-center justify-center gap-3 rounded-lg text-lg font-semibold text-ink transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70 2xl:h-15"
      >
        {submitting ? "Sending…" : "Send reset link"}
        {!submitting && <ArrowRightIcon className="size-5" />}
      </button>
    </form>
  );
}
