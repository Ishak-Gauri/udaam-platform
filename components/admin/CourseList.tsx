"use client";

import { useEffect, useState } from "react";
import { apiRequest, type Pagination } from "@/lib/api";
import type { AdminCategory } from "@/types/admin";
import { Skeleton } from "./ui";

const PER_PAGE = 12;

/**
 * Left panel of Videos → "By course": a searchable, paged list of courses.
 * Picking a course filters the video table next to it. Works the same with 4 or 4,000 courses.
 * Hidden on phones/tablets, where the "All courses" dropdown above the table does the same job.
 */
export function CourseList({
  selectedId,
  onSelect,
  totalVideos,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  totalVideos: number | null;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [items, setItems] = useState<AdminCategory[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === searchInput ? q : { search: searchInput, page: 1 })), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ page: String(query.page), limit: String(PER_PAGE) });
    if (query.search) p.set("search", query.search);
    apiRequest<AdminCategory[]>(`/admin/categories?${p}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.data);
        setPagination(r.pagination ?? null);
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [query]);

  const row = (active: boolean) =>
    `flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition ${
      active ? "bg-slate-100 font-medium shadow-[inset_2px_0_0_var(--color-navy-900)]" : "hover:bg-slate-50"
    }`;

  return (
    <aside className="hidden flex-col overflow-hidden rounded-xl lg:flex border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-3">
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Courses {pagination ? `(${pagination.total.toLocaleString("en-IN")})` : ""}
        </p>
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Find a course…"
          aria-label="Find a course"
          className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
        />
      </div>

      <ul className="flex-1 divide-y divide-slate-100" role="listbox" aria-label="Courses">
        <li role="option" aria-selected={selectedId === ""}>
          <button type="button" onClick={() => onSelect("")} className={row(selectedId === "")}>
            <span className="size-2 shrink-0 rounded-[2px] bg-slate-400" aria-hidden />
            <span className="flex-1">All courses</span>
            {totalVideos !== null && selectedId === "" && (
              <span className="tabular-nums text-xs text-slate-500">{totalVideos.toLocaleString("en-IN")}</span>
            )}
          </button>
        </li>
        {!items
          ? [0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="px-4 py-2.5">
                <Skeleton className="h-5" />
              </li>
            ))
          : items.map((c) => {
              const active = selectedId === String(c.id);
              return (
                <li key={c.id} role="option" aria-selected={active}>
                  <button type="button" onClick={() => onSelect(String(c.id))} className={row(active)}>
                    <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: c.color }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${active ? "font-medium text-ink" : ""}`}>{c.name}</span>
                      {!c.isActive && <span className="text-[11px] text-slate-400">Hidden on website</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-xs text-slate-500" title={`${c.publishedCount} published of ${c.videoCount}`}>
                      {c.publishedCount}/{c.videoCount}
                    </span>
                  </button>
                </li>
              );
            })}
        {items && items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No courses found</li>}
      </ul>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-xs text-slate-600">
          <button
            type="button"
            disabled={query.page <= 1}
            onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
            className="rounded-md px-2.5 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-40"
          >
            ‹ Prev
          </button>
          <span className="tabular-nums">
            {query.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={query.page >= pagination.totalPages}
            onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
            className="rounded-md px-2.5 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-40"
          >
            Next ›
          </button>
        </div>
      )}
    </aside>
  );
}
