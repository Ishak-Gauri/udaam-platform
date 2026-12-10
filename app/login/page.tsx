import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Member Login",
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <AuthShell>
      <h1 className="mt-6 text-[34px] font-medium leading-tight tracking-tight text-cream sm:text-5xl lg:mt-8 2xl:mt-10 2xl:text-6xl">
        Member Login
      </h1>
      <p className="mt-2 text-[15px] text-white/75 sm:text-base 2xl:mt-3 2xl:text-lg">
        Enter your credentials to log in to your account.
      </p>
      <div className="mt-7 2xl:mt-9">
        {/* LoginForm reads ?next= via useSearchParams, which needs a Suspense boundary. */}
        <Suspense>
          <LoginForm endpoint="/member-auth/login" defaultRedirect="/videos" forgotHref="/forgot-password" />
        </Suspense>
      </div>
    </AuthShell>
  );
}
