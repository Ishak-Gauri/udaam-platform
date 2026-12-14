"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, api, type Pagination } from "@/lib/api";
import type { AdminVideo, CategoryOption } from "@/types/admin";
import { CourseSelect } from "./CourseSelect";
import { canManage, useAdmin } from "./AdminShell";
import {
  ActionButton,
  Badge,
  RowMenu,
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
import { CourseList } from "./CourseList";
import { VideoForm } from "./VideoForm";
import { CourseFeaturedSummary, CourseVideoDialog, useCourseFeatured } from "./CourseVideoPicker";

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
  const courseFeatured = useCourseFeatured(currentCourse ? currentCourse.id : null);
  const [pickingFor, setPickingFor] = useState<{ id: number; name: string; slug?: string } | null>(null);

  /** Row action: make this video the course page video (or back to Automatic). */
  async function setCourseVideo(v: AdminVideo, on: boolean) {
    try {
      await api(`/admin/categories/${v.categoryId}/featured`, { method: "PUT", json: { videoId: on ? v.id : null } });
      // Only one featured video per course
      setItems((list) =>
        list?.map((x) => (x.categoryId === v.categoryId ? { ...x, isCourseFeatured: on && x.id === v.id } : x)) ?? null,
      );
      if (currentCourse?.id === v.categoryId) courseFeatured.reload();
      toast("success", on ? `Now the course page video of ${v.categoryName}` : `${v.categoryName} course page is back to Automatic`);
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }
  const courseVideoItem = (v: AdminVideo) =>
    v.isCourseFeatured
      ? { label: "Remove as course page video", onClick: () => setCourseVideo(v, false) }
      : {
          label: "Set as course page video",
          onClick: () => setCourseVideo(v, true),
          disabled: v.status !== "published" || !v.hasVideoFile,
          title: v.status !== "published" || !v.hasVideoFile ? "Publish the video (with a file or link) first" : undefined,
        };
  const courseVideoTag = (v: AdminVideo) =>
    v.isCourseFeatured ? (
      <span className="mt-1 inline-flex items-center gap-1 rounded border border-gold-400/60 px-1.5 py-px text-[11px] font-semibold uppercase tracking-wide text-gold-700">
        <svg viewBox="0 0 20 20" className="size-3" fill="currentColor" aria-hidden><path d="m10 1.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8L10 1.8Z" /></svg>
        Course page video
      </span>
    ) : null;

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
      {manage && (v.isCourseFeatured || (v.status === "published" && v.hasVideoFile)) && (
        <ActionButton tone="edit" onClick={() => setCourseVideo(v, !v.isCourseFeatured)}>
          {v.isCourseFeatured ? "Unset course video" : "Set as course video"}
        </ActionButton>
      )}
      {manage && <ActionButton tone="delete" onClick={() => setDeleting(v)}>Delete</ActionButton>}
    </>
  );

  // Desktop table: one primary button + "⋯" menu, so rows stay one line high.
  const compactActions = (v: AdminVideo) => (
    <div className="flex items-center justify-end gap-1.5">
      <ActionButton tone="edit" onClick={() => setEditing(v)}>Edit</ActionButton>
      <RowMenu
        label={`More actions for ${v.title}`}
        items={[
          ...(v.videoUrl ? [{ label: "Preview video", href: v.videoUrl }] : []),
          ...(manage
            ? [
                v.status === "published"
                  ? { label: "Unpublish (move to draft)", onClick: () => setStatus(v, "draft") }
                  : {
                      label: "Publish",
                      onClick: () => setStatus(v, "published"),
                      disabled: !v.hasVideoFile,
                      title: v.hasVideoFile ? undefined : "Upload a video file first",
                    },
                courseVideoItem(v),
                { label: "Delete video", onClick: () => setDeleting(v), danger: true },
              ]
            : []),
        ]}
      />
    </div>
  );

  const thumb = (v: AdminVideo, className: string) => (
    <div className={`shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 ${className}`}>
      {v.thumbnailUrl ? (
        // Thumbnails come from the API server; a plain <img> avoids Next image config for it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={v.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="grid size-full place-items-center text-slate-400" title="No thumbnail">
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
        </div>
      )}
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

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by title or topic…"
          aria-label="Search videos"
          className={`${control} w-full sm:col-span-2 lg:col-span-1`}
        />
        <div className="lg:w-64">
          <CourseSelect
            courses={categories}
            value={filters.categoryId}
            onChange={(v) => update({ categoryId: v, page: 1 })}
            allLabel="All courses"
          />
        </div>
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

      {/* "By course": course list on the left, that course's videos on the right. "All videos": just the table. */}
      <div className={view === "courses" ? "grid items-start gap-4 lg:grid-cols-[250px_minmax(0,1fr)] 2xl:grid-cols-[290px_minmax(0,1fr)]" : ""}>
        {view === "courses" && (
          <CourseList
            selectedId={filters.categoryId}
            onSelect={(id) => update({ categoryId: id, page: 1 })}
            totalVideos={pagination && !filters.categoryId ? pagination.total : null}
          />
        )}
        <div className="min-w-0">
          {/* Banner for the selected course */}
          {currentCourse && (
            <div
              className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: currentCourse.color }} aria-hidden />
                Showing videos in <strong className="text-ink">{currentCourse.name}</strong>
                {pagination && ` · ${pagination.total.toLocaleString("en-IN")} total`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => openUpload(String(currentCourse.id))}>+ Upload to {currentCourse.name}</Button>
                <Button size="sm" variant="secondary" onClick={() => update({ categoryId: "", page: 1 })}>Show all</Button>
              </div>
            </div>
          )}
          {currentCourse && courseFeatured.data && (
            <div className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <CourseFeaturedSummary
                data={courseFeatured.data}
                canChange={manage}
                onChange={() => setPickingFor({ id: currentCourse.id, name: currentCourse.name, slug: currentCourse.slug })}
              />
            </div>
          )}

          {error ? (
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
                  <ActionButton tone="publish" className="!bg-gold-400 !text-ink !ring-gold-400 hover:!bg-gold-300" onClick={() => runBulk("publish")} disabled={bulkBusy}>Publish</ActionButton>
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
                          {courseVideoTag(v)}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip>
                            <Badge tone={v.status === "published" ? "green" : "amber"}>
                              {v.status === "published" ? "Published" : "Draft"}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {v.durationSec ? formatDuration(v.durationSec) : "—"} · {v.hasVideoFile ? mediaLabel(v) : "No file"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">{actions(v)}</div>
                    </Card>
                  </li>
                ))}
              </ul>

              {/* Tablet/desktop: table */}
              <Card className="hidden md:block">
                <table className="data-table fit text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      {manage && (
                        <th className="w-11 px-3 py-3">
                          <input
                            type="checkbox"
                            checked={allOnPage}
                            onChange={toggleAll}
                            aria-label="Select all videos on this page"
                            className="size-4 accent-[var(--color-gold-500)]"
                          />
                        </th>
                      )}
                      <th className="px-3 py-3 font-medium">Video</th>
                      <th className="w-[108px] px-3 py-3 font-medium">Status</th>
                      <th className="hidden w-[84px] px-3 py-3 text-right font-medium 2xl:table-cell">Length</th>
                      <th className="hidden w-[92px] px-3 py-3 text-right font-medium 2xl:table-cell">File</th>
                      <th className="hidden w-[120px] px-3 py-3 font-medium xl:table-cell">Added</th>
                      <th className="w-[112px] px-3 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((v) => (
                      <tr key={v.id} className={selected.has(v.id) ? "bg-cream/60" : ""}>
                        {manage && (
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              checked={selected.has(v.id)}
                              onChange={() => toggleOne(v.id)}
                              aria-label={`Select ${v.title}`}
                              className="size-4 accent-[var(--color-gold-500)]"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="flex min-w-0 items-center gap-3">
                            {thumb(v, "hidden aspect-video w-16 lg:block xl:w-20")}
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 font-medium [overflow-wrap:normal]" title={v.title}>{v.title}</p>
                              {courseVideoTag(v)}
                              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                <ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip>
                                {/* Info from the hidden columns, shown here on smaller screens */}
                                <span className="text-xs tabular-nums text-slate-500 2xl:hidden">
                                  {v.durationSec ? formatDuration(v.durationSec) : "—"}
                                  {" · "}
                                  {v.hasVideoFile ? mediaLabel(v) : <span className="text-red-600">No file</span>}
                                  <span className="xl:hidden"> · {formatDate(v.createdAt)}</span>
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={v.status === "published" ? "green" : "amber"}>{v.status === "published" ? "Published" : "Draft"}</Badge>
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums 2xl:table-cell">{v.durationSec ? formatDuration(v.durationSec) : "—"}</td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums text-slate-600 2xl:table-cell">
                          {v.hasVideoFile ? mediaLabel(v) : <span className="text-red-600">No file</span>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 text-slate-600 xl:table-cell">{formatDate(v.createdAt)}</td>
                        <td className="px-3 py-2.5">{compactActions(v)}</td>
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
        </div>
      </div>

      {pickingFor && (
        <CourseVideoDialog
          course={pickingFor}
          onClose={() => setPickingFor(null)}
          onSaved={(d) => {
            courseFeatured.setData(d);
            reload();
          }}
        />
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

/** "120 MB" for uploaded files, "YouTube link" etc. for linked videos. */
function mediaLabel(v: AdminVideo) {
  if (v.source === "link") {
    const name = { youtube: "YouTube", vimeo: "Vimeo", gdrive: "Drive", direct: "Web" }[v.provider ?? ""] ?? "Video";
    return `${name} link`;
  }
  return formatBytes(v.fileSizeBytes);
}
