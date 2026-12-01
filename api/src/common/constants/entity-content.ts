import type { PublicationEntityType } from './workflow-entity-types.js';

/**
 * What each workflow-governed entity type's content is, per type, in one
 * file.
 *
 * Two questions are answered here because they are answered together: when a
 * page module is built, both of its rows are written in the same edit. Split
 * across two files, the second is the one that gets forgotten — and a
 * forgotten `REVISION_READ_FIELDS` row shows an editor an empty version,
 * while a forgotten `PUBLISH_REQUIREMENTS` row publishes a page with a hole
 * in it.
 *
 * Neither list belongs inside `PublishingService` or `RevisionsService`.
 * Those are generic by design — they take an `entityType` and know nothing
 * about any page. A rule about one page living inside them would mean the
 * next eleven pages each edit the shared service instead of adding a line
 * here.
 */

/**
 * Fields that must carry a value before an entity may be published.
 *
 * The `[[pending-content]]` marker covers missing *text*: it is a string, so
 * it can sit in the field it is standing in for. A missing image cannot be
 * marked that way — `featuredImageId` is either an ObjectId or null, and
 * null is indistinguishable from "deliberately no portrait" without this
 * list saying which pages require one (ADR-0069 D5, owner decision
 * 2026-09-12).
 *
 * Only names that also appear in `REVISION_READ_FIELDS` for the same type
 * are meaningful; `entity-content.spec.ts` enforces that.
 */
export const PUBLISH_REQUIREMENTS: Record<PublicationEntityType, readonly string[]> = {
  // Nothing beyond what the schema already requires. A headline, a body and a
  // byline cannot be absent, and an article with no cover picture is an
  // ordinary article rather than an incomplete one.
  articles: [],
  staticPages: [],
  externalMediaCoverage: [],
  governanceDocuments: [],
  strategicPlansPage: [],
  visionMissionPage: [],
  aboutFederationPage: [],
  // The president's portrait carries the hero composition (ADR-0069 D8).
  // Published without it, the page's whole top third is an empty frame.
  presidentMessagePage: ['featuredImageId'],
  organizationalStructure: [],
  committees: [],
  documents: [],
  publicEvents: [],
  // The banner carries the hero composition of the public season page, the
  // same reasoning `presidentMessagePage.featuredImageId` carries above:
  // published without it, the page's top section is an empty frame rather
  // than an ordinary season with no banner. `logoId`, `tagline` and the rest
  // stay optional — their absence changes the page's density, not its
  // structure.
  seasons: ['bannerId'],
  // A set with no rows publishes an empty section; the public page hides the
  // section rather than draw one with nothing in it, so publishing it is never
  // what the editor meant.
  ageCategorySets: ['categories'],
  // Nothing beyond what the schema requires: a discipline with no cover or no
  // competitions yet is a short page, not a broken one.
  disciplines: [],
  // The hero and the "what is athletics" block carry the page's top half;
  // published without either, the page opens on an empty frame. The steps,
  // the FAQ and the SEO fields change its length, not its structure.
  athleticsPage: ['hero', 'whatIs'],
};

/**
 * The fields of a stored revision that a dashboard reader may see.
 *
 * An allowlist, not a denylist, and applied when the revision is *read* —
 * not only when it was written. `RevisionsService` strips bookkeeping at
 * write time, but a snapshot is immutable: a row frozen in June carries
 * whatever June's rules let through, including fields the schema has since
 * dropped (`presidentMessagePage.goals`, removed by ADR-0069 D2). Filtering
 * at read time is the only filter that applies to rows already in the
 * database.
 *
 * A type with no entries returns no content rather than all of it. Four of
 * the twelve have no module yet; when one is built, its row is written here
 * with the rest of the module, and until then an empty version is a visible
 * gap rather than a silent leak.
 */
