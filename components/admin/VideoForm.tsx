"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, fieldError, uploadWithProgress } from "@/lib/api";
import type { AdminVideo, CategoryOption } from "@/types/admin";
import { CourseSelect } from "./CourseSelect";
import { Button, Modal, SelectInput, Skeleton, TextArea, TextInput, formatBytes, slugify } from "./ui";

const MAX_VIDEO_MB = 1024; // keep in sync with MAX_VIDEO_MB in server/.env
const MAX_IMAGE_MB = 5;

type Chapter = { title: string; time: string };

function toSeconds(time: string): number | null {
  const parts = time.trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function toClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VideoForm({
  videoId,
  defaultCategoryId,
  defaultStatus = "draft",
  categories,
  canPublish,
  onClose,
  onSaved,
}: {
  videoId: number | null;
  /** Pre-selected course when uploading from a course section. */
  defaultCategoryId?: string;
  /** Status for a new video (e.g. "published" when uploading for the home page). Editors still save drafts. */
  defaultStatus?: "draft" | "published";
  categories: CategoryOption[];
  canPublish: boolean;
  onClose: () => void;
  /** Called after a successful save with the saved video (as the API returns it). */
  onSaved: (isNew: boolean, video?: AdminVideo) => void;
}) {
  const [loading, setLoading] = useState(videoId !== null);
  const [existing, setExisting] = useState<AdminVideo | null>(null);

  const [categoryId, setCategoryId] = useState(defaultCategoryId ?? "");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [topic, setTopic] = useState("");
  const [description, setDescription] = useState("");
  const [durationSec, setDurationSec] = useState(0);
  const [status, setStatus] = useState<"draft" | "published">(canPublish ? defaultStatus : "draft");
  const [chapters, setChapters] = useState<Chapter[]>([]);

  const [source, setSource] = useState<"file" | "link">("file");
  const [linkUrl, setLinkUrl] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  const [removeThumb, setRemoveThumb] = useState(false);

  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Load the video when editing.
  useEffect(() => {
    if (videoId === null) return;
    let alive = true;
    api<AdminVideo>(`/admin/videos/${videoId}`)
      .then((v) => {
        if (!alive) return;
        setExisting(v);
        setCategoryId(String(v.categoryId));
        setTitle(v.title);
        setSlug(v.slug);
        setSlugTouched(true);
        setTopic(v.topic ?? "");
        setDescription(v.description ?? "");
        setDurationSec(v.durationSec);
        setStatus(v.status);
        setChapters((v.chapters ?? []).map((c) => ({ title: c.title, time: toClock(c.startSec) })));
        setThumbPreview(v.thumbnailUrl);
        if (v.source === "link") {
          setSource("link");
          setLinkUrl(v.externalUrl ?? "");
        }
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setLocalError(e.message);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [videoId]);

  // Free object URLs created for previews.
  useEffect(() => {
    return () => {
      if (thumbPreview?.startsWith("blob:")) URL.revokeObjectURL(thumbPreview);
    };
  }, [thumbPreview]);

  function pickVideo(file: File | null) {
    setLocalError(null);
    if (!file) return setVideoFile(null);
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      return setLocalError("Video must be MP4, WebM or MOV.");
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      return setLocalError(`Video is ${formatBytes(file.size)} — the limit is ${MAX_VIDEO_MB} MB.`);
    }
    setVideoFile(file);
    // Read the duration from the file so the admin doesn't have to type it.
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration)) setDurationSec(Math.round(probe.duration));
      URL.revokeObjectURL(url);
    };
    probe.onerror = () => URL.revokeObjectURL(url);
    probe.src = url;
  }

  function pickThumb(file: File | null) {
    setLocalError(null);
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return setLocalError("Thumbnail must be JPG, PNG or WebP.");
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      return setLocalError(`Thumbnail must be under ${MAX_IMAGE_MB} MB.`);
    }
    setThumbFile(file);
    setRemoveThumb(false);
    setThumbPreview(URL.createObjectURL(file));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setLocalError(null);

    const parsedChapters = [];
    for (const c of chapters) {
      if (!c.title.trim() && !c.time.trim()) continue;
      const sec = toSeconds(c.time);
      if (!c.title.trim() || sec === null) return setLocalError("Each chapter needs a title and a time like 3:30.");
      parsedChapters.push({ title: c.title.trim(), startSec: sec });
    }

    if (source === "link" && !detectProvider(linkUrl)) {
      return setLocalError("Paste a YouTube, Vimeo or Google Drive link, or a direct https link to an .mp4/.webm file.");
    }

    const form = new FormData();
    form.set("source", source);
    if (source === "link") form.set("externalUrl", linkUrl.trim());
    form.set("categoryId", categoryId);
    form.set("title", title);
    form.set("slug", slug);
    form.set("topic", topic);
    form.set("description", description);
    form.set("durationSec", String(durationSec || 0));
    form.set("status", status);
    form.set("chapters", JSON.stringify(parsedChapters));
    if (removeThumb) form.set("removeThumbnail", "true");
    // Files last, so the server has read the text fields before the large upload.
    if (thumbFile) form.set("thumbnail", thumbFile);
    if (videoFile && source === "file") form.set("video", videoFile);

    setProgress(0);
    try {
      const saved = await uploadWithProgress<AdminVideo>(
        videoId === null ? "/admin/videos" : `/admin/videos/${videoId}`,
        videoId === null ? "POST" : "PUT",
        form,
        setProgress,
      );
      onSaved(videoId === null, saved);
    } catch (e2) {
      setErr(e2);
    } finally {
      setProgress(null);
    }
  }

  const uploading = progress !== null;
  const general = localError ?? (err instanceof ApiError && !err.fields?.length ? err.message : null);
  const hasVideo = source === "link" ? !!detectProvider(linkUrl) : !!videoFile || existing?.source === "file";
  const provider = detectProvider(linkUrl);

  return (
    <Modal
      open
      onClose={uploading ? () => undefined : onClose}
      title={videoId === null ? "Upload video" : "Edit video"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={uploading}>Cancel</Button>
          <Button type="submit" form="video-form" loading={uploading} disabled={loading}>
            {uploading ? `Uploading ${progress}%` : videoId === null ? "Save video" : "Save changes"}
          </Button>
        </>
      }
    >
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <form id="video-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          {general && (
            <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">{general}</p>
          )}

          {/* Source: upload a file or paste a link */}
          <div className="sm:col-span-2">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700">
                Video {status === "published" && <span className="text-red-500">*</span>}
              </span>
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm" role="tablist" aria-label="Video source">
                {(
                  [
                    ["file", "Upload file"],
                    ["link", "Paste link"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={source === k}
                    onClick={() => setSource(k)}
                    disabled={uploading}
                    className={`rounded-md px-3 py-1.5 font-medium transition ${source === k ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {source === "link" ? (
              <div>
                <div className="relative">
                  <input
                    type="url"
                    inputMode="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=…  ·  vimeo.com/…  ·  drive.google.com/file/d/…"
                    aria-label="Video link"
                    className={`h-11 w-full rounded-lg border bg-white pl-3 pr-28 text-sm outline-none focus:ring-2 focus:ring-gold-400/30 ${
                      linkUrl && !provider ? "border-red-400" : "border-slate-300 focus:border-gold-500"
                    }`}
                  />
                  {linkUrl && (
                    <span
                      className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold ${
                        provider ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
                      }`}
                    >
                      {provider ? PROVIDER_LABEL[provider] : "Not supported"}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Works with YouTube (public or unlisted), Vimeo, Google Drive (share as “Anyone with the link”) and direct
                  .mp4/.webm links. Enter the duration below — it can&apos;t be read from a link.
                  {provider === "gdrive" && " Google Drive videos can't jump to chapter times."}
                </p>
                {existing?.source === "file" && (
                  <p className="mt-1.5 text-xs text-amber-700">Saving with a link removes the uploaded file of this video.</p>
                )}
              </div>
            ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-gold-500">
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="sr-only"
                onChange={(e) => pickVideo(e.target.files?.[0] ?? null)}
                disabled={uploading}
              />
              <span className="font-medium text-ink">
                {videoFile ? videoFile.name : existing?.source === "file" ? "Replace video file" : "Choose a video file"}
              </span>
              <span className="text-xs text-slate-500">
                {videoFile
                  ? `${formatBytes(videoFile.size)}${durationSec ? ` · ${toClock(durationSec)}` : ""}`
                  : existing?.source === "file"
                    ? `Current file: ${formatBytes(existing.fileSizeBytes)}`
                    : `MP4, WebM or MOV · up to ${MAX_VIDEO_MB} MB`}
              </span>
            </label>
            )}
            {uploading && (
              <div className="mt-3" aria-live="polite">
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full bg-gold-500 transition-[width]" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {progress! < 100 ? `Uploading… ${progress}%` : "Processing on server…"} Keep this window open.
                </p>
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Thumbnail</span>
            <div className="flex flex-wrap items-center gap-4">
              <div className="aspect-video w-40 overflow-hidden rounded-lg bg-slate-200">
                {thumbPreview && !removeThumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbPreview} alt="Thumbnail preview" className="size-full object-cover" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50">
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pickThumb(e.target.files?.[0] ?? null)} disabled={uploading} />
                  {thumbPreview && !removeThumb ? "Change image" : "Choose image"}
                </label>
                {thumbPreview && !removeThumb && (
                  <button
                    type="button"
                    className="text-left text-sm text-red-600 hover:underline"
                    onClick={() => {
                      setThumbFile(null);
                      setRemoveThumb(true);
                    }}
                  >
                    Remove
                  </button>
                )}
                <p className="text-xs text-slate-500">JPG, PNG or WebP, 16:9, under {MAX_IMAGE_MB} MB</p>
              </div>
            </div>
          </div>

          {/* Details */}
          <CourseSelect
            label="Course"
            required
            courses={categories}
            value={categoryId}
            onChange={setCategoryId}
            error={fieldError(err, "categoryId")}
            disabled={uploading}
          />
          {canPublish ? (
            <SelectInput
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as "draft" | "published")}
              hint={status === "published" ? "Visible on the website" : "Only admins can see drafts"}
            >
              <option value="draft">Draft</option>
              <option value="published" disabled={!hasVideo}>Published{hasVideo ? "" : " (needs a video file)"}</option>
            </SelectInput>
          ) : (
            <p className="self-end pb-2 text-sm text-slate-500">Saved as draft — an admin will publish it.</p>
          )}
          <div className="sm:col-span-2">
            <TextInput
              label="Title"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              error={fieldError(err, "title")}
            />
          </div>
          <TextInput
            label="URL slug"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            error={fieldError(err, "slug")}
          />
          <TextInput label="Topic label" placeholder="Career skills" value={topic} onChange={(e) => setTopic(e.target.value)} error={fieldError(err, "topic")} />
          <TextInput
            label="Duration (seconds)"
            type="number"
            min={0}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value) || 0)}
            hint={durationSec ? `= ${toClock(durationSec)}` : "Filled in automatically from the file"}
          />
          <div className="sm:col-span-2">
            <TextArea label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} error={fieldError(err, "description")} />
          </div>

          {/* Chapters */}
          <div className="sm:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Chapters (optional)</span>
              <Button type="button" size="sm" variant="secondary" onClick={() => setChapters((c) => [...c, { title: "", time: "" }])}>
                + Add chapter
              </Button>
            </div>
            {chapters.length === 0 ? (
              <p className="text-xs text-slate-500">Chapters appear in the “In this session” list next to the player.</p>
            ) : (
              <ul className="space-y-2">
                {chapters.map((c, i) => (
                  <li key={i} className="flex gap-2">
                    <input
                      aria-label={`Chapter ${i + 1} time`}
                      placeholder="0:00"
                      value={c.time}
                      onChange={(e) => setChapters((list) => list.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))}
                      className="h-10 w-20 rounded-lg border border-slate-300 px-2 text-sm"
                    />
                    <input
                      aria-label={`Chapter ${i + 1} title`}
                      placeholder="Chapter title"
                      value={c.title}
                      onChange={(e) => setChapters((list) => list.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                      className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setChapters((list) => list.filter((_, j) => j !== i))}
                      className="rounded-lg px-2 text-sm text-red-600 hover:bg-red-50"
                      aria-label={`Remove chapter ${i + 1}`}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Video links (same rules as the API: server/src/utils/video-links.ts)

type Provider = "youtube" | "vimeo" | "gdrive" | "direct";
const PROVIDER_LABEL: Record<Provider, string> = { youtube: "YouTube ✓", vimeo: "Vimeo ✓", gdrive: "Google Drive ✓", direct: "Video file ✓" };

function detectProvider(raw: string): Provider | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (["youtube.com", "youtu.be", "youtube-nocookie.com", "music.youtube.com"].includes(host)) {
    const id = host === "youtu.be" ? u.pathname.slice(1).split("/")[0] : u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)?.[1];
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? "youtube" : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") return /\/(\d{6,12})/.test(u.pathname) ? "vimeo" : null;
  if (host === "drive.google.com") return /\/file\/d\/[A-Za-z0-9_-]{10,}/.test(u.pathname) || u.searchParams.get("id") ? "gdrive" : null;
  return /\.(mp4|webm|mov|m4v)$/i.test(u.pathname) ? "direct" : null;
}
