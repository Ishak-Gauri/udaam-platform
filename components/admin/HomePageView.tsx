"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, apiRequest, ApiError } from "@/lib/api";
import type { AdminVideo, CategoryOption, HomeAdminData, HomeSettings, HomeVideoSummary } from "@/types/admin";
import { canManage, useAdmin } from "./AdminShell";
import { VideoForm } from "./VideoForm";
import { Badge, Button, Card, ErrorState, PageHeader, Skeleton, TextArea, TextInput, Toggle, formatDate, useToast } from "./ui";

const LIMITS = { heroTitle: 120, heroSubtitle: 240, sideTitle: 120, sideBlurb: 300, level: 60, footerEyebrow: 60, footerText: 120 } as const;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Admin → Website → Home page.
 * Controls the "featured session" block and heading at the top of the member video library (/videos).
 */
export function HomePageView() {
  const admin = useAdmin();
  const manage = canManage(admin.role);
  const toast = useToast();

  const [data, setData] = useState<HomeAdminData | null>(null);
  const [form, setForm] = useState<HomeSettings | null>(null);
  const [picked, setPicked] = useState<HomeVideoSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api<HomeAdminData>("/admin/site/home");
      setData(d);
      setForm(d.settings);
      setPicked(d.selectedVideo);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => !!data && !!form && JSON.stringify(form) !== JSON.stringify(data.settings), [data, form]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data || !form) return <LoadingState />;

  const set = <K extends keyof HomeSettings>(k: K, v: HomeSettings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save() {
    if (!form) return;
    setSaving(true);
    setFieldErrors({});
    try {
      const d = await api<HomeAdminData>("/admin/site/home", { method: "PUT", json: form });
      setData(d);
      setForm(d.settings);
      setPicked(d.selectedVideo);
      toast("success", "Home page updated — it's live on the website now");
    } catch (e) {
      if (e instanceof ApiError && e.fields) setFieldErrors(Object.fromEntries(e.fields.map((f) => [f.path, f.message])));
      toast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const previewVideo = form.mode === "manual" ? picked : data.liveVideo;

  return (
    <>
      <PageHeader
        title="Home page"
        description="Choose the featured video and the text visitors see first in the video library."
        action={
          <a
            href="/videos"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-ink hover:bg-slate-50"
          >
            View live page <span aria-hidden>↗</span>
          </a>
        }
      />

      {/* Live status strip */}
      <Card className="mb-6 overflow-hidden">
        <dl className="grid divide-y divide-slate-100 sm:grid-cols-[minmax(0,2fr)_1fr_1fr] sm:divide-x sm:divide-y-0">
          <div className="flex min-w-0 items-center gap-4 p-4 sm:p-5">
            <span className="relative flex size-2.5 shrink-0">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Live on the website</dt>
              <dd className="mt-0.5 truncate font-medium text-ink" title={data.liveVideo?.title}>
                {data.liveVideo ? data.liveVideo.title : "Fallback — first course's featured video"}
              </dd>
              {data.liveVideo && (
                <dd className="truncate text-xs text-slate-500">
                  {data.liveVideo.categoryName} · {clock(data.liveVideo.durationSec)}
                  {!data.liveVideo.hasFile && <span className="text-red-600"> · No file</span>}
                </dd>
              )}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Selection</dt>
            <dd className="mt-0.5 font-medium text-ink">{data.settings.mode === "latest" ? "Automatic" : "Picked by admin"}</dd>
            <dd className="text-xs text-slate-500">{data.settings.mode === "latest" ? "Newest upload with a file" : "Stays until you change it"}</dd>
          </div>
          <div className="p-4 sm:p-5">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Last change</dt>
            <dd className="mt-0.5 font-medium text-ink">{data.updatedAt ? formatDate(data.updatedAt) : "Never"}</dd>
            <dd className="truncate text-xs text-slate-500">{data.updatedBy ? `by ${data.updatedBy}` : "Using default settings"}</dd>
          </div>
        </dl>
        {data.warnings.length > 0 && (
          <ul className="space-y-1 border-t border-amber-200 bg-amber-50/80 px-5 py-3 text-sm text-amber-900">
            {data.warnings.map((w) => (
              <li key={w} className="flex gap-2">
                <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-amber-600" fill="currentColor" aria-hidden>
                  <path d="M10 2 1 18h18L10 2Zm-1 6h2v5H9V8Zm0 6h2v2H9v-2Z" />
                </svg>
                {w}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!manage && (
        <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          You can view these settings. Only admins can change them.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        {/* ---------------- Form ---------------- */}
        <fieldset disabled={!manage || saving} className="min-w-0 space-y-6">
          {/* 1. Featured video */}
          <Section step={1} title="Featured video" text="The big player at the top of /videos.">
            <p className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
              <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M10 2.5 3.5 5v4.5c0 4 2.8 7 6.5 8 3.7-1 6.5-4 6.5-8V5L10 2.5Z" strokeLinejoin="round" />
                <path d="m7 10 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>
                <strong>Free for every member.</strong> Anyone who is logged in can watch this video, even without access to its course.
              </span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="How to choose the video">
              <ModeOption
                active={form.mode === "manual"}
                onClick={() => set("mode", "manual")}
                title="Pick a video"
                text="Always show the video you choose."
              />
              <ModeOption
                active={form.mode === "latest"}
                onClick={() => set("mode", "latest")}
                title="Latest upload"
                text="Show the newest published video automatically."
              />
            </div>

            {form.mode === "manual" && (
              <div className="mt-4">
                <VideoPicker
                  canUpload={manage}
                  selected={picked}
                  onSelect={(v) => {
                    setPicked(v);
                    set("videoId", v?.id ?? null);
                  }}
                />
                {fieldErrors.videoId && <p className="mt-1.5 text-sm text-red-600">{fieldErrors.videoId}</p>}
              </div>
            )}
            {form.mode === "latest" && (
              <p className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
                {data.settings.mode === "latest" && data.liveVideo ? (
                  <>Currently showing <span className="font-medium text-ink">{data.liveVideo.title}</span>. </>
                ) : null}
                When you publish a newer video with a file, it replaces this one automatically.
              </p>
            )}
          </Section>

          {/* 2. Page heading */}
          <Section step={2} title="Page heading" text="The headline above the player.">
            <div className="space-y-4">
              <Counted value={form.heroTitle} max={LIMITS.heroTitle}>
                <TextInput label="Headline" required maxLength={LIMITS.heroTitle} value={form.heroTitle} error={fieldErrors.heroTitle} onChange={(e) => set("heroTitle", e.target.value)} />
              </Counted>
              <Counted value={form.heroSubtitle} max={LIMITS.heroSubtitle}>
                <TextArea label="Sub-headline" rows={2} maxLength={LIMITS.heroSubtitle} value={form.heroSubtitle} error={fieldErrors.heroSubtitle} onChange={(e) => set("heroSubtitle", e.target.value)} />
              </Counted>
            </div>
          </Section>

          {/* 3. Side panel */}
          <Section step={3} title="Side panel" text="The card next to the player.">
            <div className="space-y-4">
              <Counted value={form.sideTitle} max={LIMITS.sideTitle}>
                <TextInput label="Title" required maxLength={LIMITS.sideTitle} value={form.sideTitle} error={fieldErrors.sideTitle} onChange={(e) => set("sideTitle", e.target.value)} />
              </Counted>
              <Counted value={form.sideBlurb} max={LIMITS.sideBlurb}>
                <TextArea label="Short description" rows={3} maxLength={LIMITS.sideBlurb} value={form.sideBlurb} error={fieldErrors.sideBlurb} onChange={(e) => set("sideBlurb", e.target.value)} />
              </Counted>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  label="Level label"
                  hint="Shown after the length, e.g. “Beginner”. Leave empty to hide."
                  maxLength={LIMITS.level}
                  value={form.level}
                  onChange={(e) => set("level", e.target.value)}
                />
                <TextInput label="Bottom eyebrow" maxLength={LIMITS.footerEyebrow} value={form.footerEyebrow} onChange={(e) => set("footerEyebrow", e.target.value)} />
              </div>
              <TextInput label="Bottom line" maxLength={LIMITS.footerText} value={form.footerText} onChange={(e) => set("footerText", e.target.value)} />
              <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">Show chapters</p>
                  <p className="text-xs text-slate-500">List the video&apos;s chapters (“In this session”). Edit chapters on the video itself.</p>
                </div>
                <Toggle checked={form.showChapters} onChange={(v) => set("showChapters", v)} label="Show chapters" />
              </div>
            </div>
          </Section>
        </fieldset>

        {/* ---------------- Preview ---------------- */}
        <div className="xl:sticky xl:top-20 xl:self-start">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Live preview</p>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs" role="group" aria-label="Preview size">
              {(["desktop", "mobile"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  onClick={() => setDevice(d)}
                  className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${device === d ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className={device === "mobile" ? "mx-auto w-[260px] rounded-[28px] border-[6px] border-slate-800 bg-slate-800 shadow-lg" : ""}>
            <Preview form={form} video={previewVideo} mobile={device === "mobile"} />
          </div>
          <p className="mt-2 text-xs text-slate-500">A simplified preview. Members see the real player with their access.</p>
        </div>
      </div>

      {/* Save bar */}
      {manage && (
        <div
          className={`sticky bottom-0 z-20 -mx-4 mt-8 border-t px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 ${
            dirty ? "border-gold-300 bg-cream/95" : "border-slate-200 bg-white/90"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              {dirty ? <span className="font-medium text-ink">You have unsaved changes</span> : "All changes saved"}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setForm({ ...data.defaults, mode: form.mode, videoId: form.videoId })}
                title="Put all texts back to the original wording"
              >
                Reset texts
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!dirty}
                onClick={() => {
                  setForm(data.settings);
                  setPicked(data.selectedVideo);
                }}
              >
                Discard
              </Button>
              <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
                Save and publish
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

function Section({ step, title, text, children }: { step: number; title: string; text: string; children: React.ReactNode }) {
  return (
    <Card>
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy-900 text-xs font-semibold text-gold-200">{step}</span>
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          <p className="text-sm text-slate-500">{text}</p>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}

function Counted({ value, max, children }: { value: string; max: number; children: React.ReactNode }) {
  const near = value.length > max * 0.85;
  return (
    <div className="relative">
      {children}
      <span className={`absolute right-0 top-0 text-xs tabular-nums ${near ? "text-amber-600" : "text-slate-400"}`}>
        {value.length}/{max}
      </span>
    </div>
  );
}

function ModeOption({ active, onClick, title, text }: { active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
        active ? "border-navy-900 bg-slate-50 ring-1 ring-navy-900" : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${active ? "border-navy-900" : "border-slate-300"}`}>
        {active && <span className="size-2 rounded-full bg-navy-900" />}
      </span>
      <span>
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-slate-500">{text}</span>
      </span>
    </button>
  );
}

/** Search published videos and pick one. Paged ("Load more"), can hide videos without a file. */
function VideoPicker({
  selected,
  onSelect,
  canUpload,
}: {
  selected: HomeVideoSummary | null;
  onSelect: (v: HomeVideoSummary | null) => void;
  canUpload: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(!selected);
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  function openUpload() {
    if (categories.length === 0) api<CategoryOption[]>("/admin/categories/options").then(setCategories).catch(() => undefined);
    setUploading(true);
  }
  const [search, setSearch] = useState("");
  const [withFile, setWithFile] = useState(true);
  const [items, setItems] = useState<AdminVideo[] | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (p: number) => {
      const q = new URLSearchParams({ status: "published", limit: "8", sort: "newest", page: String(p) });
      if (search.trim()) q.set("search", search.trim());
      if (withFile) q.set("hasFile", "1");
      return apiRequest<AdminVideo[]>(`/admin/videos?${q}`);
    },
    [search, withFile],
  );

  // First page whenever the search or filter changes
  useEffect(() => {
    if (!open) return;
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
  }, [fetchPage, open, reloadKey]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await fetchPage(page + 1);
      setItems((cur) => [...(cur ?? []), ...r.data]);
      setPage((p) => p + 1);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  const summary = (v: AdminVideo): HomeVideoSummary => ({
    id: v.id,
    slug: v.slug,
    title: v.title,
    status: v.status,
    hasFile: v.hasVideoFile,
    durationSec: v.durationSec,
    categoryName: v.categoryName,
    categoryActive: true,
  });
  const pick = (v: AdminVideo) => {
    onSelect({
      id: v.id,
      slug: v.slug,
      title: v.title,
      status: v.status,
      hasFile: v.hasVideoFile,
      durationSec: v.durationSec,
      categoryName: v.categoryName,
      categoryActive: true,
    });
    setOpen(false);
  };

  return (
    <div>
      {selected && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Thumb />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Selected video</p>
              <p className="truncate font-medium text-ink" title={selected.title}>{selected.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>{selected.categoryName}</span>
                <span className="tabular-nums">{clock(selected.durationSec)}</span>
                <Badge tone={selected.status === "published" ? "green" : "amber"}>{selected.status === "published" ? "Published" : "Draft"}</Badge>
                <Badge tone={selected.hasFile ? "green" : "red"}>{selected.hasFile ? "File ready" : "No file"}</Badge>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" size="sm" onClick={() => setOpen((o) => !o)}>{open ? "Close list" : "Change"}</Button>
            <Button variant="secondary" size="sm" onClick={() => onSelect(null)} aria-label="Remove selected video">Remove</Button>
          </div>
        </div>
      )}

      {open && (
        <div className={`overflow-hidden rounded-xl border border-slate-200 ${selected ? "mt-3" : ""}`}>
          {/* Toolbar */}
          <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search published videos</span>
              <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.5 13.5 3 3" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search published videos…"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
              />
            </label>
            <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700">
              <input type="checkbox" checked={withFile} onChange={(e) => setWithFile(e.target.checked)} className="size-4 accent-[var(--color-navy-900)]" />
              With file only
            </label>
            {canUpload && (
              <Button size="sm" onClick={openUpload} className="h-10 shrink-0">
                <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M10 13V3m0 0L6 7m4-4 4 4M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Upload new
              </Button>
            )}
          </div>

          {/* Results */}
          {err ? (
            <p className="p-4 text-sm text-red-600">{err}</p>
          ) : !items ? (
            <div className="space-y-2 p-3">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : items.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m10 9.5 4.5 2.5L10 14.5v-5Z" fill="currentColor" stroke="none" />
                </svg>
              </div>
              <p className="mt-3 font-medium text-ink">{search ? "No videos match your search" : "No ready-to-play videos yet"}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                {withFile
                  ? "Only published videos with an uploaded file can play on the home page. Upload one now, or untick “With file only”."
                  : "Try a different search."}
              </p>
              {canUpload && (
                <Button size="sm" className="mt-4" onClick={openUpload}>
                  Upload a video
                </Button>
              )}
            </div>
          ) : (
            <>
              <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto">
                {items.map((v) => {
                  const isSel = selected?.id === v.id;
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => pick(v)}
                        className={`group flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 ${isSel ? "bg-cream/60" : ""}`}
                      >
                        <Thumb url={v.thumbnailUrl} small />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{v.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="truncate">{v.categoryName}</span>
                            <span aria-hidden>·</span>
                            <span className="tabular-nums">{clock(v.durationSec)}</span>
                            {!v.hasVideoFile && (
                              <>
                                <span aria-hidden>·</span>
                                <span className="text-red-600">No file</span>
                              </>
                            )}
                          </p>
                        </div>
                        {isSel ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Selected</span>
                        ) : (
                          <span className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
                            Choose
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>
                  Showing {items.length.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
                </span>
                {items.length < total && (
                  <Button variant="secondary" size="sm" onClick={loadMore} loading={loadingMore}>
                    Load more
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Upload straight from here; when saved as Published it is selected automatically */}
      {uploading && (
        <VideoForm
          videoId={null}
          defaultStatus="published"
          categories={categories}
          canPublish={canUpload}
          onClose={() => setUploading(false)}
          onSaved={(_isNew, video) => {
            setUploading(false);
            setReloadKey((k) => k + 1);
            if (video?.status === "published") {
              onSelect(summary(video));
              setOpen(false);
              toast("success", "Video uploaded and selected — press “Save and publish” to put it live");
            } else {
              toast("success", "Video saved as a draft. Publish it on the Videos page to use it here.");
            }
          }}
        />
      )}
    </div>
  );
}

function Thumb({ url, small }: { url?: string | null; small?: boolean }) {
  return (
    <div
      className={`grid aspect-video shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 ${
        small ? "w-20" : "w-28"
      }`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <svg viewBox="0 0 24 24" className={small ? "size-4" : "size-5"} fill="currentColor" aria-hidden>
          <path d="M8 5.5v13l11-6.5-11-6.5Z" />
        </svg>
      )}
    </div>
  );
}

/** Small dark replica of the /videos featured block. */
function Preview({ form, video, mobile }: { form: HomeSettings; video: HomeVideoSummary | null; mobile?: boolean }) {
  return (
    <div className={`overflow-hidden bg-navy-900 p-4 text-white ${mobile ? "rounded-[22px]" : "rounded-xl border border-slate-200 shadow-sm"}`}>
      <p className="text-[9px] font-semibold tracking-wide text-gold-400">GROWTH LIBRARY / VIDEOS</p>
      <p className="mt-1 text-base font-semibold leading-snug text-cream">{form.heroTitle || "Headline"}</p>
      {form.heroSubtitle && <p className="mt-1 line-clamp-2 text-[11px] text-white/70">{form.heroSubtitle}</p>}
      <div className={`mt-3 grid gap-2 ${mobile ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_42%]"}`}>
        <div>
          <div className="relative grid aspect-video place-items-center rounded-lg border border-white/10 bg-gradient-to-br from-navy-700 to-navy-800">
            <span className="absolute left-2 top-1.5 text-[7px] font-semibold tracking-widest text-white/80">UDAAN / FEATURED SESSION</span>
            {video?.hasFile === false ? (
              <span className="rounded-full bg-black/50 px-2 py-0.5 text-[8px] text-white/80">Video coming soon</span>
            ) : (
              <span className="bg-gold grid size-7 place-items-center rounded-full text-ink">
                <svg viewBox="0 0 24 24" className="size-3" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
              </span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-1 text-[11px] font-semibold">{video ? `${video.title}.` : "Fallback video"}</p>
          <p className="text-[9px] text-white/60">
            {video ? `${Math.round(video.durationSec / 60)} min` : "—"}
            {form.level && ` • ${form.level}`}
          </p>
        </div>
        <div className="flex flex-col rounded-lg border border-white/10 bg-navy-800 p-2">
          <p className="truncate text-[7px] font-semibold text-gold-400">FEATURED SESSION • {(video?.categoryName ?? "COURSE").toUpperCase()}</p>
          <p className="mt-1 line-clamp-2 text-[10px] font-semibold">{form.sideTitle || "Title"}</p>
          {form.sideBlurb && <p className="mt-0.5 line-clamp-3 text-[8px] text-white/70">{form.sideBlurb}</p>}
          {form.showChapters && (
            <div className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5">
              {["Getting started", "Key ideas", "Next steps"].map((c) => (
                <p key={c} className="truncate text-[7px] text-white/60">▸ {c}</p>
              ))}
            </div>
          )}
          <div className="mt-auto pt-1.5">
            <p className="truncate text-[7px] font-semibold text-gold-400">{form.footerEyebrow}</p>
            <p className="truncate text-[7px] text-white/70">{form.footerText}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-20" />
      <div className="grid gap-6 xl:grid-cols-[1fr_460px]">
        <div className="space-y-6">
          <Skeleton className="h-56" />
          <Skeleton className="h-44" />
        </div>
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
