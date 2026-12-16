import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { Chat } from "@/components/chat/chat";
import { orNotFound, serverApi } from "@/trpc/server";

// Quick chats, outside any case. /chats is a new chat and /chats/<id> a stored one: one page, so a new chat becomes
// /chats/<id> on its first message (history.pushState) without leaving it. A new chat's id is minted here, a fresh one
// on every visit; the row exists from its first message (docs/APP.md, Chats). A case chat opens inside its case.
// ?ask=: a question asked on the public site before sign-up (guest-questions), sent as the new chat's first message
export default async function ChatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id?: string[] }>;
  searchParams: Promise<{ ask?: string }>;
}) {
  const { id } = await params;
  if (!id) {
    const fresh = randomUUID();
    const ask = (await searchParams).ask?.trim().slice(0, 2000);
    return <Chat key={fresh} id={fresh} initial={[]} fresh first={ask || undefined} />;
  }
  if (id.length > 1) notFound();
  const chatId = id[0]!;
  const c = await orNotFound((await serverApi()).chat.open({ chatId }));
  if (c.chat?.caseId) redirect(`/cases/${c.chat.caseId}/chats/${chatId}`);
  // the stored messages seed the chat store only when this chat is not already live in it
  return <Chat key={chatId} id={chatId} title={c.chat?.title} initial={c.messages as never} />;
}
