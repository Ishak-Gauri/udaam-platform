import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";

// The admin panel checks the login in the browser before showing the page, so there is
// nothing to prerender for instant navigation. Opt out of that check (fixes the "Instant" error).
export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Udaan Admin" },
  robots: { index: false, follow: false },
};

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
