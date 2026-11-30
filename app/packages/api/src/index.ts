import { opsSchema } from "@sllaw/office";
import {
  addCaseFile,
  addDraftFile,
  adminDashboard,
  adminDeletePlan,
  adminEndUserPlan,
  adminGiveUserPlan,
  adminPlans,
  adminRemoveUserLimit,
  adminSavePlan,
  adminSetDefaultPlan,
  adminSetPlanLimit,
  adminSetUserLimit,
  adminUsage,
  adminUserLimits,
  adminUsers,
  adminUserUsage,
  adminWorkspaceUsage,
  cardPatch,
  caseFileChunks,
  changeOffice,
  coverage,
  createCase,
  deleteCase,
  deleteFile,
  diary,
  draftNewCase,
  draftSchema,
  editCaseFile,
  finishUpload,
  getChunk,
  getChunkTexts,
  getCitedBy,
  getDoc,
  getDocSource,
  getHistory,
  getLawContents,
  getLawList,
  getSectionCounts,
  getSectionWork,
  getSitemapLaws,
  listCaseFiles,
  listCases,
  listChats,
  listMyFiles,
  MAX_SIZE,
  METRIC_KEYS,
  moveChat,
  myFileEvents,
  openCase,
  openCaseFile,
  openChat,
  openFile,
  openOffice,
  PERIODS,
  playbookList,
  removeCaseFile,
  reprocessCaseFile,
  reprocessFile,
  startNewCase,
  startUpload,
  updateCase,
  usageStatus,
  workspaceUsage,
} from "@sllaw/services";
import { TRPCError, tracked } from "@trpc/server";
import { z } from "zod";
import {
  createCallerFactory,
  publicProcedure,
  router,
  signedUser,
  superAdmin,
  workspaceAdmin,
  workspaceUser,
} from "./trpc";

const fileInput = {
  name: z.string().min(1).max(255),
  mime: z.string().max(255),
  size: z.number().int().positive().max(MAX_SIZE),
};
const caseInput = { title: z.string().trim().min(1).max(200), facts: z.string().max(20_000) };
const newCaseInput = { text: z.string().max(20_000), fileIds: z.array(z.uuid()).max(50) };
const period = z.enum(PERIODS).optional();
const metric = z.enum(METRIC_KEYS);
const max = z.number().nonnegative().nullable(); // null: unlimited; spend in USD, so not whole
const note = z.string().trim().max(500).nullable();
const steps = z.array(z.enum(["extract", "categorize", "index"])).optional();

