import Link from "next/link";
import type { Category } from "@/lib/udaan-data";

interface CategoryPillsProps {
  categories: Category[];
  /** Slug of the active category, or undefined for "All videos". */
  active?: string;
  tone: "dark" | "light";
}

/**
 * Category filter row. Scrolls horizontally on phones, wraps into an even
 * grid from tablet up.
 */
export function CategoryPills({ categories, active, tone }: CategoryPillsProps) {
  const items = [
    { href: "/videos", label: "All videos", key: undefined as string | undefined },
    ...categories.map((c) => ({ href: `/videos/${c.slug}`, label: c.name, key: c.slug as string })),
  ];

  const idle =
    tone === "dark"
      ? "border-white bg-white text-ink hover:bg-cream"
      : "border-slate-300 bg-white text-ink hover:border-gold-500";

  return (
    <nav aria-label="Video categories" className="-mx-4 sm:mx-0">
      <ul className="scrollbar-none flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 md:grid-cols-[auto_repeat(4,minmax(0,1fr))] lg:gap-4">
        {items.map((item, i) => {
          const isActive = item.key === active;
          return (
            <li key={item.href} className="snap-start">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex h-11 items-center justify-center whitespace-nowrap rounded-full border px-6 text-[15px] transition sm:h-12 lg:text-base ${
                  i === 0 ? "font-semibold md:px-10" : ""
                } ${isActive ? "bg-gold border-gold-500 font-semibold text-ink" : idle}`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
