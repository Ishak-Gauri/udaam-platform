import { redirect } from "next/navigation";

// Redirect-only page: nothing to render instantly, so skip the instant-navigation check.
export const instant = false;

export default function Home() {
  redirect("/login");
}
