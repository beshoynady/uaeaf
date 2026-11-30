import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callUpstream, UpstreamError } from "./upstream";
import { readAccessToken } from "../auth/session-cookies";

/**
 * The one place the administration screens write through.
 *
 * Every write is a route handler, not a browser fetch: the access token is
 * httpOnly and the API has no CORS, so the browser could not call it even if
 * we wanted it to (owner decision D1). This module holds the parts every one
 * of those handlers repeats — reading the token, forwarding, and turning the
 * API's answer into something the screen can act on.
 *
 * ## Why the error mapping is this specific
 *
 * `PermissionsGuard` and `RolesService`/`UsersController` all answer 403, for
 * four different reasons. Collapsing them into one "forbidden" would leave the
 * administrator staring at a refusal with no idea whether they lack a
 * permission, touched a system role, tried to grant something they do not
 * hold, or edited their own account.
 *
 * They are told apart by the `code` the API stamps on every error body, not
 * by the sentence beside it. Until 2026-09-08 this matched fragments of the
 * English message, and that contract had already broken silently: the refusal
 * on `PATCH /users/:id/status` is worded unlike the self role-assignment one,
 * matched nothing, and reported to the administrator as a missing permission
 * — which no permission would have fixed.
 *
 * An unknown or absent code degrades to the status default — less
 * information, never wrong information.
 */

/**
 * Everything an administration write can fail with, as a runtime list so the
 * copy catalogues can be checked against it (`write-error-copy.spec.ts`).
 * A code with no copy renders as its own key on the screen of the person who
 * just lost their work, and nothing fails until that moment.
 */
export const WRITE_ERROR_CODES = [
  /** The access token was rejected. The write did not happen and will not
   *  happen until the person signs in again. */
  "sessionExpired",
  "forbidden",
  "systemRole",
  "ungrantablePermission",
  "selfAssignment",
  /** ADR-0104 / ADR-0105. Three different situations for one administrator,
   *  and as a plain `forbidden` all three read "you lack permission" — which
   *  is wrong for every one of them. `ungrantableRole`: they may assign roles,
   *  just not this one, and the body names the pairs they would be handing
   *  over without holding. `targetStronger`: the request is fine and the
   *  account being edited is more powerful than they are, so someone else has
   *  to make the change. `lastSuperAdmin`: the change is legitimate and would
   *  leave nobody able to sign in and undo it. */
  "ungrantableRole",
  "targetStronger",
  "lastSuperAdmin",
  /** Decision 4 / Q-A (2026-09-27). Eight pairs — account and role
   *  administration, and reading account data — belong to the Super Admin
   *  role only; no role may be BUILT holding one, whatever the actor holds
   *  themselves. Distinct from `ungrantableRole`: there, holding more would
   *  fix it; here it never would. Corrected 2026-09-27 (independent review,
   *  round 4, M5): this used to also say "or receive" — fix round 1 removed
   *  that half from the assign path, so a covering actor (a Super Admin) may
   *  still hand one of these eight to another holder; only building a new
   *  role with one is refused. */
  "ungrantableCapability",
  /** The submitted permission set is not a coherent role: it may change a
   *  resource it cannot read. Not an authorization failure — the actor may
   *  hold the missing read — so it is a 400, and the body names the exact
   *  pairs that would fix it. */
  "impliedReadMissing",
  "invalidRequest",
  "notFound",
  "conflict",
  "tooManyRequests",
  "serviceUnavailable",
] as const;

/**
 * Failures only the editorial surfaces can produce — publishing, review and
 * restore (ADR-0069 D4/D5).
 *
 * Kept apart from the list above rather than merged into it because
 * `write-error-copy.spec.ts` checks every code against every surface that can
 * reach it, and these cannot reach the three that predate them: a role
 * assignment has no draft to go stale and no publishing policy to be missing.
 * Merging them would demand copy for "someone edited this record while you
 * were reading it" on the permission matrix — and copy written for a case
 * that cannot happen is copy nobody will ever correct.
 */
