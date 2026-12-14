"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { DashboardData } from "@/types/admin";
import { canManage, useAdmin } from "./AdminShell";
import { Badge, ColorChip, ErrorState, Skeleton, formatDate } from "./ui";

export function DashboardView() {
  const admin = useAdmin();
  const manage = canManage(admin.role);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    api<DashboardData>("/admin/dashboard")
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const n = (v: number) => v.toLocaleString("en-IN");

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-700">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
            Welcome back, {admin.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">Courses, videos, users and requests at a glance.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/categories" className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-50">
            Manage courses
          </Link>
          <Link href="/admin/videos?new=1" className="bg-gold inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold">
            + Upload video
          </Link>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* KPI strip: one card, divided cells */}
          <section
            aria-label="Key numbers"
            className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:grid-cols-3 sm:divide-y-0 xl:grid-cols-5"
          >
            <Kpi label="Courses" value={n(data.counts.categories)} sub={`${n(data.counts.activeCategories)} visible`} href="/admin/categories" accent="bg-blue-600" />
            <Kpi label="Videos" value={n(data.counts.videos)} sub={`${n(data.counts.published)} published`} href="/admin/videos" accent="bg-emerald-600" />
            <Kpi label="Drafts" value={n(data.counts.drafts)} sub="Not on the website" href="/admin/videos?status=draft" accent="bg-amber-500" />
            <Kpi label="Users" value={n(data.counts.users)} sub={`${n(data.counts.activeUsers)} active`} href={manage ? "/admin/users" : undefined} accent="bg-violet-600" />
            <Kpi
              label="Pending requests"
              value={n(data.counts.pendingRequests)}
              sub={data.counts.pendingRequests ? "Waiting for review" : "All caught up"}
              href={manage ? "/admin/requests" : undefined}
              accent={data.counts.pendingRequests ? "bg-red-500" : "bg-slate-400"}
              highlight={data.counts.pendingRequests > 0}
            />
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            {/* Top courses */}
            <Panel
              title="Top courses"
              subtitle="By number of videos"
              action={<Link href="/admin/categories" className="text-sm font-medium text-gold-700 hover:underline">All {n(data.counts.categories)} courses →</Link>}
            >
              {data.perCategory.length === 0 ? (
                <Empty text="No courses yet." />
              ) : (
                <div>
                  <table className="data-table fit flat text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium sm:px-5">Course</th>
                        <th className="w-[76px] px-3 py-2.5 text-right font-medium">Videos</th>
                        <th className="hidden w-[150px] px-3 py-2.5 font-medium sm:table-cell">Published</th>
                        <th className="w-[76px] px-4 py-2.5 text-right font-medium sm:px-5">Users</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.perCategory.map((c) => {
                        const pct = c.total ? Math.round((c.published / c.total) * 100) : 0;
                        return (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 [overflow-wrap:normal] sm:px-5">
                              <Link href={`/admin/videos?categoryId=${c.id}`} className="flex min-w-0 items-center gap-2.5 hover:underline" title={c.name}>
                                <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: c.color }} aria-hidden />
                                <span className="truncate font-medium">{c.name}</span>
                                {!c.isActive && <Badge tone="slate">Hidden</Badge>}
                              </Link>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{n(c.total)}</td>
                            <td className="hidden px-3 py-2.5 sm:table-cell">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 overflow-hidden xl:w-20 rounded-full bg-slate-100" aria-hidden>
                                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: c.color }} />
                                </div>
                                <span className="tabular-nums text-xs text-slate-500">{pct}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">{n(c.users)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* Pending requests */}
            <Panel
              title="Pending access requests"
              subtitle={`${n(data.counts.pendingRequests)} waiting`}
              action={manage && <Link href="/admin/requests" className="text-sm font-medium text-gold-700 hover:underline">Review all →</Link>}
            >
              {data.latestRequests.length === 0 ? (
                <Empty text="No pending requests. 🎉" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.latestRequests.map((r) => (
                    <li key={r.id} className="flex items-start gap-3 px-5 py-3">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-navy-800 text-xs font-semibold uppercase text-gold-200">
                        {r.user.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">
                          <span className="font-medium">{r.user.name}</span>{" "}
                          <span className="text-slate-500">wants {r.scope === "video" ? "a video" : "the course"}</span>
                        </p>
                        <p className="truncate text-xs text-slate-500">{r.scope === "video" && r.video ? r.video.title : r.course.name}</p>
                        <div className="mt-1">
                          <ColorChip color={r.course.color}>{r.course.name}</ColorChip>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            {/* Recent videos */}
            <Panel
              title="Recently added videos"
              action={<Link href="/admin/videos" className="text-sm font-medium text-gold-700 hover:underline">All videos →</Link>}
            >
              {data.recentVideos.length === 0 ? (
                <Empty text="No videos yet." />
              ) : (
                <div>
                  <table className="data-table fit flat text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium sm:px-5">Video</th>
                        <th className="hidden w-[104px] px-3 py-2.5 font-medium sm:table-cell">Status</th>
                        <th className="w-[112px] px-4 py-2.5 text-right font-medium sm:px-5">Added</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentVideos.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 sm:px-5">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="hidden aspect-video w-14 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100 sm:grid sm:place-items-center">
                                {v.thumbnailUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={v.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
                                ) : (
                                  <PlayGlyph />
                                )}
                              </div>
                              <div className="min-w-0 [overflow-wrap:normal]">
                                <p className="line-clamp-2 font-medium leading-snug" title={v.title}>{v.title}</p>
                                <div className="mt-1"><ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip></div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-3 py-2.5 sm:table-cell">
                            <Badge tone={v.status === "published" ? "green" : "amber"}>{v.status === "published" ? "Published" : "Draft"}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-500 sm:px-5">{formatDate(v.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* Activity */}
            <Panel title="Recent activity" subtitle="Changes made in the admin panel">
              {data.activity.length === 0 ? (
                <Empty text="No activity yet. Uploads, approvals and edits will show here." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.activity.map((a) => (
                    <li key={a.id} className="flex gap-3 px-5 py-3 text-sm">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-slate-300" aria-hidden />
                      <p className="min-w-0 flex-1">
                        <span className="font-medium">{a.who}</span> {a.what}
                        {a.subject && <span className="text-slate-600"> “{a.subject}”</span>}
                        <span className="block text-xs text-slate-400">
                          {new Date(a.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

// ---- Pieces --------------------------------------------------------------------

function Kpi({
  label,
  value,
  sub,
  href,
  accent,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  href?: string;
  accent: string;
  highlight?: boolean;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
        <span className={`size-2 rounded-full ${accent}`} aria-hidden />
        {label}
      </span>
      <span className={`mt-2 block text-2xl font-semibold tabular-nums sm:text-3xl ${highlight ? "text-red-600" : "text-ink"}`}>{value}</span>
      <span className="mt-0.5 block text-xs text-slate-500">{sub}</span>
    </>
  );
  return href ? (
    <Link href={href} className="block px-5 py-4 transition hover:bg-slate-50">
      {body}
    </Link>
  ) : (
    <div className="px-5 py-4">{body}</div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-5 py-10 text-center text-sm text-slate-500">{text}</p>;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <Skeleton className="h-24" />
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

/** Neutral placeholder when a video has no thumbnail. */
function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 text-slate-400" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}
