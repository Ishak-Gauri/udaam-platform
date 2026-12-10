import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false },
};

/** Website users get their password from an Udaan admin, so this page explains how. */
export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <h1 className="mt-6 text-3xl font-medium tracking-tight text-cream sm:text-4xl lg:mt-8 2xl:text-5xl">
        Forgot your password?
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-white/80 sm:text-base">
        Your login is managed by the Udaan team. Contact us with your username or registered email and we&apos;ll set a
        new password for you.
      </p>
      <ul className="mt-6 space-y-2 text-[15px] text-white/90">
        <li>
          Email:{" "}
          <a href="mailto:hello@udaanlearn.com" className="text-gold-300 underline underline-offset-4">
            hello@udaanlearn.com
          </a>
        </li>
        <li>
          Phone:{" "}
          <a href="tel:+919876543210" className="text-gold-300 underline underline-offset-4">
            (+91) 987-654-3210
          </a>
        </li>
      </ul>
      <Link
        href="/login"
        className="bg-gold mt-8 flex h-13 items-center justify-center rounded-lg text-base font-semibold text-ink"
      >
        Back to login
      </Link>
    </AuthShell>
  );
}
