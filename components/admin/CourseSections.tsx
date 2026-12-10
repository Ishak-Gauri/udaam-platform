"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { AdminVideo, CategoryOption } from "@/types/admin";
import { Badge, Button, Card, Skeleton, formatDuration } from "./ui";

const COURSES_PER_STEP = 6;
const VIDEOS_PER_SECTION = 8;

/**
 * "By course" view: one coloured section per course with its newest videos.
 * Each section loads only a few videos, and courses are revealed a few at a time,
 * so this stays fast even with thousands of videos.
 */
export function CourseSections({
  categories,
  search,
  status,
  reloadKey,
  onOpenCourse,
  onUploadTo,
  onEdit,
}: {
  categories: CategoryOption[];
  search: string;
  status: "" | "draft" | "published";
  reloadKey: number;
  onOpenCourse: (id: number) => void;
  onUploadTo: (id: number) => void;
  onEdit: (v: AdminVideo) => void;
}) {
  const [shown, setShown] = useState(COURSES_PER_STEP);

  if (categories.length === 0) {
    return <p className="text-sm text-slate-500">No courses yet. Create one under Courses.</p>;
  }

  return (
    <div className="space-y-6">
      {categories.slice(0, shown).map((c) => (
        <CourseSection
          key={c.id}
          course={c}
          search={search}
          status={status}
          reloadKey={reloadKey}
          onOpen={() => onOpenCourse(c.id)}
          onUpload={() => onUploadTo(c.id)}
          onEdit={onEdit}
        />
      ))}
      {shown < categories.length && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setShown((n) => n + COURSES_PER_STEP)}>
            Show more courses ({categories.length - shown} more)
          </Button>
        </div>
      )}
    </div>
  );
}

function CourseSection({
  course,
  search,
  status,
  reloadKey,
  onOpen,
  onUpload,
  onEdit,
}: {
  course: CategoryOption;
  search: string;
  status: "" | "draft" | "published";
  reloadKey: number;
  onOpen: () => void;
  onUpload: () => void;
  onEdit: (v: AdminVideo) => void;
}) {
  const [videos, setVideos] = useState<AdminVideo[] | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ categoryId: String(course.id), limit: String(VIDEOS_PER_SECTION), sort: "newest" });
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    apiRequest<AdminVideo[]>(`/admin/videos?${q}`)
      .then((r) => {
        if (!alive) return;
        setVideos(r.data);
        setTotal(r.pagination?.total ?? r.data.length);
      })
      .catch(() => alive && setVideos([]));
    return () => {
      alive = false;
    };
  }, [course.id, search, status, reloadKey]);

  return (
    <Card className="overflow-hidden">
      {/* Coloured course header */}
      <div
        className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        style={{ backgroundColor: `${course.color}12`, borderColor: `${course.color}33` }}
      >
        <div className="flex items-center gap-3">
          <span className="h-8 w-1.5 rounded-full" style={{ backgroundColor: course.color }} aria-hidden />
          <div>
            <h2 className="font-semibold" style={{ color: course.color }}>
              {course.name}
            </h2>
            <p className="text-xs text-slate-500">
              {total.toLocaleString("en-IN")} video{total === 1 ? "" : "s"}
              {!course.isActive && " · hidden on website"}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={onUpload}>+ Upload here</Button>
          <Button size="sm" variant="ghost" onClick={onOpen}>See all →</Button>
        </div>
      </div>

      {/* Videos row: swipe on phones, grid on larger screens */}
      {!videos ? (
        <div className="flex gap-3 p-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-video w-48 shrink-0" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">No videos{search || status ? " match these filters" : " yet"}.</p>
      ) : (
        <ul className="scrollbar-none flex snap-x gap-3 overflow-x-auto p-4 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {videos.map((v) => (
            <li key={v.id} className="w-52 shrink-0 snap-start lg:w-auto">
              <button type="button" onClick={() => onEdit(v)} className="group block w-full text-left">
                <div className="relative aspect-video overflow-hidden rounded-lg bg-navy-800">
                  {v.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.thumbnailUrl} alt="" className="size-full object-cover transition group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="grid size-full place-items-center text-[10px] text-white/50">No image</div>
                  )}
                  <span className="absolute left-1.5 top-1.5">
                    <Badge tone={v.status === "published" ? "green" : "amber"}>{v.status === "published" ? "Live" : "Draft"}</Badge>
                  </span>
                  {v.durationSec > 0 && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 text-[11px] text-white">
                      {formatDuration(v.durationSec)}
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: course.color }} aria-hidden />
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-medium group-hover:underline">{v.title}</p>
                {!v.hasVideoFile && <p className="text-xs text-red-600">No video file</p>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
