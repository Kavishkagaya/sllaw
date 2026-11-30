import Link from "next/link";
import { LegalPage, Mail, Section } from "@/components/public/legal";

export const metadata = { title: "Terms of Service" };

// prod-infra d8. Written from the Electronic Transactions Act No. 19 of 2006 (ss. 11, 17: a tick-box acceptance is a
// contract), the Unfair Contract Terms Act No. 26 of 1997 (s. 10: a cap must be reasonable, so it is modest and plain)
// and the Consumer Affairs Authority Act No. 9 of 2003 (s. 32 implied due care and skill on paid services; Special
// Direction No. 91: terms stated clearly). Changing the text means a new LEGAL_VERSION (services/accounts.ts).
export default function Terms() {
  return (
    <LegalPage
      eyebrow="Terms"
      title="Terms of Service"
      intro={
        <p>
          These terms are the agreement between you and Hulft (&ldquo;Hulft&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;)
          for using Hulft at hulft.app. You accept them by ticking the box when you sign up. Please read them: the
          important parts are short.{" "}
          <strong>
            Hulft helps you research Sri Lankan law. It does not give legal advice, and you remain responsible for the
            advice you give and the papers you file.
          </strong>
        </p>
      }
    >
      <Section n={1} title="Who may use Hulft">
        <p>
          Hulft is for attorneys-at-law, people working under an attorney&rsquo;s supervision (such as juniors,
          apprentices and clerks) and law students, aged 18 or over. You use it for your own legal work or study.
        </p>
      </Section>

      <Section n={2} title="What Hulft is, and what it is not">
        <ul>
          <li>
            Hulft is a research tool. It searches Sri Lankan legislation, gazettes and court judgments and the files you
            add, and drafts answers with citations to the text they rely on.
          </li>
          <li>
            Hulft is not a law firm, does not give legal advice and does not act for you or your clients. Using it
            creates no lawyer-client relationship with us.
          </li>
          <li>
            You decide what to advise, argue or file. Your professional duties to your clients and the courts stay
            yours.
          </li>
        </ul>
      </Section>

      <Section n={3} title="Use Hulft at your own risk">
        <p>
          Answers are produced by artificial intelligence and can be incomplete, out of date or wrong, even when they
          look certain. Our collection of laws and judgments is not complete (for example, judgments are included from
          2021 on, and recent amendments or gazettes may be missing). Every answer links to the text it relies on:{" "}
          <strong>read the cited text, and check anything you rely on against the official source</strong>, before you
          use it in advice, a pleading or a submission. <strong>You use Hulft and its answers at your own risk.</strong>{" "}
          What you advise, file or argue is your own professional judgement and your responsibility, not ours.
        </p>
      </Section>

      <Section n={4} title="Your account">
        <p>
          Keep your sign-in details to yourself. You are responsible for what is done through your account. Tell us at{" "}
          <Mail /> if you think someone else has used it.
        </p>
      </Section>

      <Section n={5} title="Your files and your clients' information">
        <ul>
          <li>
            What you add (case facts, files, notes, chats) stays yours. You allow us to store and process it only to run
            Hulft for you: to read your files, search them and answer you.
          </li>
          <li>
            We do not sell your content, show it to anyone you have not shared a case with, or use it to train AI
            models, and we only use AI providers that do not train on it (see the{" "}
            <Link href="/privacy">Privacy Policy</Link>).
          </li>
          <li>
            For your clients&rsquo; and other people&rsquo;s information in what you add, you decide what goes in and
            why: you are its controller under the Personal Data Protection Act No. 9 of 2022, and we process it as your
            processor, only on your instructions (section 21). You are responsible for having the right to add it, and
            for your duties of confidentiality and privilege to your clients. Do not add anything you are not allowed to
            share with a service provider.
          </li>
        </ul>
        <p>
          <strong>Processing terms (sections 21 and 22 of the Act).</strong> For that information: the subject-matter is
          your legal research and case work; the nature and purpose is storing, reading, searching and answering you
          about it; the duration is until you delete it or your account; the data is whatever personal data your case
          facts, files and chats contain (which may include special categories), about your clients, other parties,
          witnesses and others in your matters. Using Hulft and its features is your written instruction to process it
          that way. We will keep it confidential and bind the providers listed in the Privacy Policy to process it only
          for us and keep it secure, and we answer to you for them; give you, on reasonable written request, the
          information you need to show that this is so; tell you of a breach without undue delay; help you answer your
          clients&rsquo; requests about their data; and delete it when you delete it or your account.
        </p>
      </Section>

      <Section n={6} title="Acceptable use">
        <p>Do not use Hulft to:</p>
        <ul>
          <li>break the law, or help anyone deceive or mislead a court, tribunal or authority;</li>
          <li>upload anything you have no right to share, or anything unlawful, harmful or malicious;</li>
          <li>
            scrape or copy in bulk Hulft, its library of laws or its answers, resell them, or build a competing service
            from them with automated means;
          </li>
          <li>get around plan limits, test or attack its security, or overload it;</li>
          <li>share your account or pretend to be someone else.</li>
        </ul>
      </Section>

      <Section n={7} title="The Free plan">
        <p>
          Hulft is free to use today, within the limits shown in the app (for example, a number of messages a day). We
          may change those limits, add paid plans, or change or end the service when our costs or providers change, the
          law requires it, or to keep Hulft secure and stop abuse. Before a change that takes something away from you
          (such as lower limits or the end of the Free plan) we will give you at least 30 days&rsquo; notice in the app
          or by email, unless the law or a security threat requires a faster change. Paid plans will never start without
          your agreement. Hulft may sometimes be unavailable. Keep your own copies of your documents: Hulft is not a
          backup.
        </p>
      </Section>

      <Section n={8} title="Our service and the law's text">
        <p>
          The laws and judgments themselves are public. The Hulft software, name, logo and design are ours. You may use
          the answers Hulft gives you in your own legal work.
        </p>
      </Section>

      <Section n={9} title="No promises beyond these terms">
        <p>
          Hulft is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. Subject to section 10, we make no
          promise that it is accurate, complete, uninterrupted or fit for a particular purpose, beyond what these terms
          say.
        </p>
      </Section>

      <Section n={10} title="Limit of our liability">
        <ul>
          <li>
            Nothing in these terms excludes or limits our liability for death or personal injury caused by our
            negligence, for fraud, or for anything else the law does not allow to be excluded or limited (including
            under the Unfair Contract Terms Act No. 26 of 1997).
          </li>
          <li>
            Subject to that, we are not liable for any loss that comes from an answer, a citation or anything else Hulft
            shows, including an answer that is wrong, incomplete or out of date, or from relying on it without checking
            the source.
          </li>
          <li>
            Subject to that, we are not liable for any other loss arising from Hulft either, including lost profits,
            fees or clients, harm to reputation, loss of data, or the service being unavailable.
          </li>
        </ul>
      </Section>

      <Section n={11} title="If you misuse Hulft">
        <p>
          If a claim is made against us because you broke these terms or the law in using Hulft, you will cover our
          reasonable losses and costs from that claim, except to the extent our own negligence or breach of these terms
          caused it.
        </p>
      </Section>

      <Section n={12} title="Ending your use">
        <p>
          You can stop using Hulft at any time, delete your cases, and ask us at <Mail /> to delete your account. We may
          suspend or close an account that breaks these terms, telling you why unless the law or security prevents it.
          Sections 5, 9, 10, 11 and 14 continue after an account ends.
        </p>
      </Section>

      <Section n={13} title="Changes to these terms">
        <p>
          We may update these terms. The new version will be posted here with its date, and for a change that matters we
          will tell you in the app or by email before it applies. Continuing to use Hulft after that means you accept
          the new terms.
        </p>
      </Section>

      <Section n={14} title="Law and courts">
        <p>
          These terms are governed by the laws of Sri Lanka, and the courts of Colombo have jurisdiction over any
          dispute about them.
        </p>
      </Section>

      <Section n={15} title="Your acceptance, and the rest of these terms">
        <p>
          Ticking the box at sign-up is your acceptance of these terms and the Privacy Policy, made electronically
          (Electronic Transactions Act No. 19 of 2006, sections 11 and 17). We record when you accepted and which
          version (the date at the top of this page), and keep each version we have published. If a court finds any part
          of these terms unenforceable, that part is limited as far as needed and the rest stays in force.
        </p>
      </Section>

      <Section n={16} title="Contact">
        <p>
          Questions about these terms: <Mail />.
        </p>
      </Section>
    </LegalPage>
  );
}
