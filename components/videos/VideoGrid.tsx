"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ArrowDownIcon, SearchIcon } from "@/components/site/icons";
import type { Video } from "@/lib/udaan-data";
import { VideoCardDark, VideoCardLight } from "./VideoCard";

interface VideoGridProps {
  videos: Video[];
  heading: string;
  subtitle: string;
  tone: "dark" | "light";
  /** Show this many videos first, then reveal the rest with "More Videos". */
  pageSize?: number;
}

export function VideoGrid({ videos, heading, subtitle, tone, pageSize }: VideoGridProps) {
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(pageSize ?? Infinity);
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter((v) =>
      [v.title, v.topic, v.categoryName].some((s) => s.toLowerCase().includes(q)),
    );
  }, [videos, deferredQuery]);

  const searching = deferredQuery.trim().length > 0;
  const shown = searching ? filtered : filtered.slice(0, visible);
  const hasMore = !searching && filtered.length > shown.length;
  const dark = tone === "dark";
  const Card = dark ? VideoCardDark : VideoCardLight;

  return (
    <section aria-labelledby="grid-heading">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="grid-heading"
            className={`text-2xl font-semibold sm:text-3xl ${dark ? "text-white" : "text-ink"}`}
          >
            {heading}
          </h2>
          <p className={`mt-1.5 text-sm ${dark ? "text-white/65" : "text-slate-500"}`}>
            {searching ? `${filtered.length} result${filtered.length === 1 ? "" : "s"} for “${deferredQuery.trim()}”` : subtitle}
          </p>
        </div>
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Search videos</span>
          <SearchIcon
            className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 ${dark ? "text-white/70" : "text-slate-500"}`}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search videos..."
            className={`h-12 w-full rounded-lg border pl-11 pr-4 text-[15px] outline-none transition ${
              dark
                ? "border-white/25 bg-transparent text-white placeholder:text-white/60 focus:border-gold-400"
                : "border-slate-300 bg-slate-50 text-ink placeholder:text-slate-500 focus:border-gold-500 focus:bg-white"
            }`}
          />
        </label>
      </div>

      {shown.length > 0 ? (
        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-14">
          {shown.map((video, i) => (
            <li key={video.id}>
              <Card video={video} priority={i < 3} />
            </li>
          ))}
        </ul>
      ) : (
        <div
          className={`mt-8 rounded-xl border border-dashed px-6 py-14 text-center ${
            dark ? "border-white/20 text-white/70" : "border-slate-300 text-slate-500"
          }`}
        >
          <p className={`font-medium ${dark ? "text-white" : "text-ink"}`}>No videos found</p>
          <p className="mt-1 text-sm">Try a different word, or clear the search.</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="bg-gold mt-5 rounded-full px-5 py-2 text-sm font-semibold text-ink"
          >
            Clear search
          </button>
        </div>
      )}

      {hasMore && (
        <div className="mt-12 flex justify-center">
          <button
            type="button"
            onClick={() => setVisible((n) => n + (pageSize ?? 9))}
            className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-lg font-medium transition ${
              dark ? "text-white hover:text-gold-200" : "text-ink hover:text-gold-700"
            }`}
          >
            More Videos <ArrowDownIcon className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}
