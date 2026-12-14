"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useMemberSession } from "@/components/videos/useMemberSession";

/**
 * The video library is for logged-in users only. Visitors who are not logged in
 * are sent to /login and come back to the same page afterwards.
 * (Video files are protected on the server as well; this is the page-level gate.)
 */
export function MemberGate({ children }: { children: ReactNode }) {
  const session = useMemberSession();
  const router = useRouter();

  // The current URL is read inside the effect (browser only). Using usePathname() here would make
  // Next.js treat the page as URL-dependent and break the production build (CLIENT_HOOK_DYNAMIC).
  useEffect(() => {
    if (session.status === "guest") {
      const back = `${window.location.pathname}${window.location.search}`;
      router.replace(`/login?next=${encodeURIComponent(back)}`);
    }
  }, [session.status, router]);

  if (session.status !== "member") {
    return (
      <div className="grid min-h-[70dvh] place-items-center bg-navy-900" aria-busy="true">
        <div className="flex flex-col items-center gap-3 text-white/60">
          <span className="size-10 animate-spin rounded-full border-2 border-gold-400 border-t-transparent" aria-hidden />
          <p className="text-sm">{session.status === "guest" ? "Taking you to login…" : "Loading your library…"}</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
