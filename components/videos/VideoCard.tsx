"use client";

import Link from "next/link";
import { ChevronRightIcon, PlayIcon } from "@/components/site/icons";
import { formatDuration, minutes, type Video } from "@/lib/udaan-data";
import { watchHref } from "@/lib/video-links";
import { RequestAccessButton } from "./RequestAccess";
import { canWatch, useMemberSession } from "./useMemberSession";
import { VideoThumb } from "./VideoThumb";

const SIZES = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";


function requestTarget(video: Video) {
  return { videoId: Number(video.id), title: video.title, categoryId: video.categoryId, categoryName: video.categoryName };
}

/** True when the logged-in user can't play this video (no course / single-video access). */
function useLocked(video: Video) {
  const session = useMemberSession();
  return session.status === "member" && !canWatch(session, video.categoryId, Number(video.id));
}

function LockBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white ${className}`}>
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      Locked
    </span>
  );
}

/** Dark card used on the "All videos" library page. */
export function VideoCardDark({ video, priority }: { video: Video; priority?: boolean }) {
  const locked = useLocked(video);
  return (
    <article className="group">
      <Link
        href={watchHref(video)}
        className="relative block aspect-video overflow-hidden rounded-xl border border-white/10 bg-navy-800"
        aria-label={`Play ${video.title}`}
      >
        <VideoThumb src={video.thumbnail} alt="" category={video.category} sizes={SIZES} priority={priority} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-black/20" />
        <span className="bg-gold absolute left-3 top-3 rounded-sm px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
          {video.categoryName}
        </span>
        <span className="absolute right-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
          {formatDuration(video.durationSec)}
        </span>
        <span className="absolute inset-0 grid place-items-center">
          {locked ? (
            <LockBadge />
          ) : (
            <span className="flex flex-col items-center gap-1.5">
              <span className="bg-gold grid h-11 w-14 place-items-center rounded-xl text-ink shadow-lg transition-transform group-hover:scale-110">
                <PlayIcon className="size-5" />
              </span>
              <span className="text-[11px] font-semibold tracking-[0.15em] text-white/90">PLAY VIDEO</span>
            </span>
          )}
        </span>
        {/* Player-style progress bar, as in the design */}
        <span className="absolute inset-x-3 bottom-3 flex items-center gap-2 text-[10px] text-white/85" aria-hidden>
          <PlayIcon className="size-2.5" />
          <span className="tabular-nums">00:00 / {formatDuration(video.durationSec)}</span>
          <span className="h-0.5 flex-1 rounded-full bg-white/30" />
        </span>
      </Link>
      <h3 className="mt-3 text-lg font-medium leading-snug text-white sm:text-xl">
        <Link href={watchHref(video)} className="hover:text-gold-200">
          {video.title}
        </Link>
      </h3>
      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs sm:text-[13px]">
        <p className="text-white/65">
          {video.topic} <span aria-hidden className="mx-1.5">•</span> {minutes(video.durationSec)}
        </p>
        {locked ? (
          <RequestAccessButton target={requestTarget(video)} />
        ) : (
          <Link
            href={watchHref(video)}
            className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-gold-400 hover:text-gold-200"
            tabIndex={-1}
          >
            Watch video <ChevronRightIcon className="size-3.5" />
          </Link>
        )}
      </div>
    </article>
  );
}

/** Light card used on category pages. */
export function VideoCardLight({ video, priority }: { video: Video; priority?: boolean }) {
  const locked = useLocked(video);
  return (
    <article className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-lg hover:shadow-slate-900/5">
      <Link
        href={watchHref(video)}
        className="relative block aspect-video overflow-hidden bg-slate-200"
        aria-label={`Play ${video.title}`}
      >
        <VideoThumb src={video.thumbnail} alt="" category={video.category} sizes={SIZES} priority={priority} />
        <span className="absolute inset-0 grid place-items-center">
          {locked ? (
            <LockBadge />
          ) : (
            <span className="bg-gold grid size-11 place-items-center rounded-full text-ink shadow-lg transition-transform group-hover:scale-110">
              <PlayIcon className="ml-0.5 size-4" />
            </span>
          )}
        </span>
        <span className="absolute bottom-3 right-3 rounded-md bg-black/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
          {formatDuration(video.durationSec)}
        </span>
      </Link>
      <div className="px-5 pb-7 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-gold-700">
          {video.categoryName}
        </p>
        <h3 className="mt-2 text-lg font-medium leading-snug text-ink sm:text-xl">
          <Link href={watchHref(video)} className="hover:text-gold-700">
            {video.title}
          </Link>
        </h3>
        <p className="mt-2 text-sm text-slate-500">
          {video.topic} <span aria-hidden className="mx-1.5">•</span> {minutes(video.durationSec)}
        </p>
        {locked && (
          <div className="mt-3">
            <RequestAccessButton target={requestTarget(video)} variant="light" />
          </div>
        )}
      </div>
    </article>
  );
}
