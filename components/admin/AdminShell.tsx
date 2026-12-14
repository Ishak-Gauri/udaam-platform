"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/site/Logo";
import { CloseIcon, MenuIcon } from "@/components/site/icons";
import { api, ApiError } from "@/lib/api";
import type { AdminRole, AdminUser } from "@/types/admin";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { ProfileDialog } from "./ProfileDialog";
import { Spinner, ToastProvider } from "./ui";

// ---- Current admin context -------------------------------------------------

const AdminCtx = createContext<AdminUser | null>(null);

export function useAdmin(): AdminUser {
  const a = useContext(AdminCtx);
  if (!a) throw new Error("useAdmin must be used inside AdminShell");
  return a;
}

/** The panel has one kind of admin (database/013_single_admin.sql), with full access. */
export function canManage(role: AdminRole) {
  return role === "super_admin" || role === "admin";
}

// ---- Pending access-request count (badge in the menu) -----------------------

const pendingListeners = new Set<() => void>();
/** Call after approving/rejecting so the menu badge updates immediately. */
export function refreshPendingCount() {
  pendingListeners.forEach((fn) => fn());
}

// ---- Navigation -------------------------------------------------------------

const NAV = [
  { href: "/admin", label: "Dashboard", icon: DashboardIcon, managerOnly: false },
  { href: "/admin/categories", label: "Courses", icon: FolderIcon, managerOnly: false },
  { href: "/admin/videos", label: "Videos", icon: VideoIcon, managerOnly: false },
  { href: "/admin/home-page", label: "Home page", icon: HomeIcon, managerOnly: false },
  { href: "/admin/users", label: "Users & access", icon: UsersIcon, managerOnly: true },
  { href: "/admin/requests", label: "Access requests", icon: InboxIcon, managerOnly: true },
];