export const EDITORIAL_ERROR_CODES = [
  /** No usable publishing policy is configured. Fails closed: drafts still
   *  save, nothing publishes, an administrator must act. */
  "publishingPolicyMissing",
  /** The policy demands approvals, so this may not be published directly. */
  "workflowRequired",
  /** A review is already running on this record. */
  "activeWorkflowExists",
  /** The record changed after it was opened. */
  "staleRecord",
  /** Copy is still marked as awaiting the client. */
  "pendingContent",
  /** A field this type may not be published without is still empty. */
  "missingRequiredField",
  /** A review is in progress and this caller is not handling its step. */
  "underReview",
  /** The submitted rich text used a node, mark or attribute the language's
   *  allowlist does not permit. */
  "richTextNotAllowed",
  /** A list was sent with nothing visible in it, which would take its whole
   *  section off the public page (ADR-0075). */
  "listNeedsVisibleItem",
  /** The order sent was not a permutation of the list's current ids: the list
   *  changed under the editor. */
  "invalidListOrder",
  /** A list name no section carries. */
  "unknownList",
  /** A list drawn as one row was sent longer than the row holds. */
  "listTooLong",
  /** Publishing an approval was asked for and no approval is standing —
   *  the review was rejected, returned, or the draft has been resubmitted
   *  since. Reachable from the status panel's "publish the approved
   *  version", which is the only thing that sends it. */
  "notApproved",
] as const;

/**
 * Failures only the homepage hero screen can produce (owner decisions
 * 2026-09-16 and 2026-09-17). Apart from the editorial list for the same reason
 * that list is apart from the base one: `write-error-copy.spec.ts` asks for
 * copy on every surface a code can reach, and these reach one.
 */
export const HERO_ERROR_CODES = [
  /** A visible button without a label in both languages or without a link. */
  "incompleteCta",
  /** A button label longer than the button holds at 390px. */
  "ctaLabelTooLong",
  /** A button link that is neither an internal path nor an https URL. */
  "invalidCtaUrl",
  /** A separate English picture without the picture or its focal point. */
  "incompleteLtrImage",
  /** A visible slide missing a title, a subtitle or its picture. */
  "incompleteSlide",
  /** A hero text longer than its field holds at 390px. */
  "heroTextTooLong",
  /** A slide's schedule that ends before it starts. */
  "scheduleEndsBeforeStart",
  /** A visible next-event bar with a gap. */
  "incompleteNextEvent",
  /** A next event that ends before it starts. */
  "nextEventEndsBeforeStart",
  /** A slide duration the site does not support. */
  "invalidPlayback",
] as const;

/**
 * Failures only the sponsors, partners and memberships screens can produce
 * (ADR-0085). Four different fixes: move the end after the start; give a
 * championship or event sponsorship the end it must have; point a Federation
 * sponsorship at the federation or at nothing; shorten a name.
 */
/**
 * Failures only the newsroom screens can produce — the article editor and the
 * approval-policy screen (owner decisions 2026-09-20 and 2026-09-21).
 *
 * Apart from the lists above for the reason this file gives throughout: a
 * permission matrix has no address to collide over and no running review to
 * be blocked by, and copy written for a case that cannot happen is copy
 * nobody will ever correct.
 */
export const NEWSROOM_ERROR_CODES = [
  /** Another article already holds this address. The editor checks it as the
   *  author types; this is the same refusal arriving from the index, which is
   *  what actually enforces it. */
  "slugTaken",
  /** Approvers or approval mode were changed while reviews are running under
   *  that arrangement. Refused outright rather than migrated: a running review
   *  points at a step the change would archive. */
  "reviewsInFlight",
  /** More approvals required than there are distinct approvers — a step no
   *  set of people could ever satisfy. */
  "unsatisfiableStep",
  /** The policy requires approval and could never be satisfied: it names no
   *  workflow, or one with nobody on it. The screen refuses it first; this is
   *  the same refusal arriving from the server. */
  "unsatisfiablePolicy",
] as const;

