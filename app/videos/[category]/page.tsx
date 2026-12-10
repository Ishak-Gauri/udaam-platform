import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PlayIcon } from "@/components/site/icons";
import { CompactFooter } from "@/components/site/SiteFooter";
import { MemberGate } from "@/components/site/MemberGate";
import { MemberHeader } from "@/components/site/MemberHeader";
import { CategoryPills } from "@/components/videos/CategoryPills";
import { VideoGrid } from "@/components/videos/VideoGrid";
import { VideoThumb } from "@/components/videos/VideoThumb";
import { getCategories, getCategory, getVideo, getVideos, minutes } from "@/lib/udaan-data";
import { watchHref } from "@/lib/video-links";

type Params = Promise<{ category: string }>;

// Categories come from the database at request time (inside <Suspense>), so no
// generateStaticParams: new courses created in the admin panel work immediately.
export const metadata: Metadata = {
  title: "Videos by category",
  description: "Expert-led videos to help you build your skills, grow your wealth and move forward.",
};

/**
 * The header and footer render instantly; everything that depends on the URL
 * (the category slug) streams in inside <Suspense>, as Next.js 16 requires.
 */
export default function CategoryVideosPage({ params }: { params: Params }) {
  return (
    <>
      <MemberHeader />
      <MemberGate>
        <main>
          <Suspense fallback={<CategorySkeleton />}>
            <CategoryContent params={params} />
          </Suspense>
        </main>
      </MemberGate>
      <CompactFooter />
    </>
  );
}

async function CategoryContent({ params }: { params: Params }) {
  const { category: slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();

  const [categories, videos, featured] = await Promise.all([
    getCategories(),
    getVideos(category.slug),
    category.featured.videoSlug ? getVideo(category.featured.videoSlug) : Promise.resolve(undefined),
  ]);

  return (
    <>
        {/* Hero */}
        <section className="bg-navy-900">
          <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-10 lg:pb-10 lg:pt-10">
            <nav aria-label="Breadcrumb">
              <ol className="flex gap-2 text-xs font-semibold tracking-wide text-gold-400">
                <li><Link href="/videos" className="hover:text-gold-200">GROWTH LIBRARY</Link></li>
                <li aria-hidden>/</li>
                <li><Link href="/videos" className="hover:text-gold-200">VIDEOS</Link></li>
              </ol>
            </nav>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-cream sm:text-4xl lg:text-5xl">
              A little learning. A bigger tomorrow.
            </p>
            <p className="mt-3 max-w-2xl text-base text-white/80 sm:text-lg">
              Expert-led videos to help you build your skills, grow your wealth and move forward.
            </p>

            {featured && (
              <div className="mt-8 grid overflow-hidden rounded-2xl border border-white/10 md:grid-cols-[1.15fr_1fr] lg:grid-cols-[1.3fr_1fr]">
                <div className="order-2 bg-gradient-to-b from-navy-900 via-navy-800 to-navy-700 p-6 sm:p-9 md:order-1">
                  <p className="text-[11px] font-semibold tracking-wide text-gold-400 sm:text-xs">
                    FEATURED SESSION <span aria-hidden className="mx-1">•</span> {category.name.toUpperCase()}
                  </p>
                  <h1 className="mt-4 text-2xl font-semibold leading-tight text-cream sm:text-3xl lg:text-[34px]">
                    {category.featured.titleLines[0]}
                    <br />
                    {category.featured.titleLines[1]}
                  </h1>
                  <p className="mt-4 text-sm text-white/80 sm:text-base">{category.featured.blurb}</p>
                  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link
                      href={watchHref(featured)}
                      className="bg-gold inline-flex items-center gap-3 rounded-full px-6 py-3 text-sm font-semibold text-ink transition hover:brightness-105 sm:text-base"
                    >
                      <PlayIcon className="size-3.5" /> Watch session
                    </Link>
                    <p className="text-sm text-white/75">
                      {minutes(featured.durationSec)} <span aria-hidden className="mx-1.5">•</span>{" "}
                      {category.featured.level}
                    </p>
                  </div>
                </div>
                <Link
                  href={watchHref(featured)}
                  className="group relative order-1 block aspect-video bg-navy-800 md:order-2 md:aspect-auto md:min-h-[300px]"
                  aria-label={`Watch ${featured.title}`}
                >
                  <VideoThumb
                    src={featured.thumbnail}
                    alt=""
                    category={featured.category}
                    sizes="(min-width: 768px) 45vw, 100vw"
                    priority
                  />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="bg-gold grid size-16 place-items-center rounded-full text-ink shadow-xl transition-transform group-hover:scale-105 sm:size-20">
                      <PlayIcon className="ml-1 size-7" />
                    </span>
                  </span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Categories */}
        <section className="bg-cream">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-medium text-ink">Explore by category</h2>
              <p className="text-sm text-slate-600">Choose a topic. Find your next step.</p>
            </div>
            <CategoryPills categories={categories} active={category.slug} tone="light" />
          </div>
        </section>

        {/* Grid */}
        <section className="bg-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-14">
            <VideoGrid
              videos={videos}
              heading={category.heading}
              subtitle={`${videos.length} video${videos.length === 1 ? "" : "s"}  •  Showing all videos in this category`}
              tone="light"
            />
          </div>
        </section>
    </>
  );
}

function CategorySkeleton() {
  return (
    <div aria-hidden>
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-10 lg:pt-10">
          <div className="h-4 w-48 animate-pulse rounded bg-navy-800" />
          <div className="mt-4 h-10 w-3/4 max-w-xl animate-pulse rounded bg-navy-800" />
          <div className="mt-8 aspect-[16/7] animate-pulse rounded-2xl bg-navy-800" />
        </div>
      </section>
      <section className="bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
          <div className="h-12 animate-pulse rounded-full bg-white" />
        </div>
      </section>
      <section className="bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-10">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      </section>
    </div>
  );
}
