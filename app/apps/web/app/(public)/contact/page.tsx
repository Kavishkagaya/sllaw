import { ContactForm } from "@/components/public/contact-form";
import { CONTACT } from "@/components/public/legal";
import { Eyebrow } from "@/components/public/site";

export const metadata = {
  title: "Contact",
  description:
    "Write to the Hulft team: a question about Hulft, a law missing or wrong, or a problem with your account.",
};

// The public contact page (proper-website): the form, and the address for those who would rather email.
export default function ContactPage() {
  return (
    <main className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
      <Eyebrow>Contact</Eyebrow>
      <h1 className="mt-3 text-4xl font-semibold tracking-[-0.035em]">Talk to us.</h1>
      <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
        A question about Hulft, a law that is missing or wrong, a problem with your account: write to us here, or at{" "}
        <a href={`mailto:${CONTACT}`} className="text-foreground underline underline-offset-2 hover:text-primary">
          {CONTACT}
        </a>
        .
      </p>
      <div className="mt-10">
        <ContactForm />
      </div>
    </main>
  );
}