/**
 * Failures only the media library and the contact inbox can produce — the two
 * permanent deletions (ADR-0120).
 *
 * Apart from the lists above for the reason this file gives throughout: a
 * permission matrix has no file to still be referenced and no second factor to
 * present, and copy written for a case that cannot happen is copy nobody will
 * ever correct.
 */
export const PERMANENT_DELETE_ERROR_CODES = [
  /** Something still points at the file. The refusal names each referrer and
   *  its kind, so the reader knows whether to fix a field or edit a body. */
  "stillReferenced",
  /** The reference check could not run — which is not the same answer as
   *  "nothing references it", and is never turned into it. Nothing was
   *  destroyed. */
  "referenceCheckFailed",
  /** The deletion needs step-up verification. snake_case, unlike every other
   *  code here, because it is the API's own literal. */
  "mfa_step_up_required",
  /** Archiving this image is refused because it is still shown elsewhere, or
   *  because that could not be checked. Distinct from `stillReferenced`:
   *  archiving is reversible, so this is informed consent rather than an
   *  outright refusal — the same code answers again once acknowledged. */
  "mediaInUse",
] as const;

/**
 * The one failure every record-editing screen can produce, because it comes
 * from the shared partial-update boundary rather than from any one resource's
 * rules: a `PATCH` sent `null` for a field the record cannot be without.
 *
 * Apart from `WRITE_ERROR_CODES` because that list is also demanded under the
 * `assign_`/`status_`/`save_` prefixes, and none of those three surfaces can
 * reach this: roles and users are written through DTOs that are not built
 * with `PartialType`, so they have no partial field to clear.
 */
export const PARTIAL_UPDATE_ERROR_CODES = [
  /** A field was sent as `null` and the record has no empty state for it. The
   *  fix is to leave it out of the request or give it a value, which is why
   *  this is not the generic "check what you typed". */
  "requiredFieldCleared",
] as const;

/**
 * Failures only the season screens can produce: two records whose days
 * overlap. Two different fixes, so two codes — `seasonOverlap` moves this
 * season's dates or the other season's; `seasonPhaseOverlap` moves one of two
 * same-type phases inside this season; `seasonPhaseOutOfRange` fixes one
 * phase that leaves the season's days or ends before it starts.
 */
export const SEASON_WRITE_ERROR_CODES = ["seasonOverlap", "seasonPhaseOverlap", "seasonPhaseOutOfRange"] as const;

/**
 * Failures only the athletics screens can produce through the age-category
 * rules (Phase 1, api-contracts §3). Each names a different fix: a row whose
 * bounds are missing or the wrong way round, two rows sharing a code, two rows
 * whose birth windows share a day, a code a competition still uses, and a
 * competition naming a code the current season's set does not have.
 *
 * Their refusals carry the row or codes concerned (`row`, `codes`, `pairs`),
 * which `failureDetails` passes on so the screen can name them.
 */
export const AGE_CATEGORY_ERROR_CODES = [
  "ageCategoryInvalidRange",
  "ageCategoryDuplicateCode",
  "ageCategoryOverlap",
  "ageCategoryInUse",
  "ageCategoryUnknown",
] as const;

/**
 * Failures only the disciplines screens can produce (Phase 1, api-contracts
 * §4). `competitionRecordDuplicate`: two records for one scope and gender in a
 * competition, and the refusal names each repeated pair. `disciplineInUse`:
 * archiving a discipline that still holds competitions or that people point
 * at, and the refusal says how many competitions and which kinds of record.
 */
export const DISCIPLINE_ERROR_CODES = ["competitionRecordDuplicate", "disciplineInUse"] as const;

export const SPONSOR_RELATION_ERROR_CODES = [
  "sponsorshipEndsBeforeStart",
  "sponsorshipEndRequired",
  "invalidSponsorshipTarget",
  "organizationNameTooLong",
] as const;

