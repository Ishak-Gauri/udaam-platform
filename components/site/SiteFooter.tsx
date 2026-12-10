import Link from "next/link";
import { Logo } from "./Logo";
import {
  FacebookIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
  TwitterIcon,
  YoutubeIcon,
} from "./icons";

const CONTACT = {
  phone: "+919876543210",
  phoneLabel: "(+91) 987-654-3210",
  email: "hello@udaanlearn.com",
  address: "Sector 126, Tapasya Crop Height, Noida",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Sector+126+Noida",
};

const SOCIAL = [
  { label: "Facebook", href: "https://facebook.com", Icon: FacebookIcon },
  { label: "Twitter", href: "https://twitter.com", Icon: TwitterIcon },
  { label: "YouTube", href: "https://youtube.com", Icon: YoutubeIcon },
];

/** Full footer used on the main video library page. */
/** Cached so it works with Cache Components (no uncached `new Date()` during render). */
async function CopyrightYear() {
  "use cache";
  return <>{new Date().getFullYear()}</>;
}

export function SiteFooter() {
  return (
    <footer className="bg-gradient-to-b from-navy-900 via-navy-850 to-navy-700">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.1fr_1.6fr_1fr] lg:gap-14 lg:px-10 lg:py-16">
        <div>
          <Logo width={128} />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/75">
            Udaan is a multi-service growth platform helping individuals and professionals learn,
            grow, connect, and build their future.
          </p>
          <ul className="mt-6 flex gap-3">
            {SOCIAL.map(({ label, href, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="bg-gold grid size-10 place-items-center rounded-full text-navy-900 transition hover:brightness-110"
                >
                  <Icon className="size-5" />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-2 lg:col-span-1">
          <h2 className="text-gold text-lg font-semibold">Find Us</h2>
          <a
            href={CONTACT.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 block overflow-hidden rounded-xl border border-gold-400/60 bg-[#eef1ea] transition hover:border-gold-300"
            aria-label="Open Sector 126, Noida in Google Maps"
          >
            <MapIllustration />
          </a>
        </div>

        <div>
          <h2 className="text-gold text-lg font-semibold">Contact Us</h2>
          <ul className="mt-4 space-y-3 text-sm text-white/90">
            <li className="flex gap-3">
              <PhoneIcon className="mt-0.5 size-4 shrink-0 text-gold-400" />
              <a href={`tel:${CONTACT.phone}`} className="hover:text-gold-200">
                {CONTACT.phoneLabel}
              </a>
            </li>
            <li className="flex gap-3">
              <MailIcon className="mt-0.5 size-4 shrink-0 text-gold-400" />
              <a href={`mailto:${CONTACT.email}`} className="break-all hover:text-gold-200">
                {CONTACT.email}
              </a>
            </li>
            <li className="flex gap-3">
              <PinIcon className="mt-0.5 size-4 shrink-0 text-gold-400" />
              <span>{CONTACT.address}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-cream text-ink">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 px-4 py-4 text-sm sm:px-6 md:flex-row md:justify-between lg:px-10">
          <p>© <CopyrightYear /> Udaan | All rights reserved</p>
          <p className="text-ink/80">
            Powered by <span className="font-medium text-ink">Digibee</span>
          </p>
          <nav aria-label="Legal" className="flex gap-4 text-ink/80">
            <Link href="/privacy-policy" className="hover:text-ink">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-ink">Terms &amp; Conditions</Link>
            <Link href="/disclaimer" className="hover:text-ink">Disclaimer</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

/** Compact footer used on the category pages. */
export function CompactFooter() {
  const links = [
    { label: "Education", href: "/videos/education" },
    { label: "Wealth", href: "/videos/wealth-management" },
    { label: "Community", href: "/videos/community-development" },
    { label: "Property", href: "/videos/property-solutions" },
  ];
  return (
    <footer className="bg-navy-900">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10 lg:py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xl font-semibold text-cream sm:text-2xl">
              Your next chapter starts with a little curiosity.
            </p>
            <p className="mt-2 text-sm text-white/70 sm:text-base">Explore. Learn. Put it into practice.</p>
          </div>
          <p className="text-xs font-semibold tracking-wider text-gold-400 sm:text-sm">
            UDAAN / BEYOND AMBITION
          </p>
        </div>
        <div className="mt-8 flex flex-col gap-3 text-xs text-white/60 sm:flex-row sm:gap-24 sm:text-sm">
          <p>© <CopyrightYear /> Udaan. All rights reserved.</p>
          <nav aria-label="Categories" className="flex flex-wrap gap-x-2">
            {links.map((l, i) => (
              <span key={l.href} className="flex gap-2">
                {i > 0 && <span aria-hidden>/</span>}
                <Link href={l.href} className="hover:text-gold-200">{l.label}</Link>
              </span>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}

function MapIllustration() {
  return (
    <svg viewBox="0 0 440 130" className="block h-32 w-full sm:h-36" role="img" aria-label="Area map of Sector 126, Noida (not to scale)">
      <rect width="440" height="130" fill="#eef1ea" />
      <g stroke="#ffffff" strokeWidth="7" fill="none" strokeLinecap="round">
        <path d="M-10 70 C80 50 160 95 240 72 S380 40 450 60" />
        <path d="M60 -10 L120 140" />
        <path d="M300 -10 L260 140" />
        <path d="M-10 25 L200 40 L330 20 L450 30" />
        <path d="M30 140 L170 100 L320 115 L450 95" />
      </g>
      <path d="M-10 58 C90 40 170 82 250 60 S390 30 450 48" stroke="#f1d38b" strokeWidth="5" fill="none" />
      <g transform="translate(212 54)">
        <path d="M0 -18a9 9 0 0 0-9 9c0 7 9 16 9 16s9-9 9-16a9 9 0 0 0-9-9Z" fill="#1d3258" />
        <circle cy="-9" r="3.2" fill="#fff" />
      </g>
      <rect x="230" y="40" width="86" height="22" rx="4" fill="#fff" />
      <text x="273" y="55" textAnchor="middle" fontSize="10" fill="#0f1b2d">Sector 126, Noida</text>
      <rect x="10" y="104" width="86" height="16" rx="3" fill="#fff" />
      <text x="53" y="115" textAnchor="middle" fontSize="7.5" fill="#55606e">Area map · Not to scale</text>
    </svg>
  );
}
