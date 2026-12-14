"use client";

import { useCallback, useEffect, useState } from "react";
import { api, apiRequest } from "@/lib/api";
import type { AdminVideo, CourseFeatured } from "@/types/admin";
import { Badge, Button, Modal, Skeleton, formatDuration, useToast } from "./ui";

/**
 * Course page video ("featured video" of one course).
 * This is the big player at the top of /videos/<course>.
 * Admin picks one published video of the course, or leaves it on Automatic (= first video of the course).
 */

const PAGE = 20;

function Thumb({ v, className = "h-12 w-20" }: { v: AdminVideo; className?: string }) {
  return (
    <div className={`shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 ${className}`}>
      {v.thumbnailUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={v.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="grid size-full place-items-center text-slate-400">
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
        </div>
      )}
    </div>
  );
}

/** Load what the course page shows now. */
export function useCourseFeatured(categoryId: number | null) {
  const [data, setData] = useState<CourseFeatured | null>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (!categoryId) {
      setData(null);
      return;
    }
    let alive = true;
    api<CourseFeatured>(`/admin/categories/${categoryId}/featured`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [categoryId, key]);
  return { data, setData, reload: () => setKey((k) => k + 1) };
}

/** One-line summary: "Course page video: <title> · Chosen/Automatic". */
export function CourseFeaturedSummary({
  data,
  onChange,
  canChange,
}: {
  data: CourseFeatured | null;
  onChange: () => void;
  canChange: boolean;
}) {
  if (!data) return null;
  const live = data.video && data.video.id === data.liveVideoId ? data.video : data.automatic;
  const chosenButHidden = !!data.video && data.video.id !== data.liveVideoId;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {live ? <Thumb v={live} className="h-10 w-16" /> : null}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Course page video</p>
        <p className="truncate text-sm font-medium text-ink" title={live?.title}>
          {live ? live.title : "No published video yet"}
        </p>
        <p className="text-xs text-slate-500">
          {chosenButHidden
            ? "Your pick is a draft or has no file — showing the first video instead"
            : data.video
              ? "Chosen by admin"
              : "Automatic — first video of the course"}
        </p>
      </div>
      {canChange && (
        <Button type="button" size="sm" variant="secondary" onClick={onChange}>
          Change
        </Button>
      )}
    </div>
  );
}

export function CourseVideoDialog({
  course,
  onClose,
  onSaved,
}: {
  course: { id: number; name: string; slug?: string };
  onClose: () => void;
  onSaved?: (d: CourseFeatured) => void;
}) {
  const toast = useToast();
  const { data } = useCourseFeatured(course.id);
  /** null = Automatic */
  const [choice, setChoice] = useState<AdminVideo | null | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<AdminVideo[] | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Start from the current pick
  useEffect(() => {
    if (data && choice === undefined) setChoice(data.video ?? null);
  }, [data, choice]);

  const fetchPage = useCallback(
    (p: number) => {
      // Only videos that can be shown: published + has a file or link. Course order (oldest first).
      const q = new URLSearchParams({
        categoryId: String(course.id),
        status: "published",
        hasFile: "1",
        sort: "oldest",
        limit: String(PAGE),
        page: String(p),
      });
      if (search.trim()) q.set("search", search.trim());
      return apiRequest<AdminVideo[]>(`/admin/videos?${q}`);
    },
    [course.id, search],
  );

  useEffect(() => {
    let alive = true;
    setItems(null);
    const t = setTimeout(async () => {
      try {
        const r = await fetchPage(1);
        if (!alive) return;
        setItems(r.data);
        setPage(1);
        setTotal(r.pagination?.total ?? r.data.length);
        setErr(null);
      } catch (e) {
        if (alive) setErr((e as Error).message);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [fetchPage]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await fetchPage(page + 1);
      setItems((list) => [...(list ?? []), ...r.data]);
      setPage(page + 1);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  async function save() {
    if (choice === undefined) return;
    setSaving(true);
    try {
      const d = await api<CourseFeatured>(`/admin/categories/${course.id}/featured`, {
        method: "PUT",
        json: { videoId: choice ? choice.id : null },
      });
      toast("success", choice ? `“${choice.title}” is now the course page video` : "Course page video set to Automatic");
      onSaved?.(d);
      onClose();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const unchanged = choice !== undefined && (choice?.id ?? null) === (data?.video?.id ?? null);
  const row = (selected: boolean) =>
    `flex w-full min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
      selected ? "border-navy-900 bg-slate-50 ring-1 ring-navy-900" : "border-slate-200 bg-white hover:bg-slate-50"
    }`;
  const radio = (selected: boolean) => (
    <span
      aria-hidden
      className={`grid size-4 shrink-0 place-items-center rounded-full border ${selected ? "border-navy-900" : "border-slate-300"}`}
    >
      {selected && <span className="size-2 rounded-full bg-navy-900" />}
    </span>
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Course page video — ${course.name}`}
      footer={
        <>
          {course.slug && (
            <a
              href={`/videos/${course.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mr-auto self-center text-sm font-medium text-slate-600 hover:underline"
            >
              View course page ↗
            </a>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} loading={saving} disabled={choice === undefined || unchanged}>
            Save
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-600">
        This video plays in the big player at the top of <strong className="text-ink">/videos/{course.slug ?? "…"}</strong>.
        Members still need access to this course to watch it.
      </p>

      <div role="radiogroup" aria-label="Course page video" className="space-y-2">
        <button type="button" role="radio" aria-checked={choice === null} onClick={() => setChoice(null)} className={row(choice === null)}>
          {radio(choice === null)}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">Automatic</p>
            <p className="truncate text-xs text-slate-500">
              First video of the course{data?.automatic ? ` — now “${data.automatic.title}”` : ""}
            </p>
          </div>
        </button>

        <div className="pt-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search videos in this course…"
            aria-label="Search videos in this course"
            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
          />
          <p className="mt-1.5 text-xs text-slate-500">Only published videos with a file or link are listed.</p>
        </div>

        {err ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>
        ) : !items ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500">
            {search ? "No video matches your search." : "This course has no published videos yet."}
          </p>
        ) : (
          <>
            {items.map((v, i) => {
              const selected = choice?.id === v.id;
              return (
                <button key={v.id} type="button" role="radio" aria-checked={selected} onClick={() => setChoice(v)} className={row(selected)}>
                  {radio(selected)}
                  <Thumb v={v} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium text-ink">{v.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                      {!search && <span>#{i + 1}</span>}
                      {v.durationSec > 0 && <span>{formatDuration(v.durationSec)}</span>}
                      {data?.liveVideoId === v.id && <Badge tone="green">On course page now</Badge>}
                    </p>
                  </div>
                </button>
              );
            })}
            {items.length < total && (
              <div className="pt-1 text-center">
                <Button type="button" size="sm" variant="secondary" onClick={loadMore} loading={loadingMore}>
                  Load more ({(total - items.length).toLocaleString("en-IN")} left)
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