export type WriteErrorCode =
  | (typeof WRITE_ERROR_CODES)[number]
  | (typeof EDITORIAL_ERROR_CODES)[number]
  | (typeof HERO_ERROR_CODES)[number]
  | (typeof SPONSOR_RELATION_ERROR_CODES)[number]
  | (typeof SEASON_WRITE_ERROR_CODES)[number]
  | (typeof NEWSROOM_ERROR_CODES)[number]
  | (typeof PERMANENT_DELETE_ERROR_CODES)[number]
  | (typeof PARTIAL_UPDATE_ERROR_CODES)[number]
  | (typeof AGE_CATEGORY_ERROR_CODES)[number]
  | (typeof DISCIPLINE_ERROR_CODES)[number];

/** What a refusal says about where it happened, beside its code. */
export interface FailureDetails {
  field?: string;
  missing?: string[];
  limit?: number;
  /** `ageCategoryInvalidRange`: the row at fault, by position and code. */
  row?: { index: number; code: string };
  /** `ageCategoryDuplicateCode`, `ageCategoryInUse`, `ageCategoryUnknown`. */
  codes?: string[];
  /** `ageCategoryOverlap`: each pair of codes whose birth windows share a
   *  day. `competitionRecordDuplicate`: each repeated scope and gender. */
  pairs?: [string, string][] | RecordPair[];
  /** `disciplineInUse`: how many competitions the discipline still holds. */
  competitions?: number;
  /** `disciplineInUse`: the kinds of record that still point at it
   *  (`athletes`, `coaches`, `officials`, `athleteCoachHistory`). */
  referrers?: string[];
}

/** One repeated `(scope, gender)` of a `competitionRecordDuplicate`. */
export interface RecordPair {
  scope: string;
  gender: string;
}

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const isCodePair = (value: unknown): value is [string, string] =>
  Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === "string");

const isRecordPair = (value: unknown): value is RecordPair =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Record<string, unknown>).scope === "string" &&
  typeof (value as Record<string, unknown>).gender === "string";

/**
 * The parts of an API refusal that point at a field: which one, which ones are
 * missing, and the limit crossed. Picked one by one and type-checked, so
 * nothing else in the upstream body (a message, a stack) reaches the browser,
 * and a malformed value is dropped rather than trusted.
 */
export const failureDetails = (error: unknown): FailureDetails => {
  if (!(error instanceof UpstreamError) || typeof error.payload !== "object" || error.payload === null) {
    return {};
  }
  const payload = error.payload as Record<string, unknown>;
  const details: FailureDetails = {};
  if (typeof payload.field === "string") details.field = payload.field;
  if (isStringList(payload.missing)) details.missing = payload.missing;
  if (typeof payload.limit === "number") details.limit = payload.limit;
  const row = payload.row as Record<string, unknown> | null | undefined;
  if (typeof row === "object" && row !== null && typeof row.index === "number" && typeof row.code === "string") {
    details.row = { index: row.index, code: row.code };
  }
  if (isStringList(payload.codes)) details.codes = payload.codes;
  if (Array.isArray(payload.pairs) && payload.pairs.every(isCodePair)) details.pairs = payload.pairs;
  else if (Array.isArray(payload.pairs) && payload.pairs.every(isRecordPair)) {
    // Rebuilt rather than passed on, so nothing beside the two fields leaves.
    details.pairs = payload.pairs.map(({ scope, gender }) => ({ scope, gender }));
  }
  if (typeof payload.competitions === "number") details.competitions = payload.competitions;
  if (isStringList(payload.referrers)) details.referrers = payload.referrers;
  return details;
};

/** The API returns 200 with an empty body instead of 404 on four routes
 *  (PATCH roles/:id/name, PATCH roles/:id/permissions, DELETE roles/:id,
 *  PATCH users/:id/roles). A caller that treated that as success would tell
 *  the user a change landed on a record that does not exist. */
export class MissingRecordError extends Error {}

/**
 * The whole pipe: session boundary, upstream call, empty-body guard, failure
 * vocabulary. Both exported doors are this function — they differ only in
 * whether they carry a method and a body, and every line they shared was a
 * line that could be fixed in one and left broken in the other.
 */
