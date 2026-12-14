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
  /** Opens the exact pin in Google Maps */
  mapsUrl: "https://goo.gl/maps/q38gAXUpdvbsArP18",
  /**
   * What the embedded map shows. A place name works; for the exact pin use "lat,lng"
   * (open mapsUrl, copy the numbers after "@" in the address bar, e.g. "28.5355,77.3910").
   */
  mapQuery: "Tapasya Corp Heights, Sector 126, Noida",
};

/** Google Maps embed (no API key needed). t=k → satellite view, z = zoom. */
const MAP_EMBED = `https://maps.google.com/maps?q=${encodeURIComponent(CONTACT.mapQuery)}&t=k&z=17&ie=UTF8&iwloc=&output=embed`;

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
          <div className="group relative mt-4 overflow-hidden rounded-xl border border-gold-400/60 bg-navy-800 transition hover:border-gold-300">
            <iframe
              src={MAP_EMBED}
              title="Udaan office location — satellite map"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="block h-44 w-full border-0 sm:h-48"
            />
            <a
              href={CONTACT.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-navy-900/90 px-3 py-1.5 text-xs font-semibold text-gold-200 shadow-lg ring-1 ring-gold-400/40 backdrop-blur transition hover:bg-navy-900"
            >
              <PinIcon className="size-3.5" /> Open in Google Maps ↗
            </a>
          </div>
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
        <div className="mt-8 flex flex-col gap-3 text-xs text-white/60 sm:flex-row sm:flex-wrap sm:gap-x-12 sm:text-sm">
          <p>© <CopyrightYear /> Udaan. All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4">
            <Link href="/privacy-policy" className="hover:text-gold-200">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-gold-200">Terms &amp; Conditions</Link>
            <Link href="/disclaimer" className="hover:text-gold-200">Disclaimer</Link>
          </nav>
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
