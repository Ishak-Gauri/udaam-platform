import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset Password",
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <h1 className="mt-6 text-3xl font-medium tracking-tight text-cream sm:text-4xl lg:mt-8 2xl:text-5xl">
        Set a new password
      </h1>
      <p className="mt-2 text-[15px] text-white/75 sm:text-base">
        Choose a strong password you don&apos;t use anywhere else.
      </p>
      <div className="mt-7">
        {/* Reads ?token= via useSearchParams, which needs a Suspense boundary. */}
        <Suspense>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </AuthShell>
  );
}
