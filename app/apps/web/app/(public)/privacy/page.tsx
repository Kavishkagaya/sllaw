import { LegalPage, Mail, Section } from "@/components/public/legal";

export const metadata = { title: "Privacy Policy" };

// prod-infra d8. Follows Schedule V item 1 of the Personal Data Protection Act No. 9 of 2022 (as amended by Act No. 22
// of 2025) point by point: who we are (a), purposes and basis (c, d), categories (e), recipients (g), cross-border
// transfers (h; s. 26 as replaced in 2025), retention (i), rights and how (j; ss. 13-18, one month, free), complaint
// (k), whether data must be given (l), automated decisions (m). Providers' terms were read on their own sites on
// 2026-11-21 (brief prod-infra, progress). Changing the text means a new LEGAL_VERSION (services/accounts.ts).
const PROVIDERS: [string, string, string][] = [
  ["Vercel", "Routes AI requests (AI Gateway); keeps no prompts or answers", "United States"],
  ["Neon", "The database: your account, cases, chats and usage records", "Singapore"],
  [
    "Cloudflare",
    "Hosts the app, stores your files (R2) and turns text into search vectors (Workers AI)",
    "Cloudflare's network",
  ],
  ["Zilliz", "The search index of your files' text", "Germany (EU)"],
  ["Clerk", "Sign-in and your account details", "United States"],
  ["DeepInfra", "Runs the AI model that reads and answers (DeepSeek, open weights); stores nothing", "United States"],
  ["Fireworks AI, Together AI", "Run the same model only when DeepInfra is down; store nothing", "United States"],
  ["Google (Gemini API)", "Reads scanned pages (OCR); keeps logs up to 55 days for abuse checks", "Google's regions"],
  ["TypeSafe AI", "Names a file's type (for example, a plaint or a deed)", "United States"],
];

