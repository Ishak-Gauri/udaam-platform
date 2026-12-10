"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { PlayIcon } from "@/components/site/icons";
import { formatClock, minutes, type Video } from "@/lib/udaan-data";
import { RequestAccessButton } from "./RequestAccess";
import { canWatch, useMemberSession } from "./useMemberSession";
import { VideoThumb } from "./VideoThumb";

interface FeaturedPlayerProps {
  video: Video;
  /** Text for the side card */
  sideTitle: string;
  sideBlurb: string;
  level: string;
}

export function FeaturedPlayer({ video, sideTitle, sideBlurb, level }: FeaturedPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const session = useMemberSession();
  const [started, setStarted] = useState(false);
  const [playError, setPlayError] = useState(false);
  const [current, setCurrent] = useState(0);
  const chapters = video.chapters ?? [];

  // Who may play: a logged-in user with access to this video's course, or to this one video.
  const canPlay = !!video.src && canWatch(session, video.categoryId, Number(video.id));

  const activeChapter = chapters.reduce((acc, ch, i) => (current >= ch.start ? i : acc), 0);

  function play(at?: number) {
    const el = videoRef.current;
    if (!el || !canPlay) return;
    if (typeof at === "number") el.currentTime = at;
    setStarted(true);
    void el.play().catch(() => {
      /* Autoplay can be blocked; native controls stay available. */
    });
  }

  const loginHref = `/login?next=${encodeURIComponent(`/videos?v=${video.slug}`)}`;

  return (
    <div id="player" className="grid scroll-mt-24 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Player */}
      <div>
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black">
          {canPlay && (
            <video
              ref={videoRef}
              src={video.src}
              poster={video.thumbnail}
              controls={started}
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              playsInline
              preload="metadata"
              className="absolute inset-0 size-full object-contain"
              onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
              onPlay={() => setStarted(true)}
              onError={() => setPlayError(true)}
            />
          )}

          {!started && (
            <div className="absolute inset-0">
              {!(canPlay && video.thumbnail) && (
                <VideoThumb src={video.thumbnail} alt="" category={video.category} sizes="(min-width:1024px) 66vw, 100vw" priority />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/40" />
              <p className="absolute left-4 top-4 text-[11px] font-semibold tracking-[0.15em] text-white sm:left-5 sm:top-5 sm:text-xs">
                UDAAN <span className="mx-1.5 text-white/60">/</span> FEATURED SESSION
              </p>
              <div className="absolute inset-0 grid place-items-center p-4 text-center">
                <PlayerOverlay
                  hasFile={!!video.src}
                  session={session.status}
                  canPlay={canPlay}
                  loginHref={loginHref}
                  courseName={video.categoryName}
                  requestTarget={{ videoId: Number(video.id), title: video.title, categoryId: video.categoryId, categoryName: video.categoryName }}
                  onPlay={() => play()}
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
      <aside className="flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-navy-800 to-navy-700 p-5 sm:p-6">
        <p className="text-[11px] font-semibold tracking-wide text-gold-400">
          FEATURED SESSION <span aria-hidden className="mx-1">•</span> {video.categoryName.toUpperCase()}
        </p>
        <h2 className="mt-3 text-xl font-semibold text-white">{sideTitle}</h2>
        {sideBlurb && <p className="mt-2 text-sm leading-relaxed text-white/75">{sideBlurb}</p>}

        {chapters.length > 0 && (
          <>
            <div className="my-5 h-px bg-white/15" />
            <div className="flex items-baseline justify-between">
              <h3 className="font-medium text-white">In this session</h3>
              <p className="text-xs text-white/60">{chapters.length} chapters</p>
            </div>
            <ol className="mt-3 space-y-1.5">
              {chapters.map((ch, i) => {
                const active = started ? i === activeChapter : i === 0;
                return (
                  <li key={`${ch.start}-${i}`}>
                    <button
                      type="button"
                      onClick={() => play(ch.start)}
                      disabled={!canPlay}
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
          </>
        )}

        <div className="mt-auto pt-6">
          <p className="text-[11px] font-semibold tracking-wide text-gold-400">LEARN IT. PUT IT INTO PRACTICE.</p>
          <p className="mt-1 text-sm text-white/75">One session. A practical next step.</p>
        </div>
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
}: {
  hasFile: boolean;
  session: "loading" | "guest" | "member";
  canPlay: boolean;
  loginHref: string;
  courseName: string;
  requestTarget: { videoId: number; title: string; categoryId: number; categoryName: string };
  onPlay: () => void;
  title: string;
}) {
  if (!hasFile) {
    return <p className="rounded-full bg-black/60 px-4 py-2 text-sm text-white/85">Video coming soon</p>;
  }
  if (session === "loading") {
    return <span className="bg-gold-400/70 grid size-16 animate-pulse place-items-center rounded-full sm:size-20" aria-label="Loading" />;
  }
  if (canPlay) {
    return (
      <button type="button" onClick={onPlay} className="flex flex-col items-center gap-2 text-white" aria-label={`Play ${title}`}>
        <span className="bg-gold grid size-16 place-items-center rounded-full text-ink shadow-xl transition-transform hover:scale-105 sm:size-20">
          <PlayIcon className="ml-1 size-7 sm:size-8" />
        </span>
        <span className="text-sm font-medium sm:text-base">Watch session</span>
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
