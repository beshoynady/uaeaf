/**
 * Which content types the editorial screens may act on, and where each one
 * lives upstream.
 *
 * This registry is the security boundary of the generic editorial route
 * handler, in exactly the sense `static-pages.ts` is for the singleton page
 * editor. The route's URL carries an `entityType` and an `action`; without a
 * closed list to resolve both against, the caller would be choosing which
 * upstream endpoint their body reaches — `/api/admin/editorial/users/<id>/…`
 * would forward a body to the users module.
 *
 * One registry rather than a route per entity because the editorial actions
 * are identical for every workflow-governed type — save, submit, publish,
 * approve, restore — and the eleven content pages after the president's
 * message need this screen, not a copy of it.
 */

/**
 * Everything the editorial panel may ask the API to do.
 *
 * A closed list, and the omission is the point: `delegate` is not on it.
 * Delegation is disabled upstream (`DELEGATION_ENABLED=false`, answered 403)
 * pending the audit's unresolved questions, and a route that cannot express
 * the action cannot forward it whatever a caller types into the URL.
 */
export const EDITORIAL_ACTIONS = [
  "submit",
  "resubmit",
  "publish",
  // Putting a finished approval on the site. Separate from `publish`, which
  // is the no-review path and is refused with 409 by any type whose policy
  // requires review — so under such a policy this is the ONLY route to the
  // site, and sending `publish` for it published nothing at all.
  "publishApproved",
  "restore",
  "approve",
  "reject",
  "return",
] as const;

export type EditorialAction = (typeof EDITORIAL_ACTIONS)[number];

/** Where an action is mounted upstream. Most hang off the entity's own
 *  record; the three review decisions belong to the workflow instance, which
 *  is a different collection with a different id. */
export type ActionTarget = "entity" | "workflowInstance";

const ACTION_TARGETS: Record<EditorialAction, ActionTarget> = {
  submit: "entity",
  resubmit: "workflowInstance",
  publish: "entity",
  publishApproved: "entity",
  restore: "entity",
  approve: "workflowInstance",
  reject: "workflowInstance",
  return: "workflowInstance",
};

export interface EditorialEntity {
  /** The API's `entityType` value — also the collection name, and also the
   *  `resourceType` its permissions are declared against. */
  entityType: string;
  /** The controller this type's own actions are mounted on. */
  apiPath: string;
  /** Permissions the screen checks before drawing anything, so it never
   *  offers a control the API would refuse. */
  readPermission: string;
  updatePermission: string;
  publishPermission: string;
}

/**
 * The types with an editorial screen today.
 *
 * Four so far. The rest are registered here as each is built — one line, no
 * new route, no new handler. A type absent from this list is refused by the
 * route rather than forwarded, which is what makes the absence safe rather
 * than merely incomplete.
 *
 * `articles` is the first COLLECTION on the list; the other three are
 * singleton pages. Nothing here had to change for that: every path this
 * registry builds already takes a record id, because a singleton page is a
 * collection the product happens to keep one row in.
 */
export const EDITORIAL_ENTITIES: readonly EditorialEntity[] = [
  {
    entityType: "presidentMessagePage",
    apiPath: "/president-message-page",
    readPermission: "presidentMessagePage:Read",
    updatePermission: "presidentMessagePage:Update",
    publishPermission: "presidentMessagePage:Publish",
  },
  {
    entityType: "visionMissionPage",
    apiPath: "/vision-mission-page",
    readPermission: "visionMissionPage:Read",
    updatePermission: "visionMissionPage:Update",
    publishPermission: "visionMissionPage:Publish",
  },
  {
    entityType: "strategicPlansPage",
    apiPath: "/strategic-plans-page",
    readPermission: "strategicPlansPage:Read",
    updatePermission: "strategicPlansPage:Update",
    publishPermission: "strategicPlansPage:Publish",
  },
  {
    entityType: "aboutFederationPage",
    apiPath: "/about-federation-page",
    readPermission: "aboutFederationPage:Read",
    updatePermission: "aboutFederationPage:Update",
    publishPermission: "aboutFederationPage:Publish",
  },
  {
    entityType: "articles",
    apiPath: "/articles",
    readPermission: "articles:Read",
    updatePermission: "articles:Update",
    publishPermission: "articles:Publish",
  },
  {
    entityType: "ageCategorySets",
    apiPath: "/age-category-sets",
    readPermission: "ageCategorySets:Read",
    updatePermission: "ageCategorySets:Update",
    publishPermission: "ageCategorySets:Publish",
  },
  {
    entityType: "disciplines",
    apiPath: "/disciplines",
    readPermission: "disciplines:Read",
    updatePermission: "disciplines:Update",
    publishPermission: "disciplines:Publish",
  },
  {
    entityType: "athleticsPage",
    apiPath: "/athletics-page",
    readPermission: "athleticsPage:Read",
    updatePermission: "athleticsPage:Update",
    publishPermission: "athleticsPage:Publish",
  },
];

