import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false },
};

export default function AdminForgotPasswordPage() {
  return (
    <AuthShell>
      <h1 className="mt-8 text-3xl font-medium tracking-tight text-cream sm:text-4xl lg:mt-10 xl:text-5xl">
        Forgot password?
      </h1>
      <p className="mt-3 text-base text-white/75 sm:text-lg">
        Enter the email linked to your account and we&apos;ll send you a reset link.
      </p>
      <div className="mt-8 lg:mt-10">
        <ForgotPasswordForm />
      </div>
      <p className="mt-8 text-center text-sm text-white/70">
        Remembered it?{" "}
        <Link href="/admin/login" className="text-gold-300 underline underline-offset-4 hover:text-gold-200">
          Back to login
        </Link>
      </p>
    </AuthShell>
  );
}
