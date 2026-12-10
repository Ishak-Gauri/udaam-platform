"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useMemberSession } from "./useMemberSession";

export interface RequestTarget {
  videoId: number;
  title: string;
  categoryId: number;
  categoryName: string;
}

interface MyRequest {
  id: number;
  scope: "video" | "course";
  videoId: number | null;
  categoryId: number;
  status: "pending" | "approved" | "rejected";
}

// ---- The user's own requests (loaded once per page, shared by all cards) ----

let cache: Promise<MyRequest[]> | null = null;
const listeners = new Set<(r: MyRequest[]) => void>();
let current: MyRequest[] = [];

function loadMyRequests() {
  cache ??= api<MyRequest[]>("/member/access-requests", { session: "member" })
    .then((r) => (current = r))
    .catch(() => (current = []));
  return cache;
}

function addLocal(r: MyRequest) {
  current = [r, ...current];
  listeners.forEach((fn) => fn(current));
}

/** True when this video (or its whole course) already has a pending request. */
export function usePendingRequest(videoId: number, categoryId: number) {
  const session = useMemberSession();
  const [list, setList] = useState<MyRequest[]>(current);
  useEffect(() => {
    if (session.status !== "member") return;
    let alive = true;
    loadMyRequests().then((r) => alive && setList(r));
    listeners.add(setList);
    return () => {
      alive = false;
      listeners.delete(setList);
    };
  }, [session.status]);
  return list.some(
    (r) =>
      r.status === "pending" &&
      ((r.scope === "video" && r.videoId === videoId) || (r.scope === "course" && r.categoryId === categoryId)),
  );
}

// ---- Button + form ---------------------------------------------------------

export function RequestAccessButton({ target, variant = "dark" }: { target: RequestTarget; variant?: "dark" | "light" | "solid" }) {
  const pending = usePendingRequest(target.videoId, target.categoryId);
  const [open, setOpen] = useState(false);

  if (pending) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold sm:text-[13px] ${variant === "light" ? "text-emerald-700" : "text-emerald-300"}`}>
        ✓ Access requested
      </span>
    );
  }

  const cls =
    variant === "solid"
      ? "bg-gold rounded-full px-6 py-2.5 text-sm font-semibold text-ink"
      : variant === "light"
        ? "text-sm font-semibold text-gold-700 hover:underline"
        : "text-xs font-semibold text-gold-400 hover:text-gold-200 sm:text-[13px]";

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cls}>
        Request access
      </button>
      {open && <RequestAccessDialog target={target} onClose={() => setOpen(false)} />}
    </>
  );
}

function RequestAccessDialog({ target, onClose }: { target: RequestTarget; onClose: () => void }) {
  const session = useMemberSession();
  const user = session.status === "member" ? session.user : null;
  const ref = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<"video" | "course">("video");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const r = await api<{ id: number }>("/member/access-requests", {
        method: "POST",
        session: "member",
        json: { scope, videoId: target.videoId, message },
      });
      addLocal({ id: r.id, scope, videoId: scope === "video" ? target.videoId : null, categoryId: target.categoryId, status: "pending" });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send your request. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-navy-850 p-0 text-white shadow-2xl backdrop:bg-black/70 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="border-b border-white/10 px-5 py-4 sm:px-6">
        <p className="text-[11px] font-semibold tracking-wide text-gold-400">REQUEST ACCESS</p>
        <h2 className="mt-1 text-lg font-semibold text-cream">{target.title}</h2>
        <p className="text-sm text-white/60">{target.categoryName}</p>
      </div>

      {sent ? (
        <div className="px-5 py-6 sm:px-6">
          <p className="text-lg font-semibold text-emerald-300">Request sent ✓</p>
          <p className="mt-2 text-sm text-white/80">
            The Udaan team will review it and get back to you{user ? ` at ${user.email}` : ""}. You&apos;ll be able to watch as soon as it&apos;s approved.
          </p>
          <button type="button" onClick={onClose} className="bg-gold mt-6 w-full rounded-lg py-3 font-semibold text-ink">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 px-5 py-5 sm:px-6">
          {user && (
            <div className="rounded-lg bg-white/5 px-4 py-3 text-sm">
              <p className="text-white/50">Requesting as</p>
              <p className="font-medium">{user.name}</p>
              <p className="text-white/70">{user.email}</p>
            </div>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-white/90">What do you need?</legend>
            <div className="space-y-2">
              {(
                [
                  ["video", "Only this video"],
                  ["course", `The whole ${target.categoryName} course`],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                    scope === value ? "border-gold-400 bg-gold-400/10" : "border-white/15 hover:bg-white/5"
                  }`}
                >
                  <input
                    type="radio"
                    name="scope"
                    value={value}
                    checked={scope === value}
                    onChange={() => setScope(value)}
                    className="accent-[var(--color-gold-400)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-white/90">Message (optional)</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Why do you need this? Anything we should know?"
              className="w-full rounded-lg border border-white/20 bg-navy-950 px-4 py-3 text-sm text-white placeholder:text-white/40 outline-none focus:border-gold-400"
            />
          </label>

          {error && <p role="alert" className="rounded-lg bg-red-500/15 px-4 py-2 text-sm text-red-200">{error}</p>}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-lg border border-white/20 px-5 py-3 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={sending} className="bg-gold rounded-lg px-5 py-3 text-sm font-semibold text-ink disabled:opacity-60">
              {sending ? "Sending…" : "Send request"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
