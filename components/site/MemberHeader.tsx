"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { resetMemberSession, useMemberSession } from "@/components/videos/useMemberSession";
import { api } from "@/lib/api";
import { Logo } from "./Logo";

/**
 * Header for the logged-in member area (video library), as in the design:
 * Udaan logo on the left, a graduation-cap account button on the right.
 * The button opens a small menu with the user's name, their courses and Logout.
 */
export function MemberHeader() {
  const session = useMemberSession();
  const user = session.status === "member" ? session.user : null;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    await api("/member-auth/logout", { method: "POST", session: "member" }).catch(() => undefined);
    resetMemberSession();
    window.location.href = "/login";
  }

  const activeCourses = useMemo(() => user?.courses.filter((c) => c.active) ?? [], [user]);
  const singleVideos = user?.videos?.filter((v) => v.active).length ?? 0;
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);
  const shownCourses = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? activeCourses.filter((c) => words.every((w) => c.name.toLowerCase().includes(w))) : activeCourses;
  }, [activeCourses, q]);

  const firstName = user?.name.trim().split(/\s+/)[0] ?? "";
  const initials = (user?.name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  // Imported members may have a placeholder email — show their user ID instead.
  const subLine = user ? (user.email.endsWith("@legacy.udaan.local") ? `User ID: ${user.username.toUpperCase()}` : user.email) : "";

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-navy-900/90 backdrop-blur supports-[backdrop-filter]:bg-navy-900/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[84px] lg:px-10">
        <Logo width={100} priority href="/videos" className="lg:w-[118px]" />

        <div className="relative flex min-w-0 items-center gap-3" ref={ref}>
          {/* Name on the page (not only inside the menu) */}
          {user && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="hidden min-w-0 text-right sm:block"
              tabIndex={-1}
              aria-hidden
            >
              <span className="block text-[11px] font-medium uppercase tracking-wider text-gold-400">Welcome back</span>
              <span className="block max-w-[220px] truncate text-sm font-semibold text-cream lg:text-base">{user.name}</span>
            </button>
          )}
          {user && <span className="max-w-[110px] truncate text-sm font-medium text-cream sm:hidden">Hi, {firstName}</span>}

          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={user ? `Account menu for ${user.name}` : "Account menu"}
            className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-gold-400 text-gold-300 transition hover:bg-gold-400/10 lg:size-[52px]"
          >
            <CapIcon className="size-5 lg:size-6" />
          </button>

          {open && user && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-3 flex max-h-[min(78dvh,560px)] w-[min(92vw,340px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-navy-850 shadow-2xl"
            >
              {/* Profile */}
              <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
                <span className="bg-gold grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold text-ink" aria-hidden>
                  {initials || "U"}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-cream" title={user.name}>{user.name}</p>
                  <p className="truncate text-xs text-white/60" title={subLine}>{subLine}</p>
                </div>
              </div>

              {/* Courses — searchable and scrollable, works with 1,000+ */}
              <div className="flex min-h-0 flex-1 flex-col px-3 pt-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] font-semibold tracking-wider text-gold-400">YOUR COURSES</p>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums text-white/70">
                    {activeCourses.length.toLocaleString("en-IN")}
                  </span>
                </div>

                {activeCourses.length === 0 && singleVideos === 0 ? (
                  <p className="px-1 py-3 text-sm text-white/60">No courses yet. Contact Udaan to get access.</p>
                ) : (
                  <>
                    {activeCourses.length > 6 && (
                      <label className="relative mt-2 block">
                        <span className="sr-only">Search your courses</span>
                        <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                          <circle cx="9" cy="9" r="5.5" />
                          <path d="m13.5 13.5 3 3" strokeLinecap="round" />
                        </svg>
                        <input
                          value={q}
                          onChange={(e) => setQ(e.target.value)}
                          placeholder={`Search ${activeCourses.length.toLocaleString("en-IN")} courses…`}
                          className="h-9 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-gold-400/60"
                        />
                      </label>
                    )}
                    <ul className="-mx-1 mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-1 pb-2">
                      {shownCourses.slice(0, MENU_LIMIT).map((c) => (
                        <li key={c.categoryId}>
                          <Link
                            href={`/videos/${c.slug}`}
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm text-white/90 hover:bg-white/5"
                          >
                            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{c.name}</span>
                          </Link>
                        </li>
                      ))}
                      {q && shownCourses.length === 0 && <li className="px-2 py-3 text-sm text-white/50">No course matches “{q}”.</li>}
                      {shownCourses.length > MENU_LIMIT && (
                        <li className="px-2 py-2 text-xs text-white/50">
                          Showing {MENU_LIMIT} of {shownCourses.length.toLocaleString("en-IN")} — type to find a course.
                        </li>
                      )}
                    </ul>
                    {singleVideos > 0 && (
                      <p className="border-t border-white/10 px-1 py-2 text-xs text-white/60">
                        + {singleVideos} single video{singleVideos === 1 ? "" : "s"} unlocked
                      </p>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={logout}
                className="block w-full border-t border-white/10 px-4 py-3 text-left text-sm font-semibold text-red-300 hover:bg-white/5"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/** How many courses the menu renders at once (search finds the rest). */
const MENU_LIMIT = 60;

function CapIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z" />
      <path d="M6 11.3V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.7" />
      <path d="M22 9.5V14" />
    </svg>
  );
}
