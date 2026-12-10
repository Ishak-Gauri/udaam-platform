"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRightIcon } from "@/components/site/icons";
import { API_URL } from "@/lib/api";

const RULES = [
  { test: (p: string) => p.length >= 10, label: "At least 10 characters" },
  { test: (p: string) => /[a-z]/.test(p), label: "A lowercase letter" },
  { test: (p: string) => /[A-Z]/.test(p), label: "An uppercase letter" },
  { test: (p: string) => /[0-9]/.test(p), label: "A number" },
];

const inputClass =
  "h-13 w-full rounded-lg border border-white/20 bg-navy-950 px-4 text-base text-white placeholder:text-white/55 outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20 sm:px-5 2xl:h-15";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-5 py-4 text-red-200">
        This reset link is incomplete.{" "}
        <Link href="/forgot-password" className="underline">Request a new one</Link>.
      </p>
    );
  }

  if (done) {
    return (
      <div className="space-y-6">
        <p role="status" className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-5 py-4 text-white/90">
          Your password has been updated. Please log in with your new password.
        </p>
        <Link href="/admin/login" className="bg-gold flex h-13 items-center justify-center gap-3 rounded-lg font-semibold text-ink">
          Go to login <ArrowRightIcon className="size-5" />
        </Link>
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!RULES.every((r) => r.test(password))) return setError("Your password doesn't meet all the rules below.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(body?.error?.message ?? "Something went wrong. Please try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      {error && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      <div>
        <label htmlFor="password" className="mb-2 block text-sm font-medium text-white/90 sm:text-[15px]">
          New password <span className="text-gold-400" aria-hidden>*</span>
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
          aria-describedby="password-rules"
        />
        <ul id="password-rules" className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:text-sm">
          {RULES.map((r) => {
            const met = r.test(password);
            return (
              <li key={r.label} className={met ? "text-gold-300" : "text-white/55"}>
                {met ? "✓" : "•"} {r.label}
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <label htmlFor="confirm" className="mb-2 block text-sm font-medium text-white/90 sm:text-[15px]">
          Confirm new password <span className="text-gold-400" aria-hidden>*</span>
        </label>
        <input
          id="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={inputClass}
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="bg-gold flex h-13 w-full items-center justify-center gap-3 rounded-lg text-base font-semibold text-ink transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70 sm:text-lg 2xl:h-15"
      >
        {submitting ? "Saving…" : "Set new password"}
        {!submitting && <ArrowRightIcon className="size-5" />}
      </button>
    </form>
  );
}
