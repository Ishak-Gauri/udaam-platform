import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { MemberGate } from "@/components/site/MemberGate";
import { MemberHeader } from "@/components/site/MemberHeader";
import { CategoryPills } from "@/components/videos/CategoryPills";
import { FeaturedPlayer } from "@/components/videos/FeaturedPlayer";
import { VideoGrid } from "@/components/videos/VideoGrid";
import { getCategories, getHomeContent, getVideo, getVideoPage } from "@/lib/udaan-data";

export const metadata: Metadata = {
  title: "Video Library",
  description: "Expert-led videos to help you build your skills, grow your wealth and move forward.",
};

type SearchParams = Promise<{ v?: string | string[]; q?: string | string[]; page?: string | string[] }>;
const one = (x: string | string[] | undefined) => (typeof x === "string" ? x : undefined);

/**
 * Member area (logged-in users only — see MemberGate). Static shell renders instantly;
 * everything from the database streams in inside <Suspense>, so new uploads appear right away.
 */
export default function VideosPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <MemberHeader />
      <MemberGate>
      <main>
        <Suspense fallback={<LibrarySkeleton />}>
          <Library searchParams={searchParams} />
        </Suspense>
      </main>
      </MemberGate>
      <SiteFooter />
    </>
  );
}

async function Library({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const requested = one(sp.v);
  const query = (one(sp.q) ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);

  const [categories, grid, home] = await Promise.all([
    getCategories(),
    getVideoPage({ page, limit: 9, search: query }),
    getHomeContent(),
  ]);
  // Featured video: ?v= from a card click → the one chosen in Admin → Home page → first course's featured video.
  const fallbackSlug = home.featuredVideoSlug ?? categories[0]?.featured.videoSlug ?? grid.videos[0]?.slug;
  const featured =
    (requested ? await getVideo(requested) : undefined) ??
    (fallbackSlug ? await getVideo(fallbackSlug) : undefined);
  const featuredCategory = featured ? categories.find((c) => c.slug === featured.category) : undefined;
  // "Up next" = other videos from the SAME course as the playing video
  const sameCourse = featured ? (await getVideoPage({ category: featured.category, page: 1, limit: 6 })).videos : [];

  return (
    <>
      {/* Heading (Admin → Home page) */}
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
          <Breadcrumb />
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-cream sm:text-4xl lg:text-5xl">{home.heroTitle}</h1>
          {home.heroSubtitle && <p className="mt-3 max-w-2xl text-base text-white/80 sm:text-lg">{home.heroSubtitle}</p>}
        </div>
      </section>

      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-10 lg:pb-16">
          {featured ? (
            <FeaturedPlayer
              key={featured.id}
              video={featured}
              sideTitle={requested ? featured.title : home.sideTitle}
              sideBlurb={(requested ? featuredCategory?.featured.blurb : home.sideBlurb) || featuredCategory?.featured.blurb || ""}
              level={(requested ? "" : home.level) || featuredCategory?.featured.level || featured.topic}
              footerEyebrow={home.footerEyebrow}
              footerText={home.footerText}
              showChapters={home.showChapters}
              upNext={sameCourse.filter((v) => v.slug !== featured.slug)}
              openToAll={home.featuredOpenToAll !== false && featured.slug === home.featuredVideoSlug}
            />
          ) : (
            <p className="rounded-2xl border border-white/10 px-6 py-16 text-center text-white/70">
              New sessions are coming soon.
            </p>
          )}
        </div>
      </section>

      <section className="bg-navy-800/80">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-medium text-gold-200">Explore by category</h2>
            <p className="text-sm text-white/65">Choose a topic. Find your next step.</p>
          </div>
          <CategoryPills categories={categories} tone="dark" />
        </div>
      </section>

      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
          <VideoGrid
            data={grid}
            heading="All videos"
            subtitle="Fresh perspectives for every stage of life"
            tone="dark"
            basePath="/videos"
            query={query}
            keep={{ v: requested }}
          />
        </div>
      </section>
    </>
  );
}

function LibrarySkeleton() {
  return (
    <div aria-hidden>
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl space-y-3 px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
          <div className="h-3 w-40 animate-pulse rounded bg-navy-800" />
          <div className="h-10 w-3/4 max-w-2xl animate-pulse rounded-lg bg-navy-800" />
          <div className="h-5 w-1/2 max-w-xl animate-pulse rounded bg-navy-800" />
        </div>
      </section>
      <section className="bg-navy-900">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-10 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="aspect-video animate-pulse rounded-2xl bg-navy-800" />
          <div className="hidden min-h-80 animate-pulse rounded-2xl bg-navy-800 lg:block" />
        </div>
      </section>
      <section className="bg-navy-800/80">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
          <div className="h-12 animate-pulse rounded-full bg-navy-700" />
        </div>
      </section>
      <section className="bg-navy-900">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-10">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-xl bg-navy-800" />
          ))}
        </div>
      </section>
    </div>
  );
}

function Breadcrumb() {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex gap-2 text-xs font-semibold tracking-wide text-gold-400">
        <li>
          <Link href="/videos" className="hover:text-gold-200">GROWTH LIBRARY</Link>
        </li>
        <li aria-hidden>/</li>
        <li aria-current="page">VIDEOS</li>
      </ol>
    </nav>
  );
}
