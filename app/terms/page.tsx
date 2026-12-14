import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_CONTACT, LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The rules for using the Udaan website, member area and video library.",
};

const sections: LegalSection[] = [
  {
    id: "acceptance",
    title: "Acceptance of these terms",
    body: (
      <p>
        By creating an account, signing in or using the Udaan website, member area or video library (the “Platform”),
        you agree to these Terms & Conditions and to our <Link href="/privacy-policy">Privacy Policy</Link>. If you do not
        agree, please do not use the Platform.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <ul>
        <li>Accounts are created and managed by Udaan. You must give us accurate details and keep them up to date.</li>
        <li>Your login is for you only. Do not share your user ID or password with anyone.</li>
        <li>You are responsible for activity on your account. Tell us at once if you think someone else has used it.</li>
        <li>We may suspend or close an account that breaks these terms or puts the Platform or other users at risk.</li>
      </ul>
    ),
  },
  {
    id: "access",
    title: "Course access",
    body: (
      <>
        <p>
          You can watch the courses and videos that Udaan has granted to your account. Some access has an expiry date,
          which you can see in your account; after that date the content is locked again.
        </p>
        <p>
          You can request access to locked content from inside the Platform. Approval is at Udaan’s discretion and is
          not guaranteed.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>When using the Platform you must not:</p>
        <ul>
          <li>download, record, screen-capture, copy, re-upload or share any video or material;</li>
          <li>try to get around access controls, or access content or accounts you are not allowed to;</li>
          <li>disrupt the Platform, for example by automated scraping, overloading it or introducing harmful code;</li>
          <li>use the Platform for anything unlawful, misleading or harmful to others.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ip",
    title: "Intellectual property",
    body: (
      <p>
        All videos, text, graphics, logos and other material on the Platform belong to Udaan or its licensors and are
        protected by copyright and other laws. You receive a limited, personal, non-transferable licence to view the
        content you have access to, for your own learning only.
      </p>
    ),
  },
  {
    id: "content",
    title: "Educational content only",
    body: (
      <p>
        Content on the Platform is for general education. It is not financial, investment, legal or tax advice. Please
        read our <Link href="/disclaimer">Disclaimer</Link> before acting on anything you learn here.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Availability and changes",
    body: (
      <p>
        We work to keep the Platform available, but it may sometimes be unavailable for maintenance or reasons beyond
        our control. We may add, change or remove courses, videos and features at any time.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: (
      <p>
        The Platform is provided “as is”. To the extent the law allows, Udaan is not liable for any indirect or
        consequential loss, or for decisions you make based on the content. Nothing in these terms limits liability that
        cannot be limited by law.
      </p>
    ),
  },
  {
    id: "termination",
    title: "Ending your use",
    body: (
      <p>
        You may stop using the Platform at any time and ask us to close your account. We may suspend or end your access
        if you break these terms. Sections that by their nature should continue (such as intellectual property and
        limitation of liability) continue after your access ends.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    body: (
      <p>
        These terms are governed by the laws of India. Courts at Noida, Uttar Pradesh have jurisdiction over any
        dispute, subject to any rights you have under applicable consumer law.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Changes and contact",
    body: (
      <p>
        We may update these terms; the “Last updated” date shows the current version. Continuing to use the Platform
        after a change means you accept it. Questions? Write to <a href={`mailto:${LEGAL_CONTACT.email}`}>{LEGAL_CONTACT.email}</a>.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      current="/terms"
      title="Terms & Conditions"
      updated="11 December 2026"
      intro="The rules for using the Udaan website, member area and video library. Please read them carefully — they are short and written in plain language."
      readMinutes={4}
      highlights={[
        { title: "Your login is yours", text: "Don't share your account; you're responsible for activity on it." },
        { title: "Watch, don't copy", text: "Videos are for your own learning — no downloading or sharing." },
        { title: "Indian law applies", text: "These terms are governed by the laws of India." },
      ]}
      sections={sections}
    />
  );
}