export default function Privacy() {
  return (
    <LegalPage
      eyebrow="Privacy"
      title="Privacy Policy"
      intro={
        <p>
          This policy says what Hulft collects, why, who processes it and where, how long we keep it, and your rights
          under the Personal Data Protection Act No. 9 of 2022.{" "}
          <strong>
            In short: your cases and files are used only to answer you, are not used to train AI models, are never sold,
            and are seen only by the people you share a case with.
          </strong>
        </p>
      }
    >
      <Section n={1} title="Who we are">
        <p>
          Hulft runs hulft.app. We are the controller of your account, usage and technical data. For your clients&rsquo;
          and other people&rsquo;s information in the cases and files you add, you are the controller and we are your
          processor (section 4). Contact us about privacy at <Mail />. We have assessed our processing against section
          20(1) of the Act and concluded that we are not currently required to appoint a Data Protection Officer; that
          address reaches the person responsible. We will review this if our processing or the Authority&rsquo;s
          guidelines change, and if one is required we will publish their contact details here and give them to the
          Authority (section 20(4)).
        </p>
      </Section>

      <Section n={2} title="What we collect">
        <ul>
          <li>
            <strong>Account:</strong> your name, email address and profile picture (from Clerk, or Google if you sign in
            with it).
          </li>
          <li>
            <strong>Your work:</strong> the cases you create, the facts and notes you write, the files you upload and
            their text, and your chats with Hulft. These often contain other people&rsquo;s personal data, such as your
            clients&rsquo; and other parties&rsquo;, including special categories under the Act (for example, data about
            offences and criminal proceedings, health, or children).
          </li>
          <li>
            <strong>Usage:</strong> what you used and when (for example, messages sent and files read), to apply plan
            limits and keep costs in check.
          </li>
          <li>
            <strong>Technical:</strong> logs of requests and errors, kept to run and secure the service.
          </li>
        </ul>
        <p>
          No law requires you to give us any of this. Your account details are needed under our agreement to sign you
          in; without them you cannot use Hulft. What you put into a case is up to you, but Hulft can only research what
          you give it.
        </p>
      </Section>

      <Section n={3} title="Why we use it">
        <ul>
          <li>
            To provide Hulft to you: answer your questions, read and search your files, keep your cases. Basis: it is
            necessary to perform our agreement with you (the <a href="/terms">Terms</a>; Schedule I of the Act).
          </li>
          <li>
            To keep Hulft secure and working, prevent abuse and fraud, and apply plan limits. Basis: our legitimate
            interest in running a safe service whose costs stay within what a free plan can bear (Schedule I).
          </li>
          <li>To meet legal obligations. Basis: compliance with the law (Schedule I).</li>
          <li>
            Your clients&rsquo; information in your files: only to answer you, on your instructions as your processor.
            Choosing the lawful basis for it, including for special categories (Schedule II), is yours as its
            controller.
          </li>
        </ul>
        <p>
          We do not rely on your consent for any of this, so there is no consent to withdraw; you can object as section
          9 explains. We do not use your data for any other purpose, train AI models on it, sell it, or use it for
          advertising; if we ever want to use it for a new purpose, we will tell you first, as Schedule V requires. We
          make no decisions about you based only on automated processing that affect your rights; Hulft&rsquo;s AI
          answers questions about the law, and plan limits are counted automatically.
        </p>
      </Section>

      <Section n={4} title="Your clients' information">
        <p>
          When you upload a client&rsquo;s papers, you decide what goes in and why: you are the controller of the
          personal data in them, and we are your processor (sections 21 and 56). We process it only on your
          instructions, to answer you, keep it confidential, and use the safeguards in section 8 below. You are
          responsible for having the right to share it with us, for answering your clients&rsquo; requests about it (we
          will help), and for your professional duties of confidentiality and privilege.
        </p>
      </Section>

      <Section n={5} title="Who processes it, and where">
        <p>
          We use these providers. Under their published terms (read on 21 November 2026) each processes data only to
          provide its service to us, and none uses your content to train its models. If a provider&rsquo;s terms change
          so that this is no longer true, we will stop using it or update this policy first.
        </p>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-[14px]">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">What for</th>
                <th className="px-3 py-2 font-medium">Where</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDERS.map(([name, what, where]) => (
                <tr key={name} className="border-t align-top">
                  <td className="px-3 py-2 font-medium">{name}</td>
                  <td className="px-3 py-2">{what}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>We may also disclose data where the law requires it, for example under a court order.</p>
      </Section>

      <Section n={6} title="Data sent outside Sri Lanka">
        <p>
          All of these providers are outside Sri Lanka, so data is transferred abroad (section 26 of the Act, as
          replaced in 2025):
        </p>
        <ul>
          <li>
            <strong>Your own data</strong> (account, usage, technical): the transfer is necessary to perform our
            agreement with you (section 26(3)(b)).
          </li>
          <li>
            <strong>Your clients&rsquo; and others&rsquo; data in your files</strong>: you are its controller, so the
            ground for sending it abroad under section 26 is yours to decide; by adding it to Hulft you instruct us to
            process it with the providers listed above. As your processor we keep to section 26(1) for our part of the
            processing, use only providers bound by terms to process it for us and keep it secure, and give you the
            information you need for your own assessment.
          </li>
        </ul>
        <p>
          The risk you should know: other countries may protect personal data less than Sri Lanka does, and their
          authorities may have powers to request data. The Data Protection Authority has not yet specified instruments
          for transfers under section 26(2) (none found as at 21 November 2026); when it does, we will adopt them.
        </p>
      </Section>

      <Section n={7} title="How long we keep it">
        <ul>
          <li>Your cases, files and chats: until you delete them or your account.</li>
          <li>
            Deleting a case deletes its files, their text and search index, and its chats. To delete your whole account,
            email <Mail />: we delete it and everything in it within 30 days.
          </li>
          <li>
            Usage records (counts and costs, not your content) and technical logs: while your account exists, deleted
            with it, because they are needed only to run the service and its limits (section 9). Provider logs: as their
            terms say (for example, Google keeps OCR logs up to 55 days for abuse checks).
          </li>
        </ul>
      </Section>

      <Section n={8} title="Security">
        <p>
          Data travels encrypted (HTTPS). Files are in private storage, reachable only through short-lived links made
          for your account. Each case is visible only to its members. No system is perfectly secure. If a breach affects
          the cases or files you add, we will tell you without undue delay, as your processor, with the information you
          need to notify the Data Protection Authority and the people affected as their controller (section 23). If it
          affects your account, usage or technical data, we will notify the Authority, and you where its rules require,
          in the form, manner and time its rules set (section 23). Those rules had not been made as at 21 November 2026;
          until they are, we will tell you of such a breach without undue delay.
        </p>
      </Section>

      <Section n={9} title="Your rights">
        <p>
          Under the Act you can ask us, in writing to <Mail />, to:
        </p>
        <ul>
          <li>tell you whether we process your data and give you access to it (section 13);</li>
          <li>
            stop processing it where we rely on our legitimate interest (section 14(2)); a consent, if we ever ask for
            one, can be withdrawn at any time without affecting what was done before (section 14(1));
          </li>
          <li>correct or complete it (section 15);</li>
          <li>erase it (section 16);</li>
          <li>
            review a decision based only on automated processing that has, or is likely to have, an irreversible and
            continuous impact on your rights and freedoms under the Constitution or any written law (section 18).
          </li>
        </ul>
        <p>
          We answer in writing without undue delay and within one month of your request. If we need longer, we will tell
          you why before that month ends, and answer within three months of your request in all (section 17, as amended
          in 2025). Requests are free of charge; we would charge a fee only where rules made by the Authority allow one,
          and we would tell you the amount and why. We may refuse only on the grounds in section 17(2): national
          security, public order, an inquiry, investigation or procedure under written law, preventing or prosecuting
          crime, the rights and freedoms of others, technical or operational feasibility, being unable to confirm who
          you are, or a written law that requires the processing. If we refuse, we give our reasons (unless a written
          law prohibits it) and tell you of your right to appeal to the Data Protection Authority of Sri Lanka, to which
          you can also complain.
        </p>
      </Section>

      <Section n={10} title="Cookies">
        <p>
          We use only the cookies needed to keep you signed in, and your browser&rsquo;s storage for settings such as
          light or dark mode. No advertising or tracking cookies.
        </p>
      </Section>

      <Section n={11} title="Changes">
        <p>
          If we change this policy we will post the new version here with its date, and tell you in the app or by email
          before a change that matters applies.
        </p>
      </Section>
    </LegalPage>
  );
}
