import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_CONTACT, LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Disclaimer",
  description: "Udaan's videos are for education only and are not financial, investment, legal or tax advice.",
};

const sections: LegalSection[] = [
  {
    id: "education-only",
    title: "For education only",
    body: (
      <p>
        All videos, courses and material on Udaan are provided for general education and information. They are meant to
        help you understand topics such as personal finance, wealth management, property, careers and communication —
        not to tell you what to do in your own situation.
      </p>
    ),
  },
  {
    id: "not-advice",
    title: "Not financial or investment advice",
    body: (
      <>
        <p>
          Nothing on the Platform is a recommendation to buy, sell or hold any investment, property or financial product.
          Udaan is not acting as your investment adviser, research analyst, broker, lawyer or tax consultant.
        </p>
        <p>
          <strong>Before making any financial, investment, property, legal or tax decision, speak to a qualified and,
          where required, SEBI-registered professional</strong> who can consider your circumstances.
        </p>
      </>
    ),
  },
  {
    id: "risk",
    title: "Investments carry risk",
    body: (
      <ul>
        <li>Investments can go down as well as up, and you may get back less than you put in.</li>
        <li>Past performance and examples shown in videos do not guarantee future results.</li>
        <li>Any figures, returns or case studies are illustrations only.</li>
      </ul>
    ),
  },
  {
    id: "no-guarantee",
    title: "No guaranteed results",
    body: (
      <p>
        Results depend on many factors, including your own effort and decisions. Udaan does not promise any particular
        income, return, job or outcome from watching its content.
      </p>
    ),
  },
  {
    id: "accuracy",
    title: "Accuracy of information",
    body: (
      <p>
        We try to keep content accurate and current, but laws, rules and market conditions change. Some information may
        be out of date by the time you watch it. If you find an error, please tell us at{" "}
        <a href={`mailto:${LEGAL_CONTACT.email}`}>{LEGAL_CONTACT.email}</a>.
      </p>
    ),
  },
  {
    id: "third-party",
    title: "Speakers and third parties",
    body: (
      <p>
        Views expressed by guest speakers and experts are their own and do not necessarily reflect Udaan’s views. Links
        to other websites are given for convenience; we are not responsible for their content.
      </p>
    ),
  },
  {
    id: "responsibility",
    title: "Your responsibility",
    body: (
      <p>
        You are responsible for your own decisions. By using the Platform you accept that Udaan is not liable for any
        loss arising from acting, or not acting, on its content. See also our{" "}
        <Link href="/terms">Terms &amp; Conditions</Link>.
      </p>
    ),
  },
];

export default function DisclaimerPage() {
  return (
    <LegalPage
      current="/disclaimer"
      title="Disclaimer"
      updated="11 December 2026"
      intro="Udaan helps you learn. It does not give personal financial, investment, legal or tax advice. Please read this before acting on anything you watch."
      readMinutes={2}
      highlights={[
        { title: "Education only", text: "Our videos explain ideas; they don't tell you what to do." },
        { title: "Not financial advice", text: "Speak to a qualified, registered adviser before investing." },
        { title: "Risk is real", text: "Investments can fall in value. Past results aren't a promise." },
      ]}
      sections={sections}
    />
  );
}
