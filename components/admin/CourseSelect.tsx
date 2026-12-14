"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

export interface CourseOptionLite {
  id: number;
  name: string;
  color?: string;
  isActive?: boolean;
}

/** Max rows rendered at once; typing narrows the rest (works with thousands of courses). */
const RENDER_LIMIT = 100;

/**
 * Searchable course picker (combobox). Replaces long <select>s and chip walls.
 *  - type to filter (every word must match: "demo 01" → "Demo Leadership 001")
 *  - ↑ ↓ to move, Enter to choose, Esc to close
 *  - the list is positioned against the viewport, so it is never cut off inside modals or tables
 */
export function CourseSelect({
  courses,
  value,
  onChange,
  allLabel,
  placeholder = "Choose a course…",
  label,
  required,
  error,
  className = "",
  prefix,
  disabled,
}: {
  courses: CourseOptionLite[];
  /** Selected course id as a string ("" = none / all). */
  value: string;
  onChange: (id: string) => void;
  /** If set, the first option clears the choice, e.g. "All courses". */
  allLabel?: string;
  placeholder?: string;
  /** Shows a field label above (form use). Leave empty for filter bars. */
  label?: string;
  required?: boolean;
  error?: string;
  className?: string;
  /** Text before the course name on the button, e.g. "Has:" */
  prefix?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number; up: boolean } | null>(null);

  const selected = courses.find((c) => String(c.id) === value);

  const filtered = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? courses.filter((c) => words.every((w) => c.name.toLowerCase().includes(w))) : courses;
  }, [courses, q]);

  // Options = optional "All" row + filtered courses
  const options = useMemo(() => {
    const list: { id: string; name: string; color?: string; isActive?: boolean }[] = [];
    if (allLabel && !q.trim()) list.push({ id: "", name: allLabel });
    for (const c of filtered.slice(0, RENDER_LIMIT)) list.push({ id: String(c.id), name: c.name, color: c.color, isActive: c.isActive });
    return list;
  }, [filtered, allLabel, q]);

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 260 && above > below;
    const width = Math.max(r.width, Math.min(340, window.innerWidth - 16));
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPos({ left, top: up ? r.top - 6 : r.bottom + 6, width, maxH: Math.min(380, up ? above : below), up });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const on = () => place();
    window.addEventListener("resize", on);
    window.addEventListener("scroll", on, true);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("scroll", on, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    const idx = options.findIndex((o) => o.id === value);
    setHi(idx >= 0 ? idx : 0);
    requestAnimationFrame(() => inputRef.current?.focus());
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the highlighted row visible
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi]);

  function choose(v: string) {
    onChange(v);
    setOpen(false);
    btnRef.current?.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(options.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = options[hi];
      if (o) choose(o.id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // don't close a surrounding modal
      setOpen(false);
      btnRef.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  const button = (
    <button
      ref={btnRef}
      id={id}
      type="button"
      disabled={disabled}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-invalid={!!error}
      onClick={() => setOpen((o) => !o)}
      onKeyDown={(e) => {
        if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !open) {
          e.preventDefault();
          setOpen(true);
        }
      }}
      className={`flex h-11 w-full min-w-0 items-center gap-2 rounded-lg border bg-white px-3.5 text-left text-[15px] outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30 disabled:opacity-60 ${
        error ? "border-red-400" : "border-slate-300"
      } ${className}`}
    >
      {selected?.color && <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: selected.color }} aria-hidden />}
      <span className={`min-w-0 flex-1 truncate ${selected || allLabel ? "text-ink" : "text-slate-400"}`}>
        {selected ? `${prefix ? `${prefix} ` : ""}${selected.name}` : (allLabel ?? placeholder)}
      </span>
      <svg viewBox="0 0 20 20" className={`size-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  const panel =
    open && pos
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Choose a course"
            onKeyDown={onKey}
            style={{
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxH,
              ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }),
            }}
            className="fixed z-[1000] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-ink shadow-2xl ring-1 ring-black/5"
          >
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="m13.5 13.5 3 3" strokeLinecap="round" />
                </svg>
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setHi(0);
                  }}
                  placeholder={`Search ${courses.length.toLocaleString("en-IN")} courses…`}
                  aria-label="Search courses"
                  aria-controls={`${id}-list`}
                  className="h-9 w-full rounded-lg bg-slate-100 pl-9 pr-3 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-gold-400/40"
                />
              </div>
            </div>
            {options.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">No course matches “{q}”.</p>
            ) : (
              <ul ref={listRef} id={`${id}-list`} role="listbox" className="flex-1 overflow-y-auto overscroll-contain py-1">
                {options.map((o, i) => {
                  const sel = o.id === value;
                  return (
                    <li
                      key={o.id || "all"}
                      data-i={i}
                      role="option"
                      aria-selected={sel}
                      onMouseEnter={() => setHi(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(o.id)}
                      className={`mx-1 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm ${i === hi ? "bg-slate-100" : ""} ${
                        o.id === "" ? "font-medium" : ""
                      }`}
                    >
                      {o.id === "" ? (
                        <span className="size-2 shrink-0 rounded-[2px] bg-slate-300" aria-hidden />
                      ) : (
                        <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: o.color ?? "#94a3b8" }} aria-hidden />
                      )}
                      <span className="min-w-0 flex-1 truncate">{o.name}</span>
                      {o.isActive === false && <span className="shrink-0 text-[11px] text-slate-400">Hidden</span>}
                      {sel && (
                        <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-gold-600" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                          <path d="m5 10.5 3.2 3L15 6.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
              {filtered.length > RENDER_LIMIT
                ? `Showing ${RENDER_LIMIT} of ${filtered.length.toLocaleString("en-IN")} — type to narrow`
                : `${filtered.length.toLocaleString("en-IN")} course${filtered.length === 1 ? "" : "s"}`}
              <span className="float-right hidden sm:inline">↑↓ move · Enter choose · Esc close</span>
            </p>
          </div>,
          // Inside an open <dialog>, render there (top layer); otherwise in <body>.
          (btnRef.current?.closest("dialog") as HTMLElement | null) ?? document.body,
        )
      : null;

  if (!label) {
    return (
      <>
        {button}
        {panel}
      </>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {button}
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
      {panel}
    </div>
  );
}
