import { SignUp } from "@clerk/nextjs";

export default function Page() {
  return (
    <div className="flex flex-col items-center gap-4">
      <SignUp forceRedirectUrl="/cases/new" />
      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Hulft is a research tool, not legal advice. Answers can be wrong: check the cited source. You use it at your own
        risk.
      </p>
    </div>
  );
}
