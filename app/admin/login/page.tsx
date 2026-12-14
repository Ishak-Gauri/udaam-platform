import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Admin Login",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <AuthShell>
      <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-gold-400 lg:mt-8">ADMIN PANEL</p>
      <h1 className="mt-2 text-[34px] font-medium leading-tight tracking-tight text-cream sm:text-5xl 2xl:text-6xl">
        Admin Login
      </h1>
      <p className="mt-2 text-[15px] text-white/75 sm:text-base 2xl:mt-3 2xl:text-lg">
        Sign in to manage courses, videos and users.
      </p>
      <div className="mt-7 2xl:mt-9">
        <Suspense>
          {/* No "Forgot password" for the admin: reset it on the server with src/scripts/admin-password.ts */}
          <LoginForm endpoint="/auth/login" defaultRedirect="/admin" />
        </Suspense>
      </div>
    </AuthShell>
  );
}
