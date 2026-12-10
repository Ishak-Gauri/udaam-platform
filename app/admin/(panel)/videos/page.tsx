import type { Metadata } from "next";
import { VideosView } from "@/components/admin/VideosView";

// The admin panel checks the login in the browser before showing the page, so there is
// nothing to prerender for instant navigation. Opt out of that check (fixes the "Instant" error).
export const instant = false;

export const metadata: Metadata = { title: "Videos" };

export default function AdminVideosPage() {
  return <VideosView />;
}
