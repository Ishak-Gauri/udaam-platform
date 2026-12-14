import Link from "next/link";
import { SearchIcon } from "@/components/site/icons";
import type { VideoPage } from "@/lib/udaan-data";
import { VideoCardDark, VideoCardLight } from "./VideoCard";

interface VideoGridProps {
  /** One page of videos, already paged and searched by the server. */
  data: VideoPage;
  heading: string;
  /** Shown under the heading when not searching (the count is added automatically). */
  subtitle: string;
  tone: "dark" | "light";
  /** Page the grid lives on, e.g. "/videos" or "/videos/education". */
  basePath: string;
  /** Current search text (from ?q=). */
  query?: string;
  /** Other URL params to keep when paging/searching (e.g. the playing video `v`). */
  keep?: Record<string, string | undefined>;
}

const n = (x: number) => x.toLocaleString("en-IN");

/** Builds a link to this grid with the given page/search, keeping other params; jumps to the grid. */
function hrefFor(basePath: string, keep: VideoGridProps["keep"], page: number, query?: string) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(keep ?? {})) if (v) p.set(k, v);
  if (query) p.set("q", query);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `${basePath}${qs ? `?${qs}` : ""}#videos`;
}

/**
 * Paged video grid. Search and paging happen on the server, so the page stays the
 * same length and loads equally fast with 20 or 20,000 videos. Works without JavaScript.
 */
export function VideoGrid({ data, heading, subtitle, tone, basePath, query = "", keep }: VideoGridProps) {
  const { videos, page, totalPages, total, limit } = data;
  const dark = tone === "dark";
  const Card = dark ? VideoCardDark : VideoCardLight;
  const q = query.trim();
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <section id="videos" aria-labelledby="grid-heading" className="scroll-mt-24">
      {/* Heading + search */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="grid-heading" className={`text-2xl font-semibold sm:text-3xl ${dark ? "text-white" : "text-ink"}`}>
            {heading}
          </h2>
          <p className={`mt-1.5 text-sm ${dark ? "text-white/65" : "text-slate-500"}`}>
            {q ? (
              <>
                {n(total)} result{total === 1 ? "" : "s"} for “{q}” ·{" "}
                <Link href={hrefFor(basePath, keep, 1)} className={dark ? "text-gold-200 hover:underline" : "text-gold-700 hover:underline"}>
                  Clear search
                </Link>
              </>
            ) : (
              <>
                {n(total)} video{total === 1 ? "" : "s"} <span aria-hidden>•</span> {subtitle}
              </>
            )}
          </p>
        </div>
        <form action={basePath} method="get" role="search" className="relative w-full sm:w-80">
          {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <label htmlFor="video-search" className="sr-only">Search videos</label>
          <SearchIcon
            className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 ${dark ? "text-white/70" : "text-slate-500"}`}
          />
          <input
            id="video-search"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Search videos and press Enter"
            className={`h-12 w-full rounded-lg border pl-11 pr-4 text-[15px] outline-none transition ${
              dark
                ? "border-white/25 bg-transparent text-white placeholder:text-white/60 focus:border-gold-400"
                : "border-slate-300 bg-slate-50 text-ink placeholder:text-slate-500 focus:border-gold-500 focus:bg-white"
            }`}
          />
        </form>
      </div>

      {/* Grid */}
      {videos.length > 0 ? (
        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-y-14">
          {videos.map((video, i) => (
            <li key={video.id}>
              <Card video={video} priority={page === 1 && i < 3} />
            </li>
          ))}
        </ul>
      ) : (
        <div
          className={`mt-8 rounded-xl border border-dashed px-6 py-14 text-center ${
            dark ? "border-white/20 text-white/70" : "border-slate-300 text-slate-500"
          }`}
        >
          <p className={`font-medium ${dark ? "text-white" : "text-ink"}`}>{q ? "No videos found" : "No videos here yet"}</p>
          <p className="mt-1 text-sm">{q ? "Try a different word, or clear the search." : "New sessions are added regularly. Check back soon."}</p>
          {q && (
            <Link href={hrefFor(basePath, keep, 1)} className="bg-gold mt-5 inline-block rounded-full px-5 py-2 text-sm font-semibold text-ink">
              Clear search
            </Link>
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <nav
          aria-label="Video pages"
          className={`mt-14 flex flex-col items-center justify-between gap-4 border-t pt-6 sm:flex-row ${
            dark ? "border-white/10" : "border-slate-200"
          }`}
        >
          <p className={`text-sm ${dark ? "text-white/60" : "text-slate-500"}`}>
            Showing <span className={dark ? "text-white" : "text-ink"}>{n(from)}–{n(to)}</span> of{" "}
            <span className={dark ? "text-white" : "text-ink"}>{n(total)}</span> videos
          </p>
          <Pager page={Math.min(page, totalPages)} totalPages={totalPages} dark={dark} href={(p) => hrefFor(basePath, keep, p, q)} />
        </nav>
      )}
    </section>
  );
}

/** 1 … 4 5 [6] 7 8 … 2,224 with Previous/Next. Phones get "Page 6 of 2,224". */
function Pager({ page, totalPages, dark, href }: { page: number; totalPages: number; dark: boolean; href: (p: number) => string }) {
  const pages = pageList(page, totalPages);
  const base = "grid h-10 min-w-10 place-items-center rounded-lg px-3 text-sm tabular-nums transition";
  const idle = dark ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-slate-600 hover:bg-slate-100 hover:text-ink";
  const current = dark ? "bg-gold font-semibold text-ink" : "bg-ink font-semibold text-white";
  const edgeBase = "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm transition";
  const edge = `${edgeBase} font-medium ${dark ? "border-white/20 text-white hover:border-white/50" : "border-slate-300 text-ink hover:border-ink"}`;
  const disabled = `${edgeBase} opacity-35 ${dark ? "border-white/20 text-white" : "border-slate-300 text-ink"}`;

  return (
    <div className="flex items-center gap-1.5">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={edge} aria-label="Previous page">
          <span aria-hidden>←</span> <span className="hidden sm:inline">Previous</span>
        </Link>
      ) : (
        <span className={disabled} aria-disabled>
          <span aria-hidden>←</span> <span className="hidden sm:inline">Previous</span>
        </span>
      )}

      <span className={`px-3 text-sm sm:hidden ${dark ? "text-white/80" : "text-slate-600"}`}>
        Page {n(page)} of {n(totalPages)}
      </span>
      <ul className="hidden items-center gap-1 sm:flex">
        {pages.map((p, i) =>
          p === "…" ? (
            <li key={`gap-${i}`} className={`px-1 text-sm ${dark ? "text-white/40" : "text-slate-400"}`} aria-hidden>
              …
            </li>
          ) : (
            <li key={p}>
              <Link href={href(p)} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`} className={`${base} ${p === page ? current : idle}`}>
                {n(p)}
              </Link>
            </li>
          ),
        )}
      </ul>

      {page < totalPages ? (
        <Link href={href(page + 1)} rel="next" className={edge} aria-label="Next page">
          <span className="hidden sm:inline">Next</span> <span aria-hidden>→</span>
        </Link>
      ) : (
        <span className={disabled} aria-disabled>
          <span className="hidden sm:inline">Next</span> <span aria-hidden>→</span>
        </span>
      )}
    </div>
  );
}

function pageList(page: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(total - 1, page + 1);
  if (start > 2) out.push("…");
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}
