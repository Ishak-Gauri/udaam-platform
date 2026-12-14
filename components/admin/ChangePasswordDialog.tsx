"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { api, ApiError } from "@/lib/api";
import { Button, Modal } from "./ui";

/** Same rules as the API (server/src/validators/auth.validators.ts → passwordRule). */
const RULES = [
  { test: (p: string) => p.length >= 10, label: "10+ characters" },
  { test: (p: string) => /[A-Z]/.test(p), label: "Uppercase (A–Z)" },
  { test: (p: string) => /[a-z]/.test(p), label: "Lowercase (a–z)" },
  { test: (p: string) => /[0-9]/.test(p), label: "Number (0–9)" },
];

/** 0–4: rules met, +1 bonus for 14+ characters or a symbol (capped at 4). */
function strength(p: string) {
  if (!p) return 0;
  const met = RULES.filter((r) => r.test(p)).length;
  const bonus = p.length >= 14 || /[^A-Za-z0-9]/.test(p) ? 1 : 0;
  return Math.min(4, Math.max(1, met - 1 + bonus));
}
const STRENGTH = [
  { label: "", bar: "bg-slate-200", text: "text-slate-500" },
  { label: "Weak", bar: "bg-red-500", text: "text-red-600" },
  { label: "Fair", bar: "bg-amber-500", text: "text-amber-700" },
  { label: "Good", bar: "bg-emerald-500", text: "text-emerald-700" },
  { label: "Strong", bar: "bg-emerald-600", text: "text-emerald-700" },
];

/**
 * Admin → account menu → Change password.
 * Works on phones (bottom sheet) and desktop (centred dialog).
 * After saving, every session is logged out and the admin logs in again.
 */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const rulesOk = RULES.every((r) => r.test(password));
  const matches = password.length > 0 && password === confirm;
  const sameAsCurrent = !!current && password === current;
  const canSubmit = !!current && rulesOk && matches && !sameAsCurrent && !saving;
  const level = strength(password);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!current) return setError("Enter your current password.");
    if (!rulesOk) return setError("The new password doesn't meet all the rules.");
    if (sameAsCurrent) return setError("The new password must be different from the current one.");
    if (!matches) return setError("The two new passwords don't match.");
    setSaving(true);
    setError(null);
    try {
      await api("/auth/change-password", { method: "POST", json: { currentPassword: current, password } });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields?.[0]?.message ?? err.message) : (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const goLogin = () => router.replace("/admin/login");

  // ---- Success
  if (done) {
    return (
      <Modal open onClose={goLogin} title="Password changed" footer={<Button type="button" className="w-full sm:w-auto" onClick={goLogin}>Log in again</Button>}>
        <div className="flex flex-col items-center py-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
            <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <p className="mt-4 text-base font-semibold text-ink">Your password is updated</p>
          <p className="mt-1.5 max-w-sm text-sm text-slate-600">
            For safety you are now logged out on every device. Log in again with your new password.
          </p>
        </div>
      </Modal>
    );
  }

  // ---- Form
  return (
    <Modal
      open
      onClose={onClose}
      title="Change password"
      footer={
        <>
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="change-password-form" className="w-full sm:w-auto" loading={saving} disabled={!canSubmit}>
            Update password
          </Button>
        </>
      }
    >
      <form id="change-password-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-navy-900 text-gold-300">
            <LockIcon className="size-[18px]" />
          </span>
          <p className="text-[13px] leading-relaxed text-slate-600">
            Choose a password you don&apos;t use anywhere else. You&apos;ll be logged out on every device after changing it.
          </p>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0" fill="currentColor" aria-hidden>
              <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-11.5a.75.75 0 0 0-1.5 0v4a.75.75 0 0 0 1.5 0v-4ZM10 14.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}

        <PasswordField
          label="Current password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          invalid={touched && !current}
          autoFocus
        />

        <div className="border-t border-slate-100" />

        <div>
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            invalid={(touched && !rulesOk) || sameAsCurrent}
            aria-describedby="pw-strength pw-rules"
          />

          {/* Strength meter */}
          <div id="pw-strength" className="mt-2.5 flex items-center gap-3" aria-live="polite">
            <div className="grid flex-1 grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-1.5 rounded-full transition-colors ${i <= level ? STRENGTH[level]!.bar : "bg-slate-200"}`} />
              ))}
            </div>
            <span className={`w-12 text-right text-xs font-medium ${STRENGTH[level]!.text}`}>{STRENGTH[level]!.label}</span>
          </div>

          {/* Rules */}
          <ul id="pw-rules" className="mt-3 grid grid-cols-2 gap-2">
            {RULES.map((r) => {
              const ok = r.test(password);
              return (
                <li
                  key={r.label}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                    ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500"
                  }`}
                >
                  <span className={`grid size-4 shrink-0 place-items-center rounded-full ${ok ? "bg-emerald-600 text-white" : "border border-slate-300"}`}>
                    {ok && (
                      <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <path d="m2.5 6.2 2.2 2.2 4.8-4.9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </span>
                  {r.label}
                  <span className="sr-only">{ok ? " — done" : " — missing"}</span>
                </li>
              );
            })}
          </ul>
          {sameAsCurrent && <p className="mt-2 text-sm text-red-600">Must be different from your current password.</p>}
        </div>

        <div>
          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            invalid={!!confirm && !matches}
          />
          {confirm && (
            <p className={`mt-1.5 flex items-center gap-1.5 text-sm ${matches ? "text-emerald-700" : "text-red-600"}`}>
              {matches ? "✓ Passwords match" : "Passwords don't match yet"}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}

/** Password input with its own show/hide eye button. */
function PasswordField({
  label,
  invalid,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; invalid?: boolean }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          aria-invalid={invalid || undefined}
          spellCheck={false}
          autoCapitalize="none"
          {...props}
          className={`h-12 w-full rounded-lg border bg-white pl-3.5 pr-12 text-[15px] text-ink outline-none transition placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30 ${
            invalid ? "border-red-400" : "border-slate-300"
          }`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg text-slate-400 hover:text-slate-700 focus-visible:text-slate-700"
        >
          {show ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
        </button>
      </div>
    </div>
  );
}

type P = { className?: string };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
function LockIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
function EyeIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.2 3.9M6.3 7.3C3.9 9 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}