export const REVISION_READ_FIELDS: Record<PublicationEntityType, readonly string[]> = {
  // `publicationState`, `archived` and `publishDate` are deliberately absent:
  // they describe where the article stands now, not what a past version said,
  // and a restore that wrote them back would move the record's state by
  // reading its history.
  articles: ['title', 'slug', 'category', 'coverMediaId', 'body', 'authorDisplayName', 'seo'],
  staticPages: [],
  externalMediaCoverage: [],
  governanceDocuments: ['title', 'description', 'type', 'fileId', 'documentVersion'],
  strategicPlansPage: [
    'heroImageId',
    'heroTitle',
    'heroSubtitle',
    'federationId',
    'introHeading',
    'introText',
    'introImageId',
    'phasesTitle',
    'phases',
    'pillarsTitle',
    'pillarsText',
    'pillars',
    'objectivesTitle',
    'objectivesImageId',
    'objectives',
    'metricsTitle',
    'metricsImageId',
    'metrics',
    'executionTitle',
    'executionText',
    'executionSteps',
    'ctaTitle',
    'ctaText',
    'ctaImageId',
    'seo',
  ],
  visionMissionPage: [
    'heroImageId',
    'visionImageId',
    'missionImageId',
    'valuesImageId',
    'ctaImageId',
    'heroTitle',
    'heroSubtitle',
    'federationId',
    'visionTitle',
    'visionText',
    'missionTitle',
    'missionText',
    'goalsTitle',
    'strategicGoals',
    'coreValues',
    'seo',
  ],
  // The ten sections of the composed page, plus which of them are switched
  // off — that is content: it is part of what a version of this page *was*,
  // and a reader comparing two versions needs to see that a section was
  // hidden in one of them.
  //
  // `isActive` is deliberately absent, and not merely unlisted: the schema
  // keeps it out of a snapshot altogether, so whether the page was being
  // served is not part of any version's content. See its note there.
  aboutFederationPage: [
    'hiddenSections',
    'hero',
    'facts',
    'story',
    'timeline',
    'achievements',
    'pioneers',
    'leadership',
    'governance',
    'ecosystem',
    'cta',
    'seo',
  ],
  // `federationAppointmentId` is deliberately absent: it is the canonical
  // identity link, not editable and not read by any screen. Restoring a
  // version reads the stored snapshot directly, never this projection, so
  // leaving it out costs a restore nothing.
  presidentMessagePage: [
    'heroImageId',
    'heroTitle',
    'heroSubtitle',
    'featuredImageId',
    'pullQuote',
    'messageBody',
    'valuesTitle',
    'values',
    'signatoryName',
    'signatoryTitle',
    'seo',
  ],
  organizationalStructure: ['title', 'parentNodeId', 'displayOrder', 'nodeType', 'federationAppointmentId'],
  committees: ['name', 'description', 'displayOrder', 'isActive', 'committeeType', 'committeeGroup'],
  documents: ['file', 'documentType', 'ownerType', 'ownerId', 'effectiveDate', 'expiryDate'],
  publicEvents: [],
  // `publicationState`, `publishDate`, `publishedBy`, `isCurrent` and
  // `isVisible` are deliberately absent: they describe where the season
  // stands now, the same reasoning `articles` gives above for
  // `publicationState`/`archived`/`publishDate`.
  seasons: [
    'name',
    'shortName',
    'slug',
    'tagline',
    'logoId',
    'bannerId',
    'shareImageId',
    'about',
    'closingSummary',
    'startDate',
    'endDate',
    'phases',
    'keyDates',
    'calendarDocumentId',
    'documentIds',
    'seo',
  ],
  // `publicationState`, `publishDate` and `publishedBy` are deliberately
  // absent, for the reason `seasons` gives above.
  ageCategorySets: ['seasonId', 'basis', 'referenceDate', 'categories'],
  // The operational switches (`isVisible`, `isAvailableInClubs`,
  // `displayOrder`, `hiddenCompetitionIds`) are deliberately absent: they are
  // `select: false` and never frozen into a version. `publicationState`,
  // `publishDate` and `publishedBy` are absent for the reason `seasons` gives.
  disciplines: ['name', 'slug', 'coverImage', 'description', 'about', 'isInternationallyCertified', 'iconKey', 'seo', 'competitions'],
  // `sectionOrder` and `hiddenSections` are content here, as `hiddenSections`
  // is on the About page: a reader comparing two versions needs to see that a
  // section was hidden or moved. `isActive` is absent for the About page's
  // reason: the schema keeps it out of every snapshot.
  athleticsPage: ['hero', 'whatIs', 'startSteps', 'faq', 'sectionOrder', 'hiddenSections', 'seo'],
};

/**
 * The snapshot reduced to the fields the type's allowlist names.
 *
 * Absent fields stay absent — a version saved before a field existed reads
 * back without it rather than with a null that looks like a deliberate
 * clearing.
 */
export const projectRevisionContent = (
  entityType: PublicationEntityType,
  snapshot: Record<string, unknown>,
): Record<string, unknown> => {
  const allowed = REVISION_READ_FIELDS[entityType];
  return Object.fromEntries(allowed.filter((field) => field in snapshot).map((field) => [field, snapshot[field]]));
};
