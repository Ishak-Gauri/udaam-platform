"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { PlayIcon } from "@/components/site/icons";
import { formatClock, minutes, type Video } from "@/lib/udaan-data";
import { watchHref } from "@/lib/video-links";
import { RequestAccessButton } from "./RequestAccess";
import { canWatch, useMemberSession } from "./useMemberSession";
import { VideoThumb } from "./VideoThumb";

interface FeaturedPlayerProps {
  video: Video;
  /** Text for the side card */
  sideTitle: string;
  sideBlurb: string;
  level: string;
  /** Small text at the bottom of the side card (Admin → Home page). */
  footerEyebrow?: string;
  footerText?: string;
  showChapters?: boolean;
  /** Other videos of the same course, shown as "Up next" */
  upNext?: Video[];
  /** Home page video: every logged-in member may watch it, whatever their course access. */
  openToAll?: boolean;
}

export function FeaturedPlayer({
  video,
  sideTitle,
  sideBlurb,
  level,
  footerEyebrow = "LEARN IT. PUT IT INTO PRACTICE.",
  footerText = "One session. A practical next step.",
  showChapters = true,
  upNext = [],
  openToAll = false,
}: FeaturedPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const session = useMemberSession();
  const [started, setStarted] = useState(false);
  const [playError, setPlayError] = useState(false);
  const [current, setCurrent] = useState(0);
  // Link videos (YouTube/Vimeo/Drive): the embed URL, asked from the API only when the member presses play.
  const [embed, setEmbed] = useState<{ url: string; seekable: boolean } | null>(null);
  const [directSrc, setDirectSrc] = useState<string | null>(null);
  const [embedChapter, setEmbedChapter] = useState(0);
  const [loadingLink, setLoadingLink] = useState(false);
  // Phones: the player opens full screen (real fullscreen where the browser allows it, otherwise
  // a full-screen black overlay — iPhone Safari can't make a web page element fullscreen).
  const boxRef = useRef<HTMLDivElement>(null);
  const [immersive, setImmersive] = useState(false);
  const prefetched = useRef<{ kind: "embed" | "file"; embedUrl?: string; url?: string; seekable: boolean } | null>(null);
  const realChapters = video.chapters ?? [];
  // No chapters (most YouTube videos)? Offer simple time markers so members can still jump around.
  const autoMarks = realChapters.length === 0 && video.durationSec >= 120;
  const chapters = autoMarks
    ? [
        { title: "Start", start: 0 },
        { title: "Quarter way", start: Math.floor(video.durationSec * 0.25) },
        { title: "Halfway", start: Math.floor(video.durationSec * 0.5) },
        { title: "Final part", start: Math.floor(video.durationSec * 0.75) },
      ]
    : realChapters;
  const [showFullDesc, setShowFullDesc] = useState(false);
  // Phones: chapters / about / up next as tabs, so the card stays short. Desktop shows all.
  const description = (video.description ?? "").trim();
  const sameTitle = sideTitle.replace(/\.$/, "") === video.title.replace(/\.$/, "");
  const tabs = [
    showChapters && chapters.length > 0 ? { key: "chapters", label: autoMarks ? "Jump to" : "Chapters" } : null,
    description ? { key: "about", label: "About" } : null,
    upNext.length > 0 ? { key: "next", label: "Up next" } : null,
  ].filter((t): t is { key: string; label: string } => !!t);
  const [tabState, setTab] = useState<string | null>(null);
  const tab = tabState && tabs.some((t) => t.key === tabState) ? tabState : (tabs[0]?.key ?? "");

  const isLink = video.source === "link";
  const hasMedia = !!video.src || isLink;
  // Who may play: a logged-in user with access to this video's course, or to this one video.
  // (The API checks the same rule before giving the stream/embed.)
  const canPlay = hasMedia && (openToAll ? session.status === "member" : canWatch(session, video.categoryId, Number(video.id)));

  const activeChapter = embed ? embedChapter : chapters.reduce((acc, ch, i) => (current >= ch.start ? i : acc), 0);

  const isPhone = () =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px), (pointer: coarse) and (max-width: 1024px)").matches;

  // For link videos, ask for the player URL as soon as we know the member may watch, so a tap
  // can start the video right away (browsers only allow autoplay straight after the tap).
  useEffect(() => {
    if (!canPlay || !isLink || prefetched.current) return;
    let alive = true;
    api<NonNullable<typeof prefetched.current>>(`/media/videos/${video.id}/play`, { session: "member" })
      .then((r) => alive && (prefetched.current = r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [canPlay, isLink, video.id]);

  /** Must run inside the tap itself — browsers only allow fullscreen from a user action. */
  function enterImmersive() {
    if (!isPhone()) return;
    setImmersive(true);
    const el = boxRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    try {
      if (el?.requestFullscreen) {
        void el
          .requestFullscreen({ navigationUI: "hide" })
          .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.("landscape"))
          .catch(() => undefined);
      } else el?.webkitRequestFullscreen?.();
    } catch {
      /* the overlay still covers the screen */
    }
  }

  const exitImmersive = useCallback(() => {
    setImmersive(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    try {
      (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
    } catch {
      /* ignore */
    }
  }, []);

  // Leaving real fullscreen (back button / swipe) also closes the overlay.
  useEffect(() => {
    const on = () => !document.fullscreenElement && setImmersive(false);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Esc closes the overlay; page behind doesn't scroll while it's open.
  useEffect(() => {
    if (!immersive) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && exitImmersive();
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, [immersive, exitImmersive]);

  /** On phones, YouTube may go to its own full screen when it starts (iPhone). */
  const embedSrc = (url: string) => (isPhone() ? url.replace("playsinline=1", "playsinline=0") : url);

  /** Bring the player into view (useful on phones when a chapter far below is tapped). */
  function revealPlayer() {
    const el = document.getElementById("player");
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function play(at?: number, chapterIndex?: number) {
    if (!canPlay) return;
    revealPlayer();
    enterImmersive();
    if (isLink && !directSrc) {
      if (embed && !embed.seekable && typeof at === "number") return; // Drive can't jump; keep playing
      // Start from the URL we already have (same tap → autoplay is allowed).
      const ready = prefetched.current;
      if (ready && !at) {
        if (ready.kind === "embed" && ready.embedUrl) {
          setEmbed({ url: ready.embedUrl, seekable: ready.seekable });
          setEmbedChapter(0);
          setStarted(true);
          return;
        }
        if (ready.url) {
          setDirectSrc(ready.url);
          requestAnimationFrame(() => playFile());
          return;
        }
      }
      setLoadingLink(true);
      setPlayError(false);
      try {
        const r = await api<{ kind: "embed" | "file"; embedUrl?: string; url?: string; seekable: boolean }>(
          `/media/videos/${video.id}/play${at ? `?start=${Math.floor(at)}` : ""}`,
          { session: "member" },
        );
        if (r.kind === "embed" && r.embedUrl) {
          setEmbed({ url: r.embedUrl, seekable: r.seekable });
          setEmbedChapter(chapterIndex ?? 0);
        } else if (r.url) {
          setDirectSrc(r.url); // direct .mp4 link → our own <video> player
          requestAnimationFrame(() => playFile(at));
        }
        setStarted(true);
      } catch {
        setPlayError(true);
      } finally {
        setLoadingLink(false);
      }
      return;
    }
    playFile(at);
  }

  function playFile(at?: number) {
    const el = videoRef.current;
    if (!el) return;
    if (typeof at === "number") el.currentTime = at;
    setStarted(true);
    void el.play().catch(() => {
      /* Autoplay can be blocked; native controls stay available. */
    });
    // iPhone: use the native full-screen video player.
    const ios = el as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    if (isPhone() && !document.fullscreenElement && ios.webkitEnterFullscreen) {
      try {
        ios.webkitEnterFullscreen();
      } catch {
        /* overlay mode is enough */
      }
    }
  }

  const loginHref = `/login?next=${encodeURIComponent(`/videos?v=${video.slug}`)}`;

  return (
    <div id="player" className="grid scroll-mt-24 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Player */}
      <div>
        <div
          ref={boxRef}
          className={
            immersive
              ? "fixed inset-0 z-[80] flex items-center justify-center bg-black"
              : "relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black"
          }
        >
          {immersive && (
            <button
              type="button"
              onClick={exitImmersive}
              aria-label="Close full screen"
              className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 grid size-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
            >
              <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
              </svg>
            </button>
          )}
          {embed && (
            <iframe
              key={embed.url}
              src={embedSrc(embed.url)}
              title={video.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className={immersive ? "aspect-video max-h-full w-full border-0" : "absolute inset-0 size-full border-0"}
            />
          )}
          {canPlay && !embed && (!isLink || directSrc) && (
            <video
              ref={videoRef}
              src={directSrc ?? video.src}
              poster={video.thumbnail}
              controls={started}
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              playsInline
              preload="metadata"
              className={immersive ? "max-h-full w-full object-contain" : "absolute inset-0 size-full object-contain"}
              onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
              onPlay={() => setStarted(true)}
              onError={() => setPlayError(true)}
            />
          )}

          {immersive && loadingLink && (
            <span className="bg-gold-400/80 size-14 animate-pulse rounded-full" aria-label="Loading video" />
          )}
          {!started && !embed && !immersive && (
            <div className="absolute inset-0">
              {/* Link videos have no <video> poster, so always draw the thumbnail for them */}
              {!(canPlay && video.thumbnail && !isLink) && (
                <VideoThumb src={video.thumbnail} alt="" category={video.category} sizes="(min-width:1024px) 66vw, 100vw" priority />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/40" />
              <p className="absolute left-4 top-4 text-[11px] font-semibold tracking-[0.15em] text-white sm:left-5 sm:top-5 sm:text-xs">
                UDAAN <span className="mx-1.5 text-white/60">/</span> FEATURED SESSION
              </p>
              <div className="absolute inset-0 grid place-items-center p-4 text-center">
                <PlayerOverlay
                  hasFile={hasMedia}
                  session={session.status}
                  canPlay={canPlay}
                  loginHref={loginHref}
                  courseName={video.categoryName}
                  requestTarget={{ videoId: Number(video.id), title: video.title, categoryId: video.categoryId, categoryName: video.categoryName }}
                  onPlay={() => void play()}
                  busy={loadingLink}
                  title={video.title}
                />
              </div>
            </div>
          )}

          {playError && (
            <p className="absolute inset-x-4 bottom-4 rounded-lg bg-black/80 px-4 py-2 text-center text-sm text-white">
              This video couldn&apos;t be loaded. Please refresh the page or log in again.
            </p>
          )}
        </div>

        <h1 className="mt-5 text-2xl font-semibold text-white sm:text-3xl">{video.title}.</h1>
        <p className="mt-1.5 text-sm text-white/70">
          {minutes(video.durationSec)} {level && <><span aria-hidden className="mx-1.5">•</span> {level}</>}
        </p>
      </div>

      {/* Side card */}
      <aside className="flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-navy-800 to-navy-700 p-5 sm:p-6 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:overscroll-contain *:shrink-0">
        <p className="text-[11px] font-semibold tracking-wide text-gold-400">
          FEATURED SESSION <span aria-hidden className="mx-1">•</span> {video.categoryName.toUpperCase()}
        </p>
        {/* The video title is already under the player — show it here only if it's different text */}
        {!sameTitle && <h2 className="mt-3 text-lg font-semibold text-white lg:text-xl">{sideTitle}</h2>}
        {sideBlurb && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-white/75 lg:mt-2 lg:line-clamp-none">{sideBlurb}</p>}

        {/* Session details */}
        <dl className="mt-4 grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-white/5 text-center">
          <div className="px-2 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Length</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">{formatClock(video.durationSec)}</dd>
          </div>
          <div className="px-2 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/50">{autoMarks ? "Markers" : "Chapters"}</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">{chapters.length || "—"}</dd>
          </div>
          <div className="px-2 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Source</dt>
            <dd className="mt-0.5 text-sm font-semibold text-white">
              {video.provider === "youtube" ? "YouTube" : video.provider === "vimeo" ? "Vimeo" : video.provider === "gdrive" ? "Drive" : "Udaan"}
            </dd>
          </div>
        </dl>

        {tabs.length > 1 && (
          <div className="mt-4 flex rounded-xl bg-white/5 p-1 lg:hidden" role="tablist" aria-label="Session details">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 rounded-lg px-2 py-2 text-[13px] font-medium transition ${
                  tab === t.key ? "bg-gold-400 text-ink shadow" : "text-white/70 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {showChapters && chapters.length > 0 && (
          <section className={`mt-4 lg:mt-0 ${tab === "chapters" ? "" : "hidden"} lg:block`}>
            <div className="my-5 hidden h-px bg-white/15 lg:block" />
            <div className="flex items-baseline justify-between">
              <h3 className="hidden font-medium text-white lg:block">{autoMarks ? "Jump to" : "In this session"}</h3>
              <p className="text-xs text-white/60">{autoMarks ? "Tap a time to start there" : `${chapters.length} chapters`}</p>
            </div>
            <ol className="mt-3 space-y-1.5">
              {chapters.map((ch, i) => {
                const active = started ? i === activeChapter : i === 0;
                return (
                  <li key={`${ch.start}-${i}`}>
                    <button
                      type="button"
                      onClick={() => void play(ch.start, i)}
                      disabled={!canPlay}
                      title={canPlay ? `Play from ${formatClock(ch.start)}` : undefined}
                      aria-current={active ? "step" : undefined}
                      className={`flex w-full items-center gap-4 rounded-lg border px-4 py-3 text-left transition disabled:cursor-default ${
                        active ? "border-gold-400/60 bg-white/10" : "border-transparent hover:bg-white/5"
                      }`}
                    >
                      <span className="w-5 text-xs text-white/60">
                        {active ? <PlayIcon className="size-3 text-gold-400" /> : String(i + 1).padStart(2, "0")}
                      </span>
                      <span>
                        <span className={`block text-sm ${active ? "font-medium text-gold-200" : "text-white"}`}>{ch.title}</span>
                        <span className={`block text-xs ${active ? "text-gold-400" : "text-white/55"}`}>{formatClock(ch.start)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* About this session (description) */}
        {description && (
          <section className={`mt-4 lg:mt-0 ${tab === "about" ? "" : "hidden"} lg:block`}>
            <div className="my-5 hidden h-px bg-white/15 lg:block" />
            <h3 className="hidden font-medium text-white lg:block">About this session</h3>
            <p className={`whitespace-pre-line lg:mt-2 break-words text-sm leading-relaxed text-white/70 ${showFullDesc ? "" : "line-clamp-5"}`}>
              {description}
            </p>
            {description.length > 260 && (
              <button
                type="button"
                onClick={() => setShowFullDesc((v) => !v)}
                className="mt-1.5 self-start text-xs font-semibold text-gold-300 hover:text-gold-200"
              >
                {showFullDesc ? "Show less" : "Show more"}
              </button>
            )}
          </section>
        )}

        {/* Up next in this course */}
        {upNext.length > 0 && (
          <section className={`mt-4 lg:mt-0 ${tab === "next" ? "" : "hidden"} lg:block`}>
            <div className="my-5 hidden h-px bg-white/15 lg:block" />
            <h3 className="hidden font-medium text-white lg:block">Up next</h3>
            <ul className="space-y-2 lg:mt-3">
              {upNext.slice(0, 4).map((v) => (
                <li key={v.id}>
                  <Link href={watchHref(v)} className="group flex gap-3 rounded-lg p-1.5 transition hover:bg-white/5">
                    <span className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-md bg-navy-900">
                      {v.thumbnail && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
                      )}
                      <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 text-[10px] tabular-nums text-white">
                        {formatClock(v.durationSec)}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-sm leading-snug text-white/85 group-hover:text-white">{v.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(footerEyebrow || footerText) && (
          <div className="mt-auto hidden pt-6 lg:block">
            {footerEyebrow && <p className="text-[11px] font-semibold tracking-wide text-gold-400">{footerEyebrow}</p>}
            {footerText && <p className="mt-1 text-sm text-white/75">{footerText}</p>}
          </div>
        )}
      </aside>
    </div>
  );
}

function PlayerOverlay({
  hasFile,
  session,
  canPlay,
  loginHref,
  courseName,
  requestTarget,
  onPlay,
  title,
  busy,
}: {
  hasFile: boolean;
  session: "loading" | "guest" | "member";
  canPlay: boolean;
  loginHref: string;
  courseName: string;
  requestTarget: { videoId: number; title: string; categoryId: number; categoryName: string };
  onPlay: () => void;
  title: string;
  busy?: boolean;
}) {
  if (!hasFile) {
    return <p className="rounded-full bg-black/60 px-4 py-2 text-sm text-white/85">Video coming soon</p>;
  }
  if (session === "loading") {
    return <span className="bg-gold-400/70 grid size-16 animate-pulse place-items-center rounded-full sm:size-20" aria-label="Loading" />;
  }
  if (canPlay) {
    return (
      <button type="button" onClick={onPlay} disabled={busy} className="flex flex-col items-center gap-2 text-white" aria-label={`Play ${title}`}>
        <span className={`bg-gold grid size-16 place-items-center rounded-full text-ink shadow-xl transition-transform hover:scale-105 sm:size-20 ${busy ? "animate-pulse" : ""}`}>
          <PlayIcon className="ml-1 size-7 sm:size-8" />
        </span>
        <span className="text-sm font-medium sm:text-base">{busy ? "Loading…" : "Watch session"}</span>
      </button>
    );
  }
  if (session === "guest") {
    return (
      <div className="flex flex-col items-center gap-3">
        <LockIcon />
        <p className="max-w-xs text-sm text-white/90 sm:text-base">Log in to watch this session.</p>
        <Link href={loginHref} className="bg-gold rounded-full px-6 py-2.5 text-sm font-semibold text-ink">
          Log in
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <LockIcon />
      <p className="max-w-sm text-sm text-white/90 sm:text-base">
        This video (<strong>{courseName}</strong>) isn&apos;t in your plan yet.
      </p>
      <RequestAccessButton target={requestTarget} variant="solid" />
    </div>
  );
}

function LockIcon() {
  return (
    <span className="grid size-14 place-items-center rounded-full bg-black/50 text-gold-300 ring-1 ring-gold-400/50">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    </span>
  );
}