export const appRouter = router({
  user: router({
    // without is_admin: a normal user's client never learns there is an admin side
    me: signedUser.query(({ ctx }) => {
      const { isAdmin: _, ...user } = ctx.account.user;
      return { ...ctx.account, user };
    }),
  }),
  chat: router({
    // a case's chats (caseId), or the plain chats outside any case
    list: workspaceUser
      .input(z.object({ caseId: z.uuid().nullish(), limit: z.number().int().min(1).max(100).optional() }).optional())
      .query(async ({ ctx, input }) => found(await listChats(ctx.account, input?.caseId ?? null, input?.limit))),
    // chatOwner: another user's chat reads as missing
    open: workspaceUser.input(z.object({ chatId: z.uuid() })).query(async ({ ctx, input }) => {
      const c = await openChat(ctx.account, input.chatId);
      if (!c) throw new TRPCError({ code: "NOT_FOUND" });
      return c;
    }),
    // "Move to case": a plain chat goes into one of the user's cases
    move: workspaceUser
      .input(z.object({ chatId: z.uuid(), caseId: z.uuid() }))
      .mutation(async ({ ctx, input }) => found(await moveChat(ctx.account, input.chatId, input.caseId))),
    // the playbooks the question box offers: case-only ones in a case chat only
    playbooks: signedUser.input(z.object({ inCase: z.boolean() })).query(({ input }) => playbookList(input.inCase)),
  }),
  // Cases (the case service decides who may see and change one) and their files: the case service checks the case,
  // then hands the file to the file service. Upload is
  // case.addFile -> PUT the bytes to uploadUrl -> file.finishUpload; the browser then subscribes to file.events.
  case: router({
    list: workspaceUser.query(({ ctx }) => listCases(ctx.account)),
    create: workspaceUser.input(z.object(caseInput)).mutation(({ ctx, input }) => createCase(ctx.account, input)),
    // a new case (docs/features/onboarding.json): files dropped before it exists, the draft of its card, then
    // "Looks right" makes it with those files and fills its page
    draftFile: workspaceUser.input(z.object(fileInput)).mutation(({ ctx, input }) => addDraftFile(ctx.account, input)),
    draft: workspaceUser.input(z.object(newCaseInput)).mutation(({ ctx, input }) => draftNewCase(ctx.account, input)),
    start: workspaceUser
      .input(z.object({ ...newCaseInput, card: draftSchema }))
      .mutation(({ ctx, input }) => startNewCase(ctx.account, input)),
    open: workspaceUser
      .input(z.object({ caseId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await openCase(ctx.account, input.caseId))),
    update: workspaceUser
      .input(z.object({ caseId: z.uuid(), ...caseInput }))
      .mutation(async ({ ctx, input }) => found(await updateCase(ctx.account, input.caseId, input))),
    // with its files and chats; refused while a file is being processed
    delete: workspaceUser
      .input(z.object({ caseId: z.uuid() }))
      .mutation(async ({ ctx, input }) => removed(await deleteCase(ctx.account, input.caseId), CASE_BUSY)),
    addFile: workspaceUser
      .input(z.object({ caseId: z.uuid(), ...fileInput }))
      .mutation(async ({ ctx, input }) => found(await addCaseFile(ctx.account, input.caseId, input))),
    files: workspaceUser
      .input(z.object({ caseId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await listCaseFiles(ctx.account, input.caseId))),
    openFile: workspaceUser
      .input(z.object({ caseId: z.uuid(), fileId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await openCaseFile(ctx.account, input.caseId, input.fileId))),
    // the lawyer corrects the file's card: any field and the type (a new type re-reads the file); no undo
    editFile: workspaceUser
      .input(
        z.object({
          caseId: z.uuid(),
          fileId: z.uuid(),
          patch: cardPatch,
        }),
      )
      .mutation(async ({ ctx, input }) =>
        found(await editCaseFile(ctx.account, input.caseId, input.fileId, input.patch)),
      ),
    // the file's text as its chunks, for the citation viewer
    fileChunks: workspaceUser
      .input(z.object({ caseId: z.uuid(), fileId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await caseFileChunks(ctx.account, input.caseId, input.fileId))),
    reprocessFile: workspaceUser
      .input(z.object({ caseId: z.uuid(), fileId: z.uuid(), steps }))
      .mutation(async ({ ctx, input }) =>
        found(await reprocessCaseFile(ctx.account, input.caseId, input.fileId, input.steps)),
      ),
    removeFile: workspaceUser
      .input(z.object({ caseId: z.uuid(), fileId: z.uuid() }))
      .mutation(async ({ ctx, input }) => removed(await removeCaseFile(ctx.account, input.caseId, input.fileId))),
  }),
  // A case's office (docs/APP.md, Case office): header, people, court dates, tasks and dashboard widgets, changed by
  // operations. diary: Home's dates and tasks across the user's cases.
  office: router({
    open: workspaceUser
      .input(z.object({ caseId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await openOffice(ctx.account, input.caseId))),
    change: workspaceUser
      .input(z.object({ caseId: z.uuid(), ops: opsSchema }))
      .mutation(async ({ ctx, input }) => found(await changeOffice(ctx.account, input.caseId, input.ops))),
    diary: workspaceUser.query(({ ctx }) => diary(ctx.account)),
  }),
  // A user's own files (file service, owner only), and finishing any upload the user started.
  file: router({
    startUpload: workspaceUser.input(z.object(fileInput)).mutation(({ ctx, input }) => startUpload(ctx.account, input)),
    finishUpload: workspaceUser
      .input(z.object({ fileId: z.uuid() }))
      .mutation(async ({ ctx, input }) => found(await finishUpload(ctx.account, input.fileId))),
    mine: workspaceUser.query(({ ctx }) => listMyFiles(ctx.account)),
    open: workspaceUser
      .input(z.object({ fileId: z.uuid() }))
      .query(async ({ ctx, input }) => found(await openFile(ctx.account, input.fileId))),
    reprocess: workspaceUser
      .input(z.object({ fileId: z.uuid(), steps }))
      .mutation(async ({ ctx, input }) => found(await reprocessFile(ctx.account, input.fileId, input.steps))),
    delete: workspaceUser
      .input(z.object({ fileId: z.uuid() }))
      .mutation(async ({ ctx, input }) => removed(await deleteFile(ctx.account, input.fileId))),
    // the file's processing states (stores/upload-store.ts follows it): a snapshot, each step's state, then end.
    // Over server-sent events; a reconnect sends the last tracked id and the stream resumes after it.
    events: workspaceUser
      .input(z.object({ fileId: z.uuid(), lastEventId: z.string().nullish() }))
      .subscription(async function* ({ ctx, input, signal }) {
        const last = Number(input.lastEventId ?? Number.NaN);
        const events = found(
          await myFileEvents(ctx.account, input.fileId, Number.isInteger(last) ? last : undefined, signal),
        );
        for await (const e of events) yield e.type === "state" ? tracked(String(e.id), e) : e;
      }),
  }),
  // What the workspace used and what it cost us (usage_events), for its admins: this month, or [from, to)
  usage: router({
    // the signed-in user's plan, each limit with what is used, and their context per day this month (/usage)
    mine: signedUser.query(({ ctx }) => usageStatus(ctx.account.user.id)),
    summary: workspaceAdmin
      .input(z.object({ from: z.coerce.date(), to: z.coerce.date() }).optional())
      .query(({ ctx, input }) => workspaceUsage(ctx.account, input)),
  }),
  // The platform admin pages (/admin): superAdmin only; NOT_FOUND to everyone else
  admin: router({
    check: superAdmin.query(() => true),
    // plans and their limits (/admin/plans), and one user's plan and own limits (/admin/users/<id>)
    plans: router({
      list: superAdmin.query(() => adminPlans()),
      save: superAdmin
        .input(
          z.object({
            id: z.uuid().optional(),
            key: z
              .string()
              .trim()
              .regex(/^[a-z0-9_-]{1,40}$/),
            name: z.string().trim().min(1).max(80),
          }),
        )
        .mutation(({ input }) => adminSavePlan(input)),
      remove: superAdmin.input(z.object({ id: z.uuid() })).mutation(async ({ input }) => {
        if (!(await adminDeletePlan(input.id)))
          throw new TRPCError({ code: "CONFLICT", message: "The default plan cannot be deleted." });
      }),
      setDefault: superAdmin.input(z.object({ id: z.uuid() })).mutation(({ input }) => adminSetDefaultPlan(input.id)),
      setLimit: superAdmin
        .input(z.object({ planId: z.uuid(), metric, max }))
        .mutation(({ input }) => adminSetPlanLimit(input.planId, input.metric, input.max)),
    }),
    limits: router({
      user: superAdmin.input(z.object({ userId: z.uuid() })).query(({ input }) => adminUserLimits(input.userId)),
      givePlan: superAdmin
        .input(z.object({ userId: z.uuid(), planId: z.uuid(), endsAt: z.coerce.date().nullable(), note }))
        .mutation(({ ctx, input }) => adminGiveUserPlan(ctx.account.user, input)),
      endPlan: superAdmin
        .input(z.object({ userId: z.uuid(), id: z.uuid() }))
        .mutation(({ input }) => adminEndUserPlan(input.userId, input.id)),
      setUserLimit: superAdmin
        .input(z.object({ userId: z.uuid(), metric, max, expiresAt: z.coerce.date().nullable(), note }))
        .mutation(({ ctx, input }) => adminSetUserLimit(ctx.account.user, input)),
      removeUserLimit: superAdmin
        .input(z.object({ userId: z.uuid(), metric }))
        .mutation(({ input }) => adminRemoveUserLimit(input.userId, input.metric)),
    }),
    dashboard: superAdmin.input(z.object({ period }).optional()).query(({ input }) => adminDashboard(input?.period)),
    users: superAdmin.input(z.object({ period }).optional()).query(({ input }) => adminUsers(input?.period)),
    usage: superAdmin.input(z.object({ period }).optional()).query(({ input }) => adminUsage(input?.period)),
    workspace: superAdmin
      .input(z.object({ id: z.uuid(), period }))
      .query(async ({ input }) => found(await adminWorkspaceUsage(input.id, input.period))),
    user: superAdmin
      .input(z.object({ id: z.uuid(), period }))
      .query(async ({ input }) => found(await adminUserUsage(input.id, input.period))),
  }),
  corpus: router({
    // a whole law's text (the viewer): signed in only, so the API is no bulk path to the corpus (public-law d7)
    doc: signedUser.input(z.object({ key: z.string() })).query(({ input }) => getDoc(input.key)),
    // the stored PDF or HTML beside the law's text (/doc): a signed R2 link, for signed-in users only
    source: signedUser.input(z.object({ key: z.string() })).query(({ input }) => getDocSource(input.key)),
    // the public Coverage page: a few counts, cached an hour
    coverage: publicProcedure.query(() => coverage()),
    // a cited section for the source panel and the Sources list: light, no clauses
    chunk: signedUser
      .input(z.object({ chunkId: z.number().int().positive() }))
      .query(({ input }) => getChunk(input.chunkId)),
    // a section's work on the public library page, for a signed-in reader: the laws that changed it and the judgments
    // that cite it (a Constitution Article's across every edition)
    sectionWork: signedUser
      .input(z.object({ key: z.string(), label: z.string().nullable(), chunkId: z.number().int().positive() }))
      .query(({ input }) => getSectionWork(input.key, input.label, input.chunkId)),
    // the judgments citing a section (the source panel): the first `limit` and the total; all when left out
    citedBy: signedUser
      .input(z.object({ chunkId: z.number().int().positive(), limit: z.number().int().min(1).max(50).optional() }))
      .query(({ input }) => getCitedBy(input.chunkId, input.limit)),
    // a section's full history (the /history page): every change with the amending section's whole text
    history: signedUser
      .input(z.object({ chunkId: z.number().int().positive() }))
      .query(({ input }) => getHistory(input.chunkId)),
  }),
});

/** null (someone else's, or not there) reads as missing. */
function found<T>(x: T | null): T {
  if (x == null) throw new TRPCError({ code: "NOT_FOUND" });
  return x;
}

/** A delete: missing reads as NOT_FOUND; a file a run still works on as CONFLICT (delete it once its steps end). */
const FILE_BUSY = "The file is still being processed. Delete it once it is done or has failed.";
const CASE_BUSY =
  "Some of the case's files are still being processed. Delete the case once they are done or have failed.";

function removed(r: "removed" | "busy" | null, busy = FILE_BUSY) {
  if (r === "busy") throw new TRPCError({ code: "CONFLICT", message: busy });
  return found(r);
}

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);

const section = z.object({ key: z.string(), label: z.string().nullable(), chunkId: z.number().int().positive() });

/** The public library (public-law #99): read by apps/web's cached /library pages on the server only. Not part of
 *  appRouter, so it has no HTTP route: no API returns the corpus to a signed-out client (no bulk path, d7). */
const libraryRouter = router({
  laws: publicProcedure.query(() => getLawList()),
  contents: publicProcedure.input(z.object({ key: z.string() })).query(({ input }) => getLawContents(input.key)),
  texts: publicProcedure
    .input(
      z.object({
        parts: z.array(z.string()).nullable(),
        refs: z.array(z.object({ uuid: z.string(), part: z.number().int() })),
      }),
    )
    .query(({ input }) => getChunkTexts(input.parts, input.refs)),
  // numbers only, never the amending laws or the judgments
  counts: publicProcedure.input(section).query(({ input }) => getSectionCounts(input.key, input.label, input.chunkId)),
  sitemap: publicProcedure
    .input(z.object({ shard: z.number().int().min(0), of: z.number().int().positive() }))
    .query(({ input }) => getSitemapLaws(input.shard, input.of)),
});
export const library = createCallerFactory(libraryRouter)({
  headers: new Headers(),
  clerk: { userId: null, orgId: null },
});
export type { ChatMessage, FileEvent, FileStatus, FileStreamEvent, StepStatus } from "@sllaw/services";
export { LEGAL_VERSION } from "@sllaw/services";
export { chatRoute } from "./chat";
export { createContext } from "./trpc";
export { clerkWebhook } from "./webhooks";
