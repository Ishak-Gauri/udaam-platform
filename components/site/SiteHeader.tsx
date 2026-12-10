"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { resetMemberSession, useMemberSession } from "@/components/videos/useMemberSession";
import { api } from "@/lib/api";
import { Logo } from "./Logo";
import { CloseIcon, MenuIcon } from "./icons";

const NAV = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Programs & Workshops", href: "/programs" },
  { label: "Videos", href: "/videos" },
  { label: "Contact Us", href: "/contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const session = useMemberSession();
  const member = session.status === "member" ? session.user : null;

  async function logout() {
    await api("/member-auth/logout", { method: "POST", session: "member" }).catch(() => undefined);
    resetMemberSession();
    window.location.href = "/login";
  }

  // Lock body scroll and allow Escape while the drawer is open.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-navy-900/90 backdrop-blur supports-[backdrop-filter]:bg-navy-900/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-[88px] lg:px-10">
        <Logo width={104} priority className="lg:w-[118px]" />

        <nav
          aria-label="Main"
          className="hidden items-center gap-1 rounded-full border border-gold-400/70 px-5 py-2.5 lg:flex xl:gap-3 xl:px-8"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`rounded-full px-2.5 py-1 text-[15px] transition-colors xl:text-base ${
                isActive(item.href) ? "text-gold-300" : "text-white/90 hover:text-gold-200"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-4">
          {member ? (
            <>
              <span className="hidden text-sm text-white/80 sm:inline lg:text-base">
                Hi, <span className="text-gold-200">{member.name.split(" ")[0]}</span>
              </span>
              <button
                type="button"
                onClick={logout}
                className="hidden rounded-full border border-white/30 px-4 py-1.5 text-sm text-white hover:bg-white/10 sm:inline-block lg:text-base"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className={`hidden rounded-full bg-cream px-4 py-1.5 text-sm font-medium text-ink transition hover:bg-gold-200 sm:inline-block lg:text-base ${
                session.status === "loading" ? "invisible" : ""
              }`}
            >
              Sign In
            </Link>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-full border border-gold-400/60 text-gold-300 lg:hidden"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-nav"
          >
            <MenuIcon className="size-5" />
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
      >
        <div
          className={`absolute inset-0 bg-black/60 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
          onClick={() => setOpen(false)}
        />
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className={`absolute right-0 top-0 flex h-dvh w-[82%] max-w-xs flex-col bg-navy-850 px-6 pb-8 pt-5 shadow-2xl transition-transform duration-200 ${
            open ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="mb-8 flex items-center justify-between">
            <Logo width={92} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid size-10 place-items-center rounded-full text-white/80 hover:text-white"
              aria-label="Close menu"
              tabIndex={open ? 0 : -1}
            >
              <CloseIcon className="size-5" />
            </button>
          </div>
          <ul className="space-y-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  tabIndex={open ? 0 : -1}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`block rounded-lg px-3 py-3 text-base ${
                    isActive(item.href) ? "bg-white/5 text-gold-300" : "text-white/90 hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-auto grid gap-3">
            {member ? (
              <>
                <p className="text-center text-sm text-white/70">Signed in as {member.name}</p>
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={logout}
                  className="rounded-full border border-white/20 py-3 text-center text-white"
                >
                  Logout
                </button>
              </>
            ) : (
              <Link
                href="/login"
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                className="bg-gold rounded-full py-3 text-center font-semibold text-ink"
              >
                Sign In
              </Link>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
