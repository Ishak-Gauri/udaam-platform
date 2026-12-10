import Image from "next/image";
import { Logo } from "@/components/site/Logo";

export const AUTH_IMAGE = "/images/website-assests/login-form-building.png.png";

/**
 * Split layout shared by the login and password pages.
 * - Phones/tablets: photo banner on top, form directly below (no empty gaps).
 * - Laptop/desktop: fits exactly one screen — photo panel left, form right.
 *   On very short screens the form panel scrolls instead of overflowing.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-gradient-to-br from-navy-850 via-navy-900 to-navy-950">
      <DecorLines />

      <div className="relative mx-auto flex min-h-dvh max-w-[1600px] flex-col lg:grid lg:h-dvh lg:min-h-[620px] lg:grid-cols-[1.1fr_1fr] lg:gap-8 lg:p-5 xl:gap-12 xl:p-6">
        {/* Photo panel */}
        <div className="relative h-[30vh] max-h-80 min-h-52 shrink-0 overflow-hidden sm:h-[36vh] lg:h-full lg:max-h-none lg:rounded-3xl">
          <Image
            src={AUTH_IMAGE}
            alt="Udaan residential tower lit at dusk"
            fill
            priority
            sizes="(min-width: 1024px) 55vw, 100vw"
            className="object-cover object-[50%_30%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-900 via-navy-900/25 to-transparent lg:from-navy-950/90 lg:via-navy-950/10" />
          <div className="absolute bottom-5 left-5 sm:bottom-7 sm:left-8 lg:bottom-12 lg:left-10 xl:bottom-14 xl:left-12">
            <span className="block h-0.5 w-10 bg-gold-400 lg:w-14" />
            <p className="mt-3 font-serif text-[34px] leading-none text-cream sm:text-5xl lg:mt-6 lg:text-6xl 2xl:text-7xl">
              Beyond ambition.
            </p>
          </div>
        </div>

        {/* Form panel */}
        <div className="flex flex-1 justify-center px-5 pb-10 pt-7 sm:px-10 sm:pt-10 lg:items-center lg:overflow-y-auto lg:px-6 lg:py-6">
          <div className="w-full max-w-[520px]">
            <Logo width={124} priority className="sm:w-[140px] lg:w-[150px] 2xl:w-[190px]" />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function DecorLines() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute -right-10 top-0 hidden h-[45%] w-[28%] text-gold-400/20 lg:block"
      viewBox="0 0 400 400"
      preserveAspectRatio="none"
      fill="none"
    >
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          d={`M${20 + i * 8} 0 C ${180 + i * 6} ${120 + i * 4}, ${260 + i * 4} ${220 + i * 3}, 400 ${280 + i * 5}`}
          stroke="currentColor"
          strokeWidth="0.8"
        />
      ))}
    </svg>
  );
}
