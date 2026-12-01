import { SignUpBar, SignUpCard } from "./sign-up-nudge";

// Every library page: the page, and for a signed-out reader the sign-up card at the side (wide) or bar (phone).
export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="mx-auto flex max-w-[1400px]">
        <div className="min-w-0 flex-1">{children}</div>
        <SignUpCard />
      </div>
      <SignUpBar />
    </>
  );
}
