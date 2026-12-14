"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError, fieldError } from "@/lib/api";
import type { AdminUser } from "@/types/admin";
import { Button, Modal, TextInput, useToast } from "./ui";

/**
 * Account menu → Edit profile.
 * Name is shown in the header and on the dashboard. Username or email are the login,
 * so changing them needs the current password.
 */
export function ProfileDialog({
  admin,
  onClose,
  onSaved,
}: {
  admin: AdminUser;
  onClose: () => void;
  onSaved: (a: AdminUser) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(admin.name);
  const [username, setUsername] = useState(admin.username);
  const [email, setEmail] = useState(admin.email);
  const [current, setCurrent] = useState("");
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  const loginChanged = username.trim().toLowerCase() !== admin.username || email.trim().toLowerCase() !== admin.email;
  const changed = loginChanged || name.trim() !== admin.name;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const r = await api<{ admin: AdminUser }>("/auth/profile", {
        method: "PUT",
        json: { name, username, email, ...(loginChanged ? { currentPassword: current } : {}) },
      });
      onSaved(r.admin);
      toast("success", "Profile saved");
      onClose();
    } catch (e) {
      setErr(e);
    } finally {
      setSaving(false);
    }
  }

  const general = err instanceof ApiError && !err.fields?.length ? err.message : null;
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "A";

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit profile"
      footer={
        <>
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="profile-form" className="w-full sm:w-auto" loading={saving} disabled={!changed}>Save</Button>
        </>
      }
    >
      <form id="profile-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
          <span className="bg-gold grid size-11 shrink-0 place-items-center rounded-full text-base font-semibold text-ink">{initials}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{name.trim() || "Your name"}</p>
            <p className="truncate text-xs text-slate-500">{email.trim() || "email"}</p>
          </div>
        </div>
        {general && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{general}</p>}
        <TextInput label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={fieldError(err, "name")} hint="Shown at the top of the admin panel" />
        <TextInput
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError(err, "email")}
        />
        <TextInput
          label="Username"
          required
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={fieldError(err, "username")}
          hint="You can log in with the username or the email"
        />
        {loginChanged && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <TextInput
              label="Current password"
              type="password"
              required
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              error={fieldError(err, "currentPassword")}
              hint="Needed because the username or email (your login) changes"
            />
          </div>
        )}
      </form>
    </Modal>
  );
}
