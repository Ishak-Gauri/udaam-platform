import type { Metadata } from "next";
import { HomePageView } from "@/components/admin/HomePageView";

// Login is checked in the browser, so there is nothing to prerender (see other admin pages).
export const instant = false;

export const metadata: Metadata = { title: "Home page" };

export default function AdminHomePagePage() {
  return <HomePageView />;
}