// Only one role exists now ("admin"); old names are shown the same way.
const ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: "Admin",
  admin: "Admin",
  editor: "Admin",
};

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Read once on the client. The first render is a spinner either way, so no hydration mismatch.
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem("udaan-admin-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const [pending, setPending] = useState(0);
  const [pendingTick, setPendingTick] = useState(0);

  // Pending requests badge: refresh on navigation, every minute, and after approve/reject.
  useEffect(() => {
    const bump = () => setPendingTick((t) => t + 1);
    pendingListeners.add(bump);
    const timer = setInterval(bump, 60_000);
    return () => {
      pendingListeners.delete(bump);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!admin || !canManage(admin.role)) return;
    let alive = true;
    api<{ pending: number }>("/admin/access-requests/pending-count")
      .then((r) => alive && setPending(r.pending))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [admin, pathname, pendingTick]);

  // Guard: every admin page needs a valid admin session.
  useEffect(() => {
    let alive = true;
    api<{ admin: AdminUser }>("/auth/me")
      .then((r) => alive && setAdmin(r.admin))
      .catch((err: unknown) => {
        if (!alive) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
        } else {
          setError(err instanceof Error ? err.message : "Could not load your account");
        }
      });
    return () => {
      alive = false;
    };
  }, [router, pathname]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem("udaan-admin-collapsed", c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  }

  const [accountOpen, setAccountOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  useEffect(() => {
    if (!accountOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest("[data-account-menu]")) setAccountOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [accountOpen]);

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/admin/login");
  }

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-50 p-6 text-center text-ink">
        <div>
          <p className="font-semibold">Can&apos;t open the admin panel</p>
          <p className="mt-1 text-sm text-slate-500">{error}</p>
          <button onClick={() => location.reload()} className="bg-gold mt-4 rounded-lg px-4 py-2 text-sm font-semibold">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-50 text-slate-500">
        <Spinner className="size-7" />
      </div>
    );
  }

  const items = NAV.filter((n) => !n.managerOnly || canManage(admin.role));
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const navList = (compact: boolean, onNavigate?: () => void) => (
    <ul className="space-y-1">
      {items.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onNavigate}
            title={compact ? label : undefined}
            aria-current={isActive(href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition ${
              isActive(href)
                ? "bg-white/10 font-medium text-gold-200"
                : "text-white/75 hover:bg-white/5 hover:text-white"
            } ${compact ? "justify-center" : ""}`}
          >
            <span className="relative">
              <Icon className="size-5 shrink-0" />
              {href === "/admin/requests" && pending > 0 && compact && (
                <span className="absolute -right-1.5 -top-1.5 size-2.5 rounded-full bg-red-500" aria-hidden />
              )}
            </span>
            {!compact && <span className="flex-1">{label}</span>}
            {!compact && href === "/admin/requests" && pending > 0 && (
              <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${pending} pending`}>
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <AdminCtx.Provider value={admin}>
      <ToastProvider>
        <div className="min-h-dvh bg-slate-50 text-ink">
          {/* Desktop sidebar */}
          <aside
            className={`fixed inset-y-0 left-0 z-30 hidden flex-col bg-navy-900 px-3 py-5 transition-[width] duration-200 lg:flex ${
              collapsed ? "w-[76px]" : "w-64"
            }`}
          >
            <div className={`mb-8 flex items-center ${collapsed ? "justify-center" : "justify-between px-2"}`}>
              {!collapsed && <Logo width={104} href="/admin" />}
              <button
                type="button"
                onClick={toggleCollapsed}
                className="grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                <MenuIcon className="size-5" />
              </button>
            </div>
            <nav aria-label="Admin">{navList(collapsed)}</nav>
            <div className="mt-auto space-y-1 border-t border-white/10 pt-4">
              <Link
                href="/videos"
                target="_blank"
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/70 hover:bg-white/5 hover:text-white ${collapsed ? "justify-center" : ""}`}
                title="View website"
              >
                <ExternalIcon className="size-5 shrink-0" />
                {!collapsed && "View website"}
              </Link>
            </div>
          </aside>

          {/* Mobile drawer */}
          <div className={`fixed inset-0 z-40 lg:hidden ${drawer ? "" : "pointer-events-none"}`} aria-hidden={!drawer}>
            <div
              className={`absolute inset-0 bg-black/50 transition-opacity ${drawer ? "opacity-100" : "opacity-0"}`}
              onClick={() => setDrawer(false)}
            />
            <aside
              className={`absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-navy-900 px-4 py-5 transition-transform ${
                drawer ? "translate-x-0" : "-translate-x-full"
              }`}
            >
              <div className="mb-8 flex items-center justify-between">
                <Logo width={100} href="/admin" />
                <button
                  type="button"
                  onClick={() => setDrawer(false)}
                  className="grid size-10 place-items-center rounded-lg text-white/80"
                  aria-label="Close menu"
                  tabIndex={drawer ? 0 : -1}
                >
                  <CloseIcon className="size-5" />
                </button>
              </div>
              <nav aria-label="Admin mobile">{navList(false, () => setDrawer(false))}</nav>
              <Link href="/videos" target="_blank" className="mt-auto px-3 py-2.5 text-sm text-white/70">
                View website ↗
              </Link>
            </aside>
          </div>

          {/* Main column */}
          <div className={`min-w-0 overflow-x-clip transition-[padding] duration-200 ${collapsed ? "lg:pl-[76px]" : "lg:pl-64"}`}>
            <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawer(true)}
                  className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
                  aria-label="Open menu"
                >
                  <MenuIcon className="size-5" />
                </button>
                <p className="hidden text-sm text-slate-500 sm:block">Udaan Admin</p>
              </div>
              <div className="relative" data-account-menu>
                <button
                  type="button"
                  onClick={() => setAccountOpen((o) => !o)}
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-100"
                >
                  <span className="hidden text-right leading-tight sm:block">
                    <span className="block max-w-[220px] truncate text-sm font-medium">{admin.name || admin.username}</span>
                    <span className="block max-w-[220px] truncate text-xs text-slate-500">{admin.email}</span>
                  </span>
                  <span className="bg-gold grid size-9 place-items-center rounded-full text-sm font-semibold uppercase">
                    {initialsOf(admin.name || admin.username)}
                  </span>
                  <svg viewBox="0 0 20 20" className="size-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {accountOpen && (
                  <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="truncate text-sm font-medium text-ink">{admin.name || admin.username}</p>
                      <p className="truncate text-xs text-slate-500">{admin.email}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        <span className="font-semibold uppercase tracking-wide">{ROLE_LABEL[admin.role]}</span> · @{admin.username}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        setEditingProfile(true);
                      }}
                      className="block w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Edit profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        setChangingPassword(true);
                      }}
                      className="block w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Change password
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={logout}
                      className="block w-full border-t border-slate-100 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </header>
            <main className="mx-auto min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
            {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
            {editingProfile && (
              <ProfileDialog admin={admin} onClose={() => setEditingProfile(false)} onSaved={(a) => setAdmin(a)} />
            )}
          </div>
        </div>
      </ToastProvider>
    </AdminCtx.Provider>
  );
}

/** "Ishak Gauri" → "IG", "ishak" → "I" */
function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "A"
  );
}

// ---- Icons -----------------------------------------------------------------

type P = { className?: string };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function HomeIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
      <path d="m10 12.5 4 2.5-4 2.5v-5Z" />
    </svg>
  );
}

function DashboardIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  );
}
function FolderIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    </svg>
  );
}
function VideoIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path d="m16 10 5-3v10l-5-3" />
    </svg>
  );
}
function UsersIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
    </svg>
  );
}
function InboxIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <path d="M3 13h5l1.5 3h5L16 13h5" />
      <path d="M5.5 5h13l2.5 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5Z" />
    </svg>
  );
}
function ExternalIcon(p: P) {
  return (
    <svg viewBox="0 0 24 24" {...stroke} {...p} aria-hidden>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}
