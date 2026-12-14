import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PlayIcon } from "@/components/site/icons";
import { SiteFooter } from "@/components/site/SiteFooter";
import { MemberGate } from "@/components/site/MemberGate";
import { MemberHeader } from "@/components/site/MemberHeader";
import { CategoryPills } from "@/components/videos/CategoryPills";
import { FeaturedPlayer } from "@/components/videos/FeaturedPlayer";
import { VideoGrid } from "@/components/videos/VideoGrid";
import { getCategories, getCategory, getVideo, getVideoPage } from "@/lib/udaan-data";

type Params = Promise<{ category: string }>;
type SearchParams = Promise<{ q?: string | string[]; page?: string | string[]; v?: string | string[] }>;
const one = (x: string | string[] | undefined) => (typeof x === "string" ? x : undefined);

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
export default function CategoryVideosPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <>
      <MemberHeader />
      <MemberGate>
        <main>
          <Suspense fallback={<CategorySkeleton />}>
            <CategoryContent params={params} searchParams={searchParams} />
          </Suspense>
        </main>
      </MemberGate>
      <SiteFooter />
    </>
  );
}

async function CategoryContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ category: slug }, sp] = await Promise.all([params, searchParams]);
  const query = (one(sp.q) ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);
  const requested = one(sp.v);
  const category = await getCategory(slug);
  if (!category) notFound();

  const [categories, grid, requestedVideo, courseFeatured] = await Promise.all([
    getCategories(),
    getVideoPage({ category: category.slug, page, limit: 9, search: query }),
    requested ? getVideo(requested) : Promise.resolve(undefined),
    category.featured.videoSlug ? getVideo(category.featured.videoSlug) : Promise.resolve(undefined),
  ]);

  // Same layout as /videos. Player shows: the video the member clicked (if it is in this course)
  // → the course's featured video → the first video of the course.
  const clicked = requestedVideo && requestedVideo.category === category.slug ? requestedVideo : undefined;
  const fallback = !clicked && !courseFeatured && grid.videos[0] ? await getVideo(grid.videos[0].slug) : undefined;
  const featured = clicked ?? courseFeatured ?? fallback;
  // "Up next" = first videos of this course (not affected by the search box or page number below)
  const sameCourse = featured ? (await getVideoPage({ category: category.slug, page: 1, limit: 6 })).videos : [];
  const sideTitle = clicked ? clicked.title : [category.featured.titleLines[0], category.featured.titleLines[1]].filter(Boolean).join(" ");

  return (
    <>
      {/* Heading */}
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap gap-2 text-xs font-semibold tracking-wide text-gold-400">
              <li><Link href="/videos" className="hover:text-gold-200">GROWTH LIBRARY</Link></li>
              <li aria-hidden>/</li>
              <li><Link href="/videos" className="hover:text-gold-200">VIDEOS</Link></li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-gold-200">{category.name.toUpperCase()}</li>
            </ol>
          </nav>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-cream sm:text-4xl lg:text-5xl">{category.name}</h1>
          {category.featured.blurb && <p className="mt-3 max-w-2xl text-base text-white/80 sm:text-lg">{category.featured.blurb}</p>}
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
            <span className="size-1.5 rounded-full bg-gold-400" aria-hidden />
            {grid.total.toLocaleString("en-IN")} video{grid.total === 1 ? "" : "s"} in this course
          </p>
        </div>
      </section>

      {/* Player — same as the library home page */}
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-10 lg:pb-16">
          {featured ? (
            <FeaturedPlayer
              key={featured.id}
              video={featured}
              sideTitle={sideTitle || featured.title}
              sideBlurb={category.featured.blurb}
              level={category.featured.level || featured.topic}
              upNext={sameCourse.filter((v) => v.slug !== featured.slug)}
            />
          ) : (
            <div className="grid place-items-center rounded-2xl border border-dashed border-white/15 bg-navy-800/40 px-6 py-16 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-white/5 text-gold-300 ring-1 ring-gold-400/30">
                <PlayIcon className="ml-0.5 size-5" />
              </span>
              <p className="mt-4 text-lg font-semibold text-cream">Videos for this course are on their way</p>
              <p className="mt-1 max-w-md text-sm text-white/65">
                New sessions are added regularly. Meanwhile, explore the other courses below.
              </p>
              <Link href="/videos" className="bg-gold mt-6 rounded-full px-5 py-2.5 text-sm font-semibold text-ink">
                Browse all videos
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Courses */}
      <section className="bg-navy-800/80">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-medium text-gold-200">Explore by category</h2>
            <p className="text-sm text-white/65">Choose a topic. Find your next step.</p>
          </div>
          <CategoryPills categories={categories} active={category.slug} tone="dark" />
        </div>
      </section>

      {/* Videos of this course */}
      <section className="bg-navy-900">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
          <VideoGrid
            data={grid}
            heading={category.name}
            subtitle="Videos in this course"
            tone="dark"
            basePath={`/videos/${category.slug}`}
            query={query}
            keep={{ v: clicked?.slug }}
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
        <div className="mx-auto max-w-7xl space-y-3 px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
          <div className="h-3 w-56 animate-pulse rounded bg-navy-800" />
          <div className="h-10 w-2/3 max-w-xl animate-pulse rounded-lg bg-navy-800" />
          <div className="h-5 w-1/2 max-w-lg animate-pulse rounded bg-navy-800" />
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
