"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Category } from "@/lib/udaan-data";
import { useMemberSession } from "./useMemberSession";

interface CategoryPillsProps {
  categories: Category[];
  /** Slug of the active category, or undefined for "All videos". */
  active?: string;
  tone: "dark" | "light";
}

/** How many results the "All courses" panel renders at once (search narrows the rest). */
const PANEL_LIMIT = 60;

/**
 * Course navigation that stays one line tall with 5 or 5,000 courses:
 *  - one scrollable row of pills in the admin's "Display order" (the API sends them sorted);
 *    the current course is scrolled into view instead of being moved to the front;
 *    arrow buttons on larger screens;
 *  - an "All courses" button that opens a searchable list of every course.
 */
export function CategoryPills({ categories, active, tone }: CategoryPillsProps) {
  const session = useMemberSession();
  const router = useRouter();
  const mine = useMemo(
    () => new Set(session.status === "member" ? session.user.courses.filter((c) => c.active).map((c) => c.slug) : []),
    [session],
  );

  // Keep the admin's Display order exactly as the API sends it (sort_order, then name).
  const ordered = categories;

  // ---- scroll row
  const rowRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const update = () =>
      setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [ordered]);

  // Bring the current course's pill into view (without moving it out of order).
  useEffect(() => {
    const el = rowRef.current;
    const pill = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !pill) return;
    const box = el.getBoundingClientRect();
    const p = pill.getBoundingClientRect();
    if (p.left >= box.left && p.right <= box.right) return; // already visible
    el.scrollTo({ left: Math.max(0, el.scrollLeft + p.left - box.left - (box.width - p.width) / 2) });
  }, [active, ordered]);
  const scrollBy = (dir: 1 | -1) => rowRef.current?.scrollBy({ left: dir * rowRef.current.clientWidth * 0.8, behavior: "smooth" });

  // ---- "All courses" panel
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const openPanel = () => {
    setQuery("");
    setOnlyMine(false);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => searchRef.current?.focus());
  };
  const matches = useMemo(() => {
    // Every word must appear somewhere in the name: "demo 01" finds "Demo Leadership 001".
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return ordered.filter(
      (c) => (!onlyMine || mine.has(c.slug)) && words.every((w) => c.name.toLowerCase().includes(w)),
    );
  }, [ordered, query, onlyMine, mine]);

  // "Your courses" and "More courses" as separate groups (one "Results" group while searching).
  const groups = useMemo(() => {
    const shown = matches.slice(0, PANEL_LIMIT);
    if (query.trim() || onlyMine || mine.size === 0)
      return [{ title: query.trim() ? "Results" : onlyMine ? "Your courses" : "All courses", total: matches.length, items: shown }];
    const own = shown.filter((c) => mine.has(c.slug));
    const rest = shown.filter((c) => !mine.has(c.slug));
    return [
      { title: "Your courses", total: mine.size, items: own },
      { title: "More courses", total: matches.length - mine.size, items: rest },
    ].filter((g) => g.items.length > 0);
  }, [matches, query, onlyMine, mine]);

  const dark = tone === "dark";
  const pill = (isActive: boolean) =>
    `flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 ${
      isActive
        ? "border-gold-500 bg-gold font-semibold text-ink"
        : dark
          ? "border-white/15 bg-white/5 text-white/85 hover:border-white/40 hover:text-white"
          : "border-slate-300 bg-white text-ink hover:border-gold-500"
    }`;
  const fadeFrom = dark ? "from-navy-800" : "from-cream";
  const iconBtn = `hidden size-10 shrink-0 place-items-center rounded-full border transition disabled:opacity-30 md:grid ${
    dark ? "border-white/20 text-white hover:bg-white/10" : "border-slate-300 text-ink hover:bg-white"
  }`;

  return (
    <nav aria-label="Courses">
      <div className="flex items-center gap-2">
        {/* Scroll row */}
        <div className="relative min-w-0 flex-1">
          <ul ref={rowRef} className="scrollbar-none flex snap-x gap-2 overflow-x-auto scroll-smooth py-1">
            <li className="snap-start">
              <Link href="/videos" aria-current={active ? undefined : "page"} className={`${pill(!active)} font-semibold`}>
                All videos
              </Link>
            </li>
            {ordered.map((c) => (
              <li key={c.slug} className="snap-start">
                <Link href={`/videos/${c.slug}`} aria-current={c.slug === active ? "page" : undefined} className={pill(c.slug === active)}>
                  {mine.has(c.slug) && <span className="size-1.5 rounded-full bg-emerald-500" title="You have access" aria-hidden />}
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
          {edges.left && (
            <span className={`pointer-events-none absolute inset-y-0 left-0 hidden w-12 bg-gradient-to-r ${fadeFrom} to-transparent sm:block`} aria-hidden />
          )}
          {edges.right && (
            <span className={`pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l ${fadeFrom} to-transparent`} aria-hidden />
          )}
        </div>

        <button type="button" onClick={() => scrollBy(-1)} disabled={!edges.left} aria-label="Scroll courses left" className={iconBtn}>
          <Chevron dir="left" />
        </button>
        <button type="button" onClick={() => scrollBy(1)} disabled={!edges.right} aria-label="Scroll courses right" className={iconBtn}>
          <Chevron dir="right" />
        </button>
        <button
          type="button"
          onClick={openPanel}
          className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${
            dark ? "border-gold-400 text-gold-200 hover:bg-gold-400/10" : "border-ink bg-ink text-white hover:bg-navy-800"
          }`}
        >
          <GridIcon />
          <span className="hidden sm:inline">All courses</span>
          <span className={`tabular-nums ${dark ? "text-white/60" : "text-white/70"}`}>{categories.length}</span>
        </button>
      </div>

      {/* Searchable list of every course */}
      <dialog
        ref={dialogRef}
        aria-labelledby="all-courses-title"
        onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
        className="m-auto max-h-none w-[min(60rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-navy-900/75 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none"
      >
        {/* Phones: bottom sheet (92% of the screen). Tablet/desktop: centred panel. */}
        <div className="flex h-[92dvh] flex-col sm:h-[min(82dvh,46rem)]">
          {/* Header */}
          <div className="border-b border-slate-200 px-4 pb-3 pt-2 sm:px-6 sm:pb-4 sm:pt-5">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 sm:hidden" aria-hidden />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="all-courses-title" className="text-base font-semibold tracking-tight sm:text-lg">Browse courses</h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  {categories.length.toLocaleString("en-IN")} courses
                  {mine.size > 0 && ` · ${mine.size} unlocked for you`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close"
                className="grid size-9 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-ink"
              >
                <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:mt-4 sm:flex-row">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search courses</span>
                <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="m13.5 13.5 3 3" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter opens the first match
                    if (e.key === "Enter" && matches[0]) {
                      e.preventDefault();
                      dialogRef.current?.close();
                      router.push(`/videos/${matches[0].slug}`);
                    }
                  }}
                  placeholder="Search by course name…"
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:ring-4 focus:ring-gold-400/20"
                />
              </label>
              {mine.size > 0 && (
                <div className="flex shrink-0 rounded-xl bg-slate-100 p-1 text-sm" role="group" aria-label="Show">
                  {[
                    { v: false, label: "All", n: categories.length },
                    { v: true, label: "My courses", n: mine.size },
                  ].map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      aria-pressed={onlyMine === t.v}
                      onClick={() => setOnlyMine(t.v)}
                      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 font-medium transition ${
                        onlyMine === t.v ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"
                      }`}
                    >
                      {t.label}
                      <span className="tabular-nums text-xs text-slate-400">{t.n}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-50 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
            {matches.length === 0 ? (
              <div className="grid h-full place-items-center px-4 text-center">
                <div>
                  <p className="font-medium">No courses found</p>
                  <p className="mt-1 text-sm text-slate-500">Nothing matches “{query}”. Try a shorter word.</p>
                </div>
              </div>
            ) : (
              groups.map((g) => (
                <section key={g.title} className="mb-4 last:mb-0">
                  {/* Sticky so you always know which group you're in while scrolling */}
                  <h3 className="sticky top-0 z-10 -mx-3 mb-1 flex items-center gap-2 bg-slate-50/95 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 backdrop-blur sm:-mx-5 sm:px-6">
                    {g.title}
                    <span className="rounded-full bg-slate-200/80 px-1.5 py-px text-[11px] tabular-nums text-slate-600">{g.total}</span>
                  </h3>
                  {/* Phones: one grouped list with dividers. Larger screens: card grid. */}
                  <ul className="grid divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:gap-2 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent lg:grid-cols-3">
                    {g.items.map((c) => (
                      <li key={c.slug}>
                        <CourseRow
                          course={c}
                          active={c.slug === active}
                          owned={mine.has(c.slug)}
                          isMember={session.status === "member"}
                          onPick={() => dialogRef.current?.close()}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
            {matches.length > PANEL_LIMIT && (
              <p className="mt-4 text-center text-xs text-slate-500">
                Showing {PANEL_LIMIT} of {matches.length.toLocaleString("en-IN")} courses. Type to narrow the list.
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="hidden items-center justify-between border-t border-slate-200 px-6 py-2.5 text-xs text-slate-500 sm:flex">
            <span>
              {query ? `${matches.length.toLocaleString("en-IN")} result${matches.length === 1 ? "" : "s"}` : "Pick a course to see its videos"}
            </span>
            <span className="flex items-center gap-3">
              <span><Kbd>Enter</Kbd> open first</span>
              <span><Kbd>Esc</Kbd> close</span>
            </span>
          </div>
        </div>
      </dialog>
    </nav>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d={dir === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
      <path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z" />
    </svg>
  );
}

function CourseRow({
  course,
  active,
  owned,
  isMember,
  onPick,
}: {
  course: Category;
  active: boolean;
  owned: boolean;
  isMember: boolean;
  onPick: () => void;
}) {
  const initials = course.name
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ""))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const number = course.name.match(/\d+$/)?.[0];
  return (
    <Link
      href={`/videos/${course.slug}`}
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      className={`group flex min-h-14 items-center gap-3 bg-white px-3 py-2.5 transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-500 active:bg-slate-50 sm:rounded-xl sm:border sm:p-2.5 sm:pr-3 sm:hover:-translate-y-px sm:hover:border-gold-400 sm:hover:shadow-sm ${
        active ? "bg-cream/60 sm:border-gold-500 sm:bg-white sm:ring-2 sm:ring-gold-400/30" : "sm:border-slate-200"
      }`}
    >
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-lg text-[11px] font-semibold tracking-wide sm:size-10 sm:text-xs ${
          owned ? "bg-navy-900 text-gold-200" : "bg-slate-100 text-slate-600"
        }`}
        aria-hidden
      >
        {number && number.length <= 2 ? `${initials.slice(0, 2)}${number}` : initials || "•"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium" title={course.name}>{course.name}</span>
        <span className="block text-xs text-slate-500">
          {active ? "Viewing now" : course.videoCount > 0 ? `${course.videoCount} video${course.videoCount === 1 ? "" : "s"}` : "No videos yet"}
        </span>
      </span>
      {isMember &&
        (owned ? (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600" title="Unlocked for you">
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
              <path d="m5 10.5 3.2 3L15 6.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only">Unlocked</span>
          </span>
        ) : (
          <span className="grid size-6 shrink-0 place-items-center text-slate-300 group-hover:text-slate-400" title="Locked — request access inside">
            <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor" aria-hidden>
              <path d="M6 8V6.5a4 4 0 1 1 8 0V8h.5A1.5 1.5 0 0 1 16 9.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5v-6A1.5 1.5 0 0 1 5.5 8H6Zm2 0h4V6.5a2 2 0 1 0-4 0V8Z" />
            </svg>
            <span className="sr-only">Locked</span>
          </span>
        ))}
    </Link>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-slate-300 bg-white px-1.5 py-px font-sans text-[11px] text-slate-600">{children}</kbd>;
}
