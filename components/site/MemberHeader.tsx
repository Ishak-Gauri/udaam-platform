"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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

  const activeCourses = user?.courses.filter((c) => c.active) ?? [];

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-navy-900/90 backdrop-blur supports-[backdrop-filter]:bg-navy-900/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:h-[84px] lg:px-10">
        <Logo width={100} priority href="/videos" className="lg:w-[118px]" />

        <div className="relative" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={user ? `Account menu for ${user.name}` : "Account menu"}
            className="grid size-11 place-items-center rounded-full border-2 border-gold-400 text-gold-300 transition hover:bg-gold-400/10 lg:size-[52px]"
          >
            <CapIcon className="size-5 lg:size-6" />
          </button>

          {open && user && (
            <div
              role="menu"
              className="absolute right-0 mt-3 w-[min(88vw,300px)] overflow-hidden rounded-xl border border-white/10 bg-navy-850 shadow-2xl"
            >
              <div className="border-b border-white/10 px-4 py-4">
                <p className="font-semibold text-cream">{user.name}</p>
                <p className="truncate text-sm text-white/60">{user.email}</p>
              </div>
              <div className="px-4 py-3">
                <p className="text-[11px] font-semibold tracking-wide text-gold-400">YOUR COURSES</p>
                {activeCourses.length === 0 && (user.videos?.length ?? 0) === 0 ? (
                  <p className="mt-2 text-sm text-white/60">No courses yet. Contact Udaan to get access.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {activeCourses.map((c) => (
                      <li key={c.categoryId}>
                        <Link
                          href={`/videos/${c.slug}`}
                          role="menuitem"
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-white/90 hover:bg-white/5"
                        >
                          <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                          {c.name}
                        </Link>
                      </li>
                    ))}
                    {(user.videos?.filter((v) => v.active).length ?? 0) > 0 && (
                      <li className="px-2 py-1.5 text-sm text-white/60">
                        + {user.videos.filter((v) => v.active).length} single video(s)
                      </li>
                    )}
                  </ul>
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

function CapIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z" />
      <path d="M6 11.3V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.7" />
      <path d="M22 9.5V14" />
    </svg>
  );
}
