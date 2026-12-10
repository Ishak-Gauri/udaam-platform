import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { MemberGate } from "@/components/site/MemberGate";
import { MemberHeader } from "@/components/site/MemberHeader";
import { CategoryPills } from "@/components/videos/CategoryPills";
import { FeaturedPlayer } from "@/components/videos/FeaturedPlayer";
import { VideoGrid } from "@/components/videos/VideoGrid";
import { getCategories, getVideo, getVideos } from "@/lib/udaan-data";

export const metadata: Metadata = {
  title: "Video Library",
  description: "Expert-led videos to help you build your skills, grow your wealth and move forward.",
};

type SearchParams = Promise<{ v?: string | string[] }>;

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
        <section className="bg-navy-900">
          <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
            <Breadcrumb />
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-cream sm:text-4xl lg:text-5xl">
              A little learning. A bigger tomorrow.
            </h1>
            <p className="mt-3 max-w-2xl text-base text-white/80 sm:text-lg">
              Expert-led videos to help you build your skills, grow your wealth and move forward.
            </p>
          </div>
        </section>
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
  const { v } = await searchParams;
  const requested = typeof v === "string" ? v : undefined;

  const [categories, videos] = await Promise.all([getCategories(), getVideos()]);
  const fallbackSlug = categories[0]?.featured.videoSlug ?? videos[0]?.slug;
  const featured =
    (requested ? await getVideo(requested) : undefined) ??
    (fallbackSlug ? await getVideo(fallbackSlug) : undefined);
  const featuredCategory = featured ? categories.find((c) => c.slug === featured.category) : undefined;

  return (
    <>
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-10 lg:pb-16">
          {featured ? (
            <FeaturedPlayer
              key={featured.id}
              video={featured}
              sideTitle={requested ? featured.title : "A clearer path forward."}
              sideBlurb={featuredCategory?.featured.blurb ?? ""}
              level={featuredCategory?.featured.level ?? featured.topic}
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
            videos={videos}
            heading="All videos"
            subtitle={`${videos.length} video${videos.length === 1 ? "" : "s"}  •  Fresh perspectives for every stage of life`}
            tone="dark"
            pageSize={9}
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
