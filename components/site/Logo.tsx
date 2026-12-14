import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";

export const LOGO_SRC = "/images/website-assests/udaan-logo.png";

interface LogoProps {
  className?: string;
  /** Rendered width in px (height follows the image's aspect ratio). */
  width?: number;
  priority?: boolean;
  href?: string | null;
}

export function Logo({ className, width = 120, priority, href = "/" }: LogoProps) {
  const img = (
    <Image
      src={LOGO_SRC}
      alt="Udaan — Beyond Ambition"
      width={width}
      height={Math.round(width * 0.5)}
      // The logo is always at the top of the page: load it right away (also fixes the LCP warning).
      {...(priority ? { priority: true } : { loading: "eager" as const })}
      // Width comes from a CSS variable so responsive classes (e.g. sm:w-[200px]) can override it.
      className={`h-auto w-(--logo-w) ${className ?? ""}`}
      style={{ "--logo-w": `${width}px`, height: "auto" } as CSSProperties}
    />
  );
  return href ? (
    <Link href={href} aria-label="Udaan home" className="inline-block shrink-0">
      {img}
    </Link>
  ) : (
    img
  );
}