const forward = async (
  path: string,
  init?: { method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown },
): Promise<NextResponse> => {
  const store = await cookies();
  const accessToken = readAccessToken((name) => store.get(name)?.value);
  if (!accessToken) {
    return NextResponse.json({ code: "sessionExpired" }, { status: 401 });
  }

  try {
    const result = await callUpstream<unknown>(path, { ...init, accessToken });
    if (result === null || result === undefined) {
      throw new MissingRecordError(path);
    }
    return NextResponse.json(result);
  } catch (error) {
    const { status, code } = classifyWriteFailure(error);
    return NextResponse.json({ code, ...failureDetails(error) }, { status });
  }
};

export const forwardWrite = async (
  path: string,
  // PUT is here for the singleton content pages: there is exactly one
  // row of each, it may not exist yet, and the API upserts it.
  init: { method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown },
): Promise<NextResponse> => {
  return forward(path, init);
};

/**
 * The read half of the same pipe.
 *
 * The status panel re-reads its state from the browser — on an explicit
 * refresh and after every decision — so that read needs a route handler for
 * exactly the reason every write has one: the access token is httpOnly and
 * the API has no CORS, so the browser cannot call it directly.
 *
 * It reuses `classifyWriteFailure` rather than growing a second error
 * vocabulary. A refused read and a refused write fail for the same reasons
 * here — an expired session, a missing permission, a record that is gone —
 * and a screen that had two names for each would need two sets of copy for
 * one situation.
 */
export const forwardRead = async (path: string): Promise<NextResponse> => {
  return forward(path);
};

export const classifyWriteFailure = (error: unknown): { status: number; code: WriteErrorCode } => {
  if (error instanceof MissingRecordError) {
    return { status: 404, code: "notFound" };
  }

  if (!(error instanceof UpstreamError)) {
    return { status: 502, code: "serviceUnavailable" };
  }

  const status = STATUS_PASSTHROUGH.has(error.status) ? error.status : 502;
  return { status, code: FROM_API_CODE[error.apiCode ?? ""] ?? fallbackFor(status) };
};

/** Statuses the browser is told verbatim. Anything else — a 500, a 502 from a
 *  proxy, an unmapped 4xx — becomes a 502: the screen's only useful reaction
 *  to all of them is the same. */
const STATUS_PASSTHROUGH = new Set([400, 401, 403, 404, 409, 429]);

/** The API's vocabulary (api/src/common/errors/api-error-code.ts) translated
 *  into this app's. Kept as an explicit map rather than a pass-through so a
 *  code added upstream cannot reach a screen that has no copy for it. */
