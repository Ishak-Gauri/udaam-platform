"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, api, type Pagination } from "@/lib/api";
import type { AdminVideo, CategoryOption } from "@/types/admin";
import { canManage, useAdmin } from "./AdminShell";
import {
  ActionButton,
  Badge,
  Button,
  Card,
  ColorChip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Pager,
  Skeleton,
  PageHeader,
  actionLinkClass,
  formatBytes,
  formatDate,
  formatDuration,
  useToast,
} from "./ui";
import { CourseSections } from "./CourseSections";
import { VideoForm } from "./VideoForm";

type Sort = "newest" | "oldest" | "title" | "duration";
type Filters = {
  search: string;
  categoryId: string;
  status: "" | "draft" | "published";
  sort: Sort;
  page: number;
  limit: number;
};

function initialFilters(): Filters {
  // This view only mounts in the browser (after the admin session check).
  const q = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const status = q.get("status");
  return {
    search: "",
    categoryId: q.get("categoryId") ?? "",
    status: status === "draft" || status === "published" ? status : "",
    sort: "newest",
    page: 1,
    limit: 12,
  };
}

export function VideosView() {
  const admin = useAdmin();
  const manage = canManage(admin.role);
  const toast = useToast();

  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [searchInput, setSearchInput] = useState("");
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [items, setItems] = useState<AdminVideo[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminVideo | "new" | null>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") ? "new" : null,
  );
  const [deleting, setDeleting] = useState<AdminVideo | null>(null);
  const [uploadCategory, setUploadCategory] = useState("");
  // Row selection for bulk actions (current page only).
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDelete, setBulkDelete] = useState(false);
  // "list" = one table for all videos; "courses" = a coloured section per course.
  const [view, setView] = useState<"list" | "courses">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("categoryId") ? "list" : "courses",
  );
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api<CategoryOption[]>("/admin/categories/options").then(setCategories).catch(() => undefined);
  }, []);

  // Debounce the search box; the server filters, so 10,000+ videos stay fast.
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit), sort: filters.sort });
    if (filters.search) q.set("search", filters.search);
    if (filters.categoryId) q.set("categoryId", filters.categoryId);
    if (filters.status) q.set("status", filters.status);
    apiRequest<AdminVideo[]>(`/admin/videos?${q}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.data);
        setPagination(r.pagination ?? null);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [filters, reloadKey]);

  const reload = useCallback(() => {
    setSelected(new Set());
    setReloadKey((k) => k + 1);
  }, []);

  const toggleOne = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allOnPage = !!items?.length && items.every((v) => selected.has(v.id));
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(items?.map((v) => v.id) ?? []));

  async function runBulk(action: "publish" | "unpublish" | "delete") {
    setBulkBusy(true);
    try {
      const r = await api<{ done: number; skipped: { id: number; reason: string }[] }>("/admin/videos/bulk", {
        method: "POST",
        json: { ids: [...selected], action },
      });
      const verb = action === "delete" ? "deleted" : action === "publish" ? "published" : "moved to drafts";
      toast(r.skipped.length ? "error" : "success",
        `${r.done} video${r.done === 1 ? "" : "s"} ${verb}` +
          (r.skipped.length ? ` · ${r.skipped.length} skipped (${r.skipped[0]?.reason})` : ""));
      setBulkDelete(false);
      reload();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  }
  const update = (patch: Partial<Filters>) => {
    setLoading(true);
    setSelected(new Set());
    setFilters((f) => ({ ...f, ...patch }));
  };

  async function setStatus(v: AdminVideo, status: AdminVideo["status"]) {
    try {
      const updated = await api<AdminVideo>(`/admin/videos/${v.id}/status`, { method: "PATCH", json: { status } });
      setItems((list) => list?.map((x) => (x.id === v.id ? updated : x)) ?? null);
      toast("success", status === "published" ? "Published — now visible on the website" : "Moved to drafts");
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/admin/videos/${deleting.id}`, { method: "DELETE" });
      toast("success", "Video deleted");
      setDeleting(null);
      reload();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const openUpload = (categoryId = filters.categoryId) => {
    setUploadCategory(categoryId);
    setEditing("new");
  };
  const currentCourse = categories.find((c) => String(c.id) === filters.categoryId);

  const control =
    "h-11 rounded-lg border border-slate-300 bg-white px-3 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30";

  const actions = (v: AdminVideo) => (
    <>
      <ActionButton tone="edit" onClick={() => setEditing(v)}>Edit</ActionButton>
      {v.videoUrl && (
        <a href={v.videoUrl} target="_blank" rel="noopener noreferrer" className={actionLinkClass("view")}>
          Preview
        </a>
      )}
      {manage &&
        (v.status === "published" ? (
          <ActionButton tone="unpublish" onClick={() => setStatus(v, "draft")}>Unpublish</ActionButton>
        ) : (
          <ActionButton
            tone="publish"
            onClick={() => setStatus(v, "published")}
            disabled={!v.hasVideoFile}
            title={v.hasVideoFile ? undefined : "Upload a video file first"}
          >
            Publish
          </ActionButton>
        ))}
      {manage && <ActionButton tone="delete" onClick={() => setDeleting(v)}>Delete</ActionButton>}
    </>
  );

  const thumb = (v: AdminVideo, className: string) => (
    <div className={`relative shrink-0 overflow-hidden rounded-md bg-navy-800 ${className}`}>
      {v.thumbnailUrl ? (
        // Thumbnails come from the API server; a plain <img> avoids Next image config for it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={v.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="grid size-full place-items-center text-[10px] text-white/50">No image</div>
      )}
      <span className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: v.categoryColor }} aria-hidden />
    </div>
  );

  return (
    <>
      <PageHeader
        title="Videos"
        description="Upload videos, put them in a course and publish them to the website."
        action={
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1" role="tablist" aria-label="View">
              {(["courses", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === v ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                >
                  {v === "courses" ? "By course" : "All videos"}
                </button>
              ))}
            </div>
            <Button onClick={() => openUpload()}>+ Upload video</Button>
          </div>
        }
      />

      {/* Course colour legend / quick filter */}
      {categories.length > 0 && view === "list" && (
        <div className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <button
            type="button"
            onClick={() => update({ categoryId: "", page: 1 })}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
              filters.categoryId === "" ? "bg-ink text-white ring-ink" : "bg-white text-slate-600 ring-slate-300"
            }`}
          >
            All courses
          </button>
          {categories.map((c) => {
            const on = filters.categoryId === String(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => update({ categoryId: on ? "" : String(c.id), page: 1 })}
                className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition"
                style={
                  on
                    ? { backgroundColor: c.color, color: "#fff" }
                    : { backgroundColor: `${c.color}14`, color: c.color, boxShadow: `inset 0 0 0 1px ${c.color}55` }
                }
                aria-pressed={on}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Banner for the selected course */}
      {view === "list" && currentCourse && (
        <div
          className="mb-4 flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ backgroundColor: `${currentCourse.color}14`, boxShadow: `inset 0 0 0 1px ${currentCourse.color}40` }}
        >
          <p className="text-sm">
            Showing videos in{" "}
            <strong style={{ color: currentCourse.color }}>{currentCourse.name}</strong>
            {pagination && ` · ${pagination.total.toLocaleString("en-IN")} total`}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => openUpload(String(currentCourse.id))}>+ Upload to {currentCourse.name}</Button>
            <Button size="sm" variant="secondary" onClick={() => update({ categoryId: "", page: 1 })}>Show all</Button>
          </div>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by title or topic…"
          aria-label="Search videos"
          className={`${control} w-full sm:col-span-2 lg:col-span-1`}
        />
        <select
          aria-label="Filter by course"
          value={filters.categoryId}
          onChange={(e) => update({ categoryId: e.target.value, page: 1 })}
          className={control}
        >
          <option value="">All courses</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => update({ status: e.target.value as Filters["status"], page: 1 })}
          className={control}
        >
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
        <select
          aria-label="Sort"
          value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as Sort, page: 1 })}
          className={control}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="title">Title A–Z</option>
          <option value="duration">Longest first</option>
        </select>
      </div>

      {view === "courses" ? (
        <CourseSections
          categories={filters.categoryId ? categories.filter((c) => String(c.id) === filters.categoryId) : categories}
          search={filters.search}
          status={filters.status}
          reloadKey={reloadKey}
          onOpenCourse={(id) => {
            update({ categoryId: String(id), page: 1 });
            setView("list");
          }}
          onUploadTo={(id) => openUpload(String(id))}
          onEdit={(v) => setEditing(v)}
        />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !items ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No videos found"
          text="Try another filter, or upload your first video."
          action={<Button onClick={() => openUpload()}>+ Upload video</Button>}
        />
      ) : (
        <div className={`transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {manage && selected.size > 0 && (
            <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-navy-900 px-4 py-3 text-white shadow-lg">
              <span className="mr-2 text-sm font-medium">{selected.size} selected</span>
              <ActionButton tone="publish" onClick={() => runBulk("publish")} disabled={bulkBusy}>Publish</ActionButton>
              <ActionButton tone="unpublish" onClick={() => runBulk("unpublish")} disabled={bulkBusy}>Unpublish</ActionButton>
              <ActionButton tone="delete" onClick={() => setBulkDelete(true)} disabled={bulkBusy}>Delete</ActionButton>
              <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-sm text-white/70 hover:text-white">
                Clear
              </button>
            </div>
          )}
          {/* Phones: cards */}
          <ul className="space-y-3 md:hidden">
            {items.map((v) => (
              <li key={v.id}>
                <Card className={`p-3 ${selected.has(v.id) ? "ring-2 ring-gold-400" : ""}`}>
                  <div className="flex gap-3">
                    {manage && (
                      <input
                        type="checkbox"
                        checked={selected.has(v.id)}
                        onChange={() => toggleOne(v.id)}
                        aria-label={`Select ${v.title}`}
                        className="mt-1 size-4 shrink-0 accent-[var(--color-gold-500)]"
                      />
                    )}
                    {thumb(v, "aspect-video w-28 sm:w-32")}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip>
                        <Badge tone={v.status === "published" ? "green" : "amber"}>
                          {v.status === "published" ? "Published" : "Draft"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {v.durationSec ? formatDuration(v.durationSec) : "—"} · {v.hasVideoFile ? formatBytes(v.fileSizeBytes) : "No file"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">{actions(v)}</div>
                </Card>
              </li>
            ))}
          </ul>

          {/* Tablet/desktop: table */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {manage && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allOnPage}
                        onChange={toggleAll}
                        aria-label="Select all videos on this page"
                        className="size-4 accent-[var(--color-gold-500)]"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 font-medium">Video</th>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Length</th>
                  <th className="px-4 py-3 font-medium">File</th>
                  <th className="px-4 py-3 font-medium">Added</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((v) => (
                  <tr key={v.id} className={`align-middle hover:bg-slate-50/70 ${selected.has(v.id) ? "bg-cream/60" : ""}`}>
                    {manage && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(v.id)}
                          onChange={() => toggleOne(v.id)}
                          aria-label={`Select ${v.title}`}
                          className="size-4 accent-[var(--color-gold-500)]"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {thumb(v, "aspect-video w-24")}
                        <div className="min-w-0 max-w-[280px]">
                          <p className="line-clamp-2 font-medium">{v.title}</p>
                          <p className="truncate text-xs text-slate-500">{v.topic || `/${v.slug}`}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={v.status === "published" ? "green" : "amber"}>
                        {v.status === "published" ? "Published" : "Draft"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{v.durationSec ? formatDuration(v.durationSec) : "—"}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {v.hasVideoFile ? formatBytes(v.fileSizeBytes) : <span className="text-red-600">No file</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(v.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">{actions(v)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {pagination && (
            <Pager
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={filters.limit}
              onChange={(page) => update({ page })}
              onLimitChange={(limit) => update({ limit, page: 1 })}
            />
          )}
        </div>
      )}

      {editing && (
        <VideoForm
          key={editing === "new" ? "new" : editing.id}
          videoId={editing === "new" ? null : editing.id}
          defaultCategoryId={editing === "new" ? uploadCategory : undefined}
          categories={categories}
          canPublish={manage}
          onClose={() => setEditing(null)}
          onSaved={(isNew) => {
            toast("success", isNew ? "Video uploaded" : "Video saved");
            setEditing(null);
            reload();
          }}
        />
      )}

      <ConfirmDialog
        open={bulkDelete}
        title={`Delete ${selected.size} video${selected.size === 1 ? "" : "s"}?`}
        message="This permanently deletes the selected videos and their files. Users will no longer be able to watch them."
        confirmLabel="Delete all"
        loading={bulkBusy}
        onConfirm={() => runBulk("delete")}
        onClose={() => setBulkDelete(false)}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete video?"
        message={
          <>
            This permanently deletes <strong>{deleting?.title}</strong> and its video file. Users will no longer be able to
            watch it.
          </>
        }
        loading={busy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
