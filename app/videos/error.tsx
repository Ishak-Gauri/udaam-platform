"use client";

/** Shown when the video server can't be reached or returns an error. */
export default function VideosError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-[60dvh] place-items-center bg-navy-900 px-6 py-20 text-center">
      <div className="max-w-md">
        <p className="text-sm font-semibold tracking-wide text-gold-400">VIDEO LIBRARY</p>
        <h1 className="mt-3 text-2xl font-semibold text-cream sm:text-3xl">We couldn&apos;t load the videos</h1>
        <p className="mt-3 text-white/75">
          {process.env.NODE_ENV === "development"
            ? `${error.message} — is the API server running on port 5000?`
            : "Please try again in a moment."}
        </p>
        <button type="button" onClick={reset} className="bg-gold mt-6 rounded-full px-6 py-3 font-semibold text-ink">
          Try again
        </button>
      </div>
    </main>
  );
}