/**
 * Whether an action is taken on the workflow instance rather than the record.
 *
 * Exported because the browser needs the same answer the route handler needs:
 * the panel has to send the instance id for a review decision and the record
 * id for everything else. It held its own copy of this list until the two were
 * one edit away from disagreeing — and disagreeing means a 404 at best, and a
 * decision recorded against someone else's record at worst.
 *
 * This module stays importable from a client component because it imports
 * nothing itself. Keep it that way.
 */
export const isInstanceAction = (action: EditorialAction): boolean => {
  return ACTION_TARGETS[action] === "workflowInstance";
};

export const findEditorialEntity = (entityType: string): EditorialEntity | undefined => {
  return EDITORIAL_ENTITIES.find((entity) => entity.entityType === entityType);
};

export const isEditorialAction = (action: string): action is EditorialAction => {
  return (EDITORIAL_ACTIONS as readonly string[]).includes(action);
};

/**
 * The upstream path for one action on one record.
 *
 * `id` is the entity's id for an action on the record, and the workflow
 * instance's id for a review decision — the caller holds both and passes the
 * one this action needs, which is why the target is declared here rather
 * than guessed from the action's name at the call site.
 */
/** Upstream path segments where the action name is not the segment. */
const ACTION_SEGMENTS: Partial<Record<EditorialAction, string>> = {
  // The API mounts it at `publish-approved`. Spelled once, here, rather than
  // assembled at each call site from a name that only mostly matches.
  publishApproved: "publish-approved",
};

export const editorialActionPath = (entity: EditorialEntity, action: EditorialAction, id: string): string => {
  const segment = ACTION_SEGMENTS[action] ?? action;
  return ACTION_TARGETS[action] === "workflowInstance"
    ? `/workflow-instances/${id}/${segment}`
    : `${entity.apiPath}/${id}/${segment}`;
};

/** Where a draft is saved. Not an action: it is a `PATCH` on the record
 *  itself, with a body of content rather than a decision. */
export const editorialSavePath = (entity: EditorialEntity, id: string): string => {
  return `${entity.apiPath}/${id}`;
};

/**
 * Where the status panel reads from.
 *
 * A read, not an action, and it goes through the registry for the same
 * reason the writes do: without it `/api/admin/editorial/users/<id>/state`
 * would let the URL choose which upstream record is disclosed.
 */
export const editorialStatePath = (entity: EditorialEntity, id: string): string => {
  return `${entity.apiPath}/${id}/editorial-state`;
};

/**
 * One page of a record's version history.
 *
 * Upstream this is a generic route with the record in its query string —
 * `GET /revisions?entityType=…&entityId=…` — not a sub-resource of the entity.
 * The registry lookup is what keeps that from becoming a hole: the browser
 * asks for a record by a path segment this application resolves, and only the
 * resolved `entityType` is ever put into the query.
 */
export const editorialRevisionsPath = (
  entity: EditorialEntity,
  id: string,
  page: number,
  limit: number,
): string => {
  const query = new URLSearchParams({
    entityType: entity.entityType,
    entityId: id,
    page: String(page),
    limit: String(limit),
  });
  return `/revisions?${query.toString()}`;
};

/** One version's content. The record is not in the path upstream, so the
 *  service checks the revision belongs to the caller's entity type itself. */
export const editorialRevisionPath = (revisionId: string): string => {
  return `/revisions/${revisionId}`;
};
