"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { DashboardData } from "@/types/admin";
import { useAdmin } from "./AdminShell";
import { Badge, Card, ErrorState, PageHeader, Skeleton, formatDate } from "./ui";

export function DashboardView() {
  const admin = useAdmin();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<DashboardData>("/admin/dashboard")
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    let alive = true;
    api<DashboardData>("/admin/dashboard")
      .then((d) => alive && setData(d))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const firstName = admin.name.split(" ")[0];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Here's what's happening across your courses, videos and users."
        action={
          <Link href="/admin/videos?new=1" className="bg-gold inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold">
            + Upload video
          </Link>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          {data.counts.pendingRequests > 0 && (
            <Link
              href="/admin/requests"
              className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900 hover:bg-amber-100"
            >
              <span>
                <strong>{data.counts.pendingRequests}</strong> access request{data.counts.pendingRequests === 1 ? "" : "s"} waiting for
                your review
              </span>
              <span className="text-sm font-semibold">Review →</span>
            </Link>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Courses" value={data.counts.categories} note={`${data.counts.activeCategories} active`} href="/admin/categories" />
            <Stat label="Total videos" value={data.counts.videos} note={`${data.counts.published} published`} href="/admin/videos" />
            <Stat label="Drafts" value={data.counts.drafts} note="Not visible on the website" href="/admin/videos?status=draft" />
            <Stat label="Users" value={data.counts.users} note={`${data.counts.activeUsers} active`} href="/admin/users" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-5 sm:p-6">
              <h2 className="font-semibold">Videos per course</h2>
              <p className="text-sm text-slate-500">Published vs. total</p>
              <PerCategoryChart rows={data.perCategory} />
            </Card>

            <Card className="p-5 sm:p-6">
              <h2 className="font-semibold">Recent activity</h2>
              {data.activity.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">No activity yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {data.activity.map((a) => (
                    <li key={a.id} className="flex gap-3 text-sm">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold-500" aria-hidden />
                      <p className="min-w-0">
                        <span className="font-medium">{a.who}</span> {a.what}
                        {a.subject && <span className="text-slate-600"> “{a.subject}”</span>}
                        <span className="block text-xs text-slate-400">{new Date(a.at).toLocaleString("en-IN")}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 sm:px-6">
              <h2 className="font-semibold">Recently added videos</h2>
              <Link href="/admin/videos" className="text-sm font-medium text-gold-700 hover:underline">
                View all
              </Link>
            </div>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {data.recentVideos.map((v) => (
                <li key={v.id} className="flex items-center gap-4 px-5 py-3 sm:px-6">
                  <div className="h-11 w-18 shrink-0 overflow-hidden rounded-md bg-slate-200">
                    {v.thumbnailUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={v.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{v.title}</p>
                    <p className="text-xs text-slate-500">
                      {v.categoryName} · {formatDate(v.createdAt)}
                    </p>
                  </div>
                  <Badge tone={v.status === "published" ? "green" : "amber"}>{v.status}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}

function Stat({ label, value, note, href }: { label: string; value: number; note: string; href: string }) {
  return (
    <Link href={href} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-gold-400">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-slate-500 group-hover:text-gold-700">{note}</p>
    </Link>
  );
}

function PerCategoryChart({ rows }: { rows: DashboardData["perCategory"] }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  if (rows.length === 0) return <p className="mt-4 text-sm text-slate-500">No courses yet.</p>;
  return (
    <ul className="mt-5 space-y-4">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="font-medium">{r.name}</span>
            <span className="tabular-nums text-slate-500">
              {r.published} / {r.total}
            </span>
          </div>
          <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${r.published} of ${r.total} published`}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-gold-300" style={{ width: `${(r.total / max) * 100}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-gold-500" style={{ width: `${(r.published / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
