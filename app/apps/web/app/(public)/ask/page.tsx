import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuestAnswer } from "@/components/public/guest-answer";

// The public chat page (guest-questions): one question from a visitor without an account, answered with citations,
// then sign-up for a follow-up. Never indexed, one address for every answer. A signed-in lawyer's question opens
// their own new chat instead (not the guest allowance).
export const metadata: Metadata = { title: "Ask Hulft", robots: { index: false, follow: false } };

export default async function Ask({ searchParams }: { searchParams: Promise<{ q?: string; section?: string }> }) {
  const { q, section } = await searchParams;
  const question = (q ?? "").trim().slice(0, 2000);
  if (question && (await auth()).userId) redirect(`/chats?ask=${encodeURIComponent(question)}`);
  return <GuestAnswer question={question} section={section?.slice(0, 200)} />;
}
