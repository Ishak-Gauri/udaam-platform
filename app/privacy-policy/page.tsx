import type { Metadata } from "next";
import { LEGAL_CONTACT, LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Udaan collects, uses and protects your personal data.",
};

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <p>
        This policy explains how {LEGAL_CONTACT.company} (“Udaan”, “we”, “us”) handles personal data when you use our
        website, member area and video library (the “Platform”). For the purposes of the Digital Personal Data
        Protection Act, 2023 and the Information Technology Act, 2000, Udaan is the data fiduciary for the personal data
        described here.
      </p>
    ),
  },
  {
    id: "data-we-collect",
    title: "Data we collect",
    body: (
      <>
        <p>We only collect what we need to run your account and give you access to your courses:</p>
        <ul>
          <li><strong>Account details</strong> — name, user ID/username, email address and mobile number.</li>
          <li><strong>Login data</strong> — your password (stored only as a one-way encrypted hash, never in readable form), login times, IP address and browser type.</li>
          <li><strong>Course data</strong> — which courses and videos you can access, access requests you send, and their expiry dates.</li>
          <li><strong>Messages</strong> — anything you write to us, for example in an access request or an email.</li>
        </ul>
        <p>We do not collect payment card numbers on this Platform.</p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use your data",
    body: (
      <ul>
        <li>To create and secure your account and let you sign in.</li>
        <li>To show you the courses and videos you have access to, and to handle access requests.</li>
        <li>To contact you about your account, your courses or important changes.</li>
        <li>To keep the Platform safe — for example, to detect unusual logins or misuse.</li>
        <li>To meet legal obligations and respond to lawful requests from authorities.</li>
      </ul>
    ),
  },
  {
    id: "legal-basis",
    title: "Consent and legal basis",
    body: (
      <p>
        We process your data with your consent, which you give when you create or use an account, and where the law
        otherwise allows it (for example, to comply with a legal duty). You can withdraw consent at any time by writing
        to us. Withdrawing consent means we may no longer be able to give you access to the Platform.
      </p>
    ),
  },
  {
    id: "sharing",
    title: "Who we share data with",
    body: (
      <>
        <p>We do not sell your personal data. We share it only with:</p>
        <ul>
          <li>Service providers that host and run the Platform for us (for example, servers and email delivery), under contracts that require them to protect it.</li>
          <li>Authorities, when the law requires it.</li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        We use only the cookies needed to keep you signed in securely (HTTP-only session cookies). We do not use
        advertising or tracking cookies. If you block these cookies, you will not be able to sign in.
      </p>
    ),
  },
  {
    id: "security",
    title: "How we protect your data",
    body: (
      <p>
        Passwords are stored as strong one-way hashes, sessions use secure cookies, and access to admin tools is
        limited to authorised staff. No system is completely secure; if a breach affects your data, we will inform you
        and the relevant authority as the law requires.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep data",
    body: (
      <p>
        We keep your data while your account is active. If your account is closed, we delete or anonymise your data
        within a reasonable period, unless we must keep some of it longer to meet a legal obligation.
      </p>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: (
      <>
        <p>You can ask us to:</p>
        <ul>
          <li>tell you what personal data we hold about you and how we use it;</li>
          <li>correct, complete or update your data;</li>
          <li>erase your data, where we are not required to keep it;</li>
          <li>nominate another person to exercise your rights if you are unable to.</li>
        </ul>
        <p>
          Email <a href={`mailto:${LEGAL_CONTACT.email}`}>{LEGAL_CONTACT.email}</a> from your registered email address. We may ask you to
          confirm your identity before acting on a request.
        </p>
      </>
    ),
  },
  {
    id: "grievance",
    title: "Grievance officer",
    body: (
      <p>
        If you have a complaint about how we handle your data, contact our Grievance Officer at{" "}
        <a href={`mailto:${LEGAL_CONTACT.email}`}>{LEGAL_CONTACT.email}</a>. We will acknowledge your complaint promptly and aim to resolve it within
        30 days. If you are not satisfied, you may approach the Data Protection Board of India.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We may update this policy from time to time. The “Last updated” date at the top shows the latest version. For
        important changes we will notify you on the Platform or by email.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      current="/privacy-policy"
      title="Privacy Policy"
      updated="11 December 2026"
      intro="Your trust matters to us. This page explains, in plain language, what personal data we collect, why we collect it and the choices you have."
      readMinutes={4}
      highlights={[
        { title: "Only what's needed", text: "Name, contact details and your course access — nothing more." },
        { title: "Never sold", text: "We don't sell your data or use advertising trackers." },
        { title: "You're in control", text: "Ask us to see, correct or delete your data at any time." },
      ]}
      sections={sections}
    />
  );
}
