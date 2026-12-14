"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRightIcon, EyeIcon, EyeOffIcon } from "@/components/site/icons";
import { API_URL } from "@/lib/api";

type FieldErrors = Partial<Record<"username" | "password", string>>;

interface LoginFormProps {
  /** API path: "/member-auth/login" for website users, "/auth/login" for admins. */
  endpoint: string;
  /** Where to go after login when there is no ?next= */
  defaultRedirect: string;
  /** Leave out to hide the "Forgot password" link (admin login). */
  forgotHref?: string;
}

export function LoginForm({ endpoint, defaultRedirect, forgotHref }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const username = String(data.get("username") ?? "").trim();
    const password = String(data.get("password") ?? "");

    const next: FieldErrors = {};
    if (!username) next.username = "Please enter your username.";
    if (!password) next.password = "Please enter your password.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        credentials: "include", // session lives in an HTTP-only cookie set by the API
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setFormError(
          res.status === 401
            ? "Incorrect username or password."
            : res.status === 429
              ? "Too many attempts. Please wait a few minutes and try again."
              : body?.error?.message ?? "Something went wrong. Please try again.",
        );
        return;
      }
      const redirectTo = searchParams.get("next");
      // Only allow same-site relative redirects.
      router.replace(redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : defaultRedirect);
      router.refresh();
    } catch {
      setFormError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputBase =
    "h-13 w-full rounded-lg border bg-navy-950 px-4 text-base text-white placeholder:text-white/55 outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20 sm:px-5 2xl:h-15";

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5 2xl:space-y-6" aria-describedby={formError ? "form-error" : undefined}>
      {formError && (
        <p id="form-error" role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {formError}
        </p>
      )}

      <div>
        <label htmlFor="username" className="mb-2 block text-sm font-medium text-white/90 sm:text-[15px]">
          Username <span className="text-gold-400" aria-hidden>*</span>
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Enter Username"
          aria-invalid={!!errors.username}
          aria-describedby={errors.username ? "username-error" : undefined}
          className={`${inputBase} ${errors.username ? "border-red-400/70" : "border-white/20"}`}
        />
        {errors.username && (
          <p id="username-error" className="mt-2 text-sm text-red-300">{errors.username}</p>
        )}
      </div>

      <div>
        <label htmlFor="password" className="mb-2 block text-sm font-medium text-white/90 sm:text-[15px]">
          Password <span className="text-gold-400" aria-hidden>*</span>
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter Password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
            className={`${inputBase} pr-14 ${errors.password ? "border-red-400/70" : "border-white/20"}`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-md text-white/80 hover:text-white"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeIcon className="size-5" /> : <EyeOffIcon className="size-5" />}
          </button>
        </div>
        {errors.password && (
          <p id="password-error" className="mt-2 text-sm text-red-300">{errors.password}</p>
        )}
      </div>

      {forgotHref && (
        <div className="-mt-1 flex justify-end">
          <Link href={forgotHref} className="text-sm text-gold-300 underline underline-offset-4 hover:text-gold-200 sm:text-[15px]">
            Forgot Login Password?
          </Link>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="bg-gold flex h-13 w-full items-center justify-center gap-3 rounded-lg text-base font-semibold text-ink shadow-lg shadow-black/20 transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70 sm:text-lg 2xl:h-15"
      >
        {submitting ? "Signing in…" : "Login"}
        {!submitting && <ArrowRightIcon className="size-5" />}
      </button>
    </form>
  );
}
