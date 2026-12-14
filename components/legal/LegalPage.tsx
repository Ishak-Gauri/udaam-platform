import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/site/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ActiveToc, BackToTop, ReadingProgress } from "./LegalClient";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

const LEGAL_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy", icon: "shield" },
  { href: "/terms", label: "Terms & Conditions", icon: "doc" },
  { href: "/disclaimer", label: "Disclaimer", icon: "info" },
] as const;

/** Contact details used on every legal page (same as the site footer). Change them here. */
export const LEGAL_CONTACT = {
  company: "Udaan",
  email: "hello@udaanlearn.com",
  phone: "(+91) 987-654-3210",
  address: "Sector 126, Tapasya Crop Height, Noida, Uttar Pradesh, India",
};

/**
 * Shared layout for Privacy Policy, Terms & Conditions and Disclaimer.
 * Public (no login), reading progress bar, "at a glance" summary, a table of contents that
 * follows your scroll, print/PDF, back-to-top. Prints cleanly (header/footer hidden).
 */
export function LegalPage({
  current,
  title,
  intro,
  updated,
  readMinutes,
  highlights,
  sections,
}: {
  current: string;
  title: string;
  intro: ReactNode;
  updated: string;
  readMinutes: number;
  /** 3 short key points shown in the "At a glance" box */
  highlights: { title: string; text: string }[];
  sections: LegalSection[];
}) {
  const toc = sections.map(({ id, title: t }) => ({ id, title: t }));

  return (
    <>
      <ReadingProgress />

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-900/90 backdrop-blur print:static print:bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 lg:px-10">
          <Logo width={104} href="/videos" />
          <nav aria-label="Legal documents" className="hidden items-center gap-1 md:flex print:hidden">
            {LEGAL_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={l.href === current ? "page" : undefined}
                className={`rounded-full px-3.5 py-2 text-sm transition ${
                  l.href === current ? "bg-white/10 font-medium text-white" : "text-white/65 hover:text-white"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <Link
            href="/videos"
            className="bg-gold shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-ink transition hover:brightness-105 print:hidden"
          >
            Video library
          </Link>
        </div>
      </header>

      <main className="bg-white">
        {/* Title band */}
        <section className="relative overflow-hidden bg-navy-900 print:bg-white">
          <div
            className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-gold-400/10 blur-3xl print:hidden"
            aria-hidden
          />
          <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-10 sm:px-6 lg:px-10 lg:pb-14 lg:pt-14">
            <nav aria-label="Breadcrumb" className="text-xs font-semibold tracking-wider text-gold-400">
              <Link href="/videos" className="hover:text-gold-200">UDAAN</Link>
              <span aria-hidden className="mx-2 text-white/30">/</span>
              <span>LEGAL</span>
            </nav>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-cream sm:text-4xl lg:text-5xl print:text-ink">{title}</h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-white/75 sm:text-lg print:text-slate-700">{intro}</p>
            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-white/75 print:text-slate-600">
              <Meta>Last updated {updated}</Meta>
              <Meta>{readMinutes} min read</Meta>
              <Meta>{sections.length} sections</Meta>
            </div>

            {/* Phone/tablet document switcher */}
            <div className="scrollbar-none -mx-4 mt-8 flex gap-2 overflow-x-auto px-4 md:hidden print:hidden">
              {LEGAL_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={l.href === current ? "page" : undefined}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm ${
                    l.href === current ? "border-gold-400 bg-gold-400/10 font-medium text-gold-200" : "border-white/15 text-white/70"
                  }`}
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-16 lg:px-10 lg:py-14">
          {/* Table of contents */}
          <aside className="print:hidden lg:sticky lg:top-28 lg:self-start">
            <details className="group rounded-xl border border-slate-200 lg:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-ink">
                On this page
                <span className="text-slate-400 transition group-open:rotate-180" aria-hidden>⌄</span>
              </summary>
              <div className="border-t border-slate-200 px-2 py-3">
                <ActiveToc sections={toc} />
              </div>
            </details>
            <div className="hidden lg:block">
              <p className="mb-3 pl-4 text-xs font-semibold uppercase tracking-wider text-slate-500">On this page</p>
              <ActiveToc sections={toc} />
              <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-ink">Need help?</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">Questions about this page? Our team replies within 7 working days.</p>
                <a href={`mailto:${LEGAL_CONTACT.email}`} className="mt-3 inline-block text-xs font-semibold text-gold-700 hover:underline">
                  {LEGAL_CONTACT.email} →
                </a>
              </div>
            </div>
          </aside>

          <article className="min-w-0 max-w-3xl">
            {/* At a glance */}
            <section aria-labelledby="glance" className="rounded-2xl border border-gold-300/60 bg-cream/50 p-5 sm:p-6">
              <h2 id="glance" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-gold-700">
                <span className="bg-gold size-1.5 rounded-full" aria-hidden />
                At a glance
              </h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-3">
                {highlights.map((h) => (
                  <li key={h.title}>
                    <p className="text-sm font-semibold text-ink">{h.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{h.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            {/* Sections */}
            <div className="mt-6">
              {sections.map((s, i) => (
                <section key={s.id} id={s.id} className="scroll-mt-28 border-b border-slate-100 py-9 last:border-0">
                  <p className="text-xs font-semibold tabular-nums tracking-wider text-gold-700">SECTION {String(i + 1).padStart(2, "0")}</p>
                  <h2 className="group mt-1 flex items-center gap-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                    {s.title}
                    <a
                      href={`#${s.id}`}
                      aria-label={`Link to ${s.title}`}
                      className="text-base text-slate-300 opacity-0 transition hover:text-gold-600 group-hover:opacity-100 print:hidden"
                    >
                      #
                    </a>
                  </h2>
                  <div className="mt-4 space-y-4 text-[15.5px] leading-7 text-slate-700 [&_a]:font-medium [&_a]:text-gold-700 [&_a]:underline [&_a]:decoration-gold-300 [&_a]:underline-offset-2 hover:[&_a]:decoration-gold-600 [&_li]:pl-1.5 [&_li::marker]:text-gold-500 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2.5 [&_ul]:pl-5">
                    {s.body}
                  </div>
                </section>
              ))}
            </div>

            {/* Contact card */}
            <section className="mt-6 overflow-hidden rounded-2xl bg-navy-900 text-white print:border print:border-slate-300 print:bg-white print:text-ink">
              <div className="p-6 sm:p-8">
                <h2 className="text-lg font-semibold">Questions about this page?</h2>
                <p className="mt-1 text-sm text-white/70 print:text-slate-600">Write to us — we reply within 7 working days.</p>
                <dl className="mt-6 grid gap-5 text-sm sm:grid-cols-3">
                  <ContactItem label="Email">
                    <a href={`mailto:${LEGAL_CONTACT.email}`} className="font-medium text-gold-200 hover:underline print:text-ink">{LEGAL_CONTACT.email}</a>
                  </ContactItem>
                  <ContactItem label="Phone">{LEGAL_CONTACT.phone}</ContactItem>
                  <ContactItem label="Address">{LEGAL_CONTACT.address}</ContactItem>
                </dl>
              </div>
            </section>

            {/* Next documents */}
            <nav aria-label="Other legal documents" className="mt-8 grid gap-3 sm:grid-cols-2 print:hidden">
              {LEGAL_LINKS.filter((l) => l.href !== current).map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="group flex items-center justify-between rounded-xl border border-slate-200 px-5 py-4 transition hover:border-gold-400 hover:shadow-sm"
                >
                  <span>
                    <span className="block text-xs text-slate-500">Also read</span>
                    <span className="block font-medium text-ink">{l.label}</span>
                  </span>
                  <span className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-gold-600" aria-hidden>→</span>
                </Link>
              ))}
            </nav>
          </article>
        </div>
      </main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
      <BackToTop />
    </>
  );
}

function Meta({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 print:bg-slate-100">
      <span className="size-1 rounded-full bg-gold-400" aria-hidden />
      {children}
    </span>
  );
}

function ContactItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-gold-400 print:text-slate-500">{label}</dt>
      <dd className="mt-1 leading-relaxed text-white/90 print:text-ink">{children}</dd>
    </div>
  );
}