const FROM_API_CODE: Record<string, WriteErrorCode> = {
  badRequest: "invalidRequest",
  unauthorized: "sessionExpired",
  forbidden: "forbidden",
  notFound: "notFound",
  conflict: "conflict",
  tooManyRequests: "tooManyRequests",
  internalError: "serviceUnavailable",
  systemRole: "systemRole",
  ungrantablePermission: "ungrantablePermission",
  selfAssignment: "selfAssignment",
  ungrantableRole: "ungrantableRole",
  targetStronger: "targetStronger",
  lastSuperAdmin: "lastSuperAdmin",
  ungrantableCapability: "ungrantableCapability",
  impliedReadMissing: "impliedReadMissing",
  // ADR-0069 D4/D5. Each prevents the task, so each carries its own words:
  // "nobody has configured this yet", "someone edited this while you were
  // reading it" and "the portrait is missing" are three different problems
  // for three different people.
  publishingPolicyMissing: "publishingPolicyMissing",
  workflowRequired: "workflowRequired",
  activeWorkflowExists: "activeWorkflowExists",
  staleRecord: "staleRecord",
  pendingContent: "pendingContent",
  missingRequiredField: "missingRequiredField",
  underReview: "underReview",
  richTextNotAllowed: "richTextNotAllowed",
  // ADR-0075's list refusals: each names a different thing to do — show an
  // item again, reload a list that changed, correct a list name, or remove an
  // item from a full row.
  listNeedsVisibleItem: "listNeedsVisibleItem",
  invalidListOrder: "invalidListOrder",
  unknownList: "unknownList",
  listTooLong: "listTooLong",
  notApproved: "notApproved",
  // The newsroom's own (owner decisions 2026-09-20 and 2026-09-21). Three
  // different things to do: change the address, wait for the reviews to
  // finish, lower the number of approvals asked for.
  slugTaken: "slugTaken",
  reviewsInFlight: "reviewsInFlight",
  unsatisfiableStep: "unsatisfiableStep",
  unsatisfiablePolicy: "unsatisfiablePolicy",
  incompleteCta: "incompleteCta",
  ctaLabelTooLong: "ctaLabelTooLong",
  invalidCtaUrl: "invalidCtaUrl",
  sponsorshipEndsBeforeStart: "sponsorshipEndsBeforeStart",
  sponsorshipEndRequired: "sponsorshipEndRequired",
  invalidSponsorshipTarget: "invalidSponsorshipTarget",
  organizationNameTooLong: "organizationNameTooLong",
  seasonOverlap: "seasonOverlap",
  seasonPhaseOverlap: "seasonPhaseOverlap",
  seasonPhaseOutOfRange: "seasonPhaseOutOfRange",
  incompleteLtrImage: "incompleteLtrImage",
  incompleteSlide: "incompleteSlide",
  heroTextTooLong: "heroTextTooLong",
  incompleteNextEvent: "incompleteNextEvent",
  nextEventEndsBeforeStart: "nextEventEndsBeforeStart",
  scheduleEndsBeforeStart: "scheduleEndsBeforeStart",
  invalidPlayback: "invalidPlayback",
  // ADR-0120's refusals. Three different things to do: remove the references,
  // try again once the check can run, or verify a second factor.
  stillReferenced: "stillReferenced",
  referenceCheckFailed: "referenceCheckFailed",
  mfa_step_up_required: "mfa_step_up_required",
  mediaInUse: "mediaInUse",
  // Every partial update answers it: a required field sent as `null`. As the
  // generic 400 it read "check what you typed", when the thing to do is to
  // leave the field out.
  requiredFieldCleared: "requiredFieldCleared",
  // The age-category rules (api-contracts §3). As status defaults they read
  // "check what you typed" or "conflict", when each has its own fix.
  ageCategoryInvalidRange: "ageCategoryInvalidRange",
  ageCategoryDuplicateCode: "ageCategoryDuplicateCode",
  ageCategoryOverlap: "ageCategoryOverlap",
  ageCategoryInUse: "ageCategoryInUse",
  ageCategoryUnknown: "ageCategoryUnknown",
  // The disciplines' own (api-contracts §4): a repeated record, and an archive
  // refused while the discipline is still used. As status defaults they read
  // "check what you typed" and "conflict", which name neither fix.
  competitionRecordDuplicate: "competitionRecordDuplicate",
  disciplineInUse: "disciplineInUse",
};

const fallbackFor = (status: number): WriteErrorCode => {
  switch (status) {
    case 400:
      return "invalidRequest";
    case 401:
      // Conclusive on its own: nothing else answers 401 to a request that
      // carried a bearer token, so the code is not needed to be sure.
      return "sessionExpired";
    case 403:
      return "forbidden";
    case 404:
      // Real now. Until the API's four empty-200 routes were fixed on
      // 2026-09-08 a missing record came back as a success with no body,
      // which MissingRecordError above still catches for any route that
      // regresses.
      return "notFound";
    case 409:
      // A taken email. `UsersService.create` catches the duplicate key and
      // the global filter is the net behind it, so this is the API's own
      // answer — it used to arrive as a bare 500 and had to be inferred.
      return "conflict";
    case 429:
      return "tooManyRequests";
    default:
      return "serviceUnavailable";
  }
};
