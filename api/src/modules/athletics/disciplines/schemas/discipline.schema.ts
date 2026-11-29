import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import type { HydratedDocument } from 'mongoose';
import { BaseSchema } from '../../../../common/schemas/base.schema.js';
import { LocalizedText, LocalizedTextSchema } from '../../../../common/schemas/localized-text.schema.js';
import { PageSeo, PageSeoSchema } from '../../../../common/schemas/page-seo.schema.js';
import { PUBLICATION_STATES } from '../../../../common/constants/publication-states.js';
import type { PublicationState } from '../../../../common/constants/publication-states.js';

export type DisciplineDocument = HydratedDocument<Discipline>;

/** How a competition's result is measured (plan decision P4: the form's
 *  three values; the list's separate "distance" and "height" are one here). */
export const COMPETITION_MEASUREMENTS = ['Time', 'DistanceHeight', 'Points'] as const;
export type CompetitionMeasurement = (typeof COMPETITION_MEASUREMENTS)[number];

export const COMPETITION_GENDERS = ['Men', 'Women', 'Mixed'] as const;
export type CompetitionGender = (typeof COMPETITION_GENDERS)[number];

/** World Athletics (`World`) or the UAE national record (`National`). */
export const RECORD_SCOPES = ['World', 'National'] as const;
export type RecordScope = (typeof RECORD_SCOPES)[number];

/**
 * One record held in a competition (owner decision 3, 2026-11-29: the record
 * fields live in the competition form). At most one per `(scope, gender)`,
 * enforced on save. `mark` is text as printed ("9.58", "2:00:35"), never a
 * number: its unit and format depend on the measurement.
 */
@Schema({ _id: false })
export class CompetitionRecord {
  @Prop({ type: String, enum: RECORD_SCOPES, required: true })
  scope: RecordScope;

  @Prop({ type: String, enum: COMPETITION_GENDERS, required: true })
  gender: CompetitionGender;

  @Prop({ type: String, required: true })
  mark: string;

  @Prop({ type: LocalizedTextSchema, required: true })
  athleteName: LocalizedText;

  @Prop({ type: LocalizedTextSchema, default: null })
  place: LocalizedText | null;

  /** 'YYYY-MM-DD'. */
  @Prop({ type: String, default: null })
  date: string | null;

  @Prop({ type: String, default: null })
  sourceUrl: string | null;
}

export const CompetitionRecordSchema = SchemaFactory.createForClass(CompetitionRecord);

/**
 * One competition (event) of the discipline, e.g. 100 m.
 *
 * Embedded with a stable `_id` (plan §2, implementation choices): a
 * discipline is one unit of publication, and later results will point at
 * `{ disciplineId, competitionId }`. `slug` is unique within the discipline
 * (enforced by the write itself) and is the competition's anchor on the site.
 *
 * `minAgeCategoryCode` names the youngest age category by code (`U16`), not by
 * id, so it survives each new season's copy of the categories.
 */
@Schema()
export class Competition {
  @Prop({ type: String, required: true })
  slug: string;

  @Prop({ type: LocalizedTextSchema, required: true })
  name: LocalizedText;

  @Prop({ type: String, enum: COMPETITION_MEASUREMENTS, required: true })
  measurement: CompetitionMeasurement;

  @Prop({ type: [String], enum: COMPETITION_GENDERS, required: true })
  genders: CompetitionGender[];

  @Prop({ type: String, default: null })
  minAgeCategoryCode: string | null;

  @Prop({ type: LocalizedTextSchema, default: null })
  description: LocalizedText | null;

  /** The rules, one entry per point, in printed order. */
  @Prop({ type: [LocalizedTextSchema], default: [] })
  rules: LocalizedText[];

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'MediaAsset', default: null })
  imageId: Types.ObjectId | null;

  @Prop({ type: [CompetitionRecordSchema], default: [] })
  records: CompetitionRecord[];
}

export const CompetitionSchema = SchemaFactory.createForClass(Competition);

/** Implements: disciplines collection, Domain 3 (FigJam node `289:4472`,
 *  re-read fresh 2026-09-03; extended in Phase 1 Task 5). Each discipline
 *  is its own browsable category page (Track/Jumps/Throws/Combined/
 *  RoadRunning/RaceWalking/CrossCountry), per World Athletics' official
 *  7-category classification. `slug` and `iconKey` are plain `String` on
 *  the live board — not bilingual, unlike `name`/`description`.
 *
 *  Workflow-governed since Task 5 (List A + List B): content is saved as a
 *  draft and published through `PublishingService`; the public site reads
 *  `publications → revisions.snapshotData`, never this row.
 *
 *  ── Operational fields are `select: false` ────────────────────────────────
 *
 *  `isVisible`, `isAvailableInClubs`, `displayOrder` and
 *  `hiddenCompetitionIds` take effect at once under the Publish grant, with no
 *  review (the `isActive` pattern, ADR-0102). `RevisionsService.snapshotOf`
 *  freezes what a plain `.lean()` read returns and `PublishingService.restore`
 *  writes a snapshot straight back over the row; excluding these from default
 *  reads is what keeps a restore of last month's wording from also restoring
 *  last month's visibility. Readers that need them ask by name
 *  (`DISCIPLINE_OPERATIONAL_FIELDS`).
 *
 *  Rows written before Task 5 lack all of the new fields. Every default below
 *  is what such a row means — a visible, available Draft — and the readers
 *  compare with `!== false` rather than `=== true` for the same reason. */
@Schema({ collection: 'disciplines', timestamps: true })
export class Discipline extends BaseSchema {
  @Prop({ type: LocalizedTextSchema, required: true })
  name: LocalizedText;

  @Prop({ required: true })
  slug: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'MediaAsset', default: null })
  coverImage: Types.ObjectId | null;

  /** The short line on the discipline card: at most 180 characters per
   *  language, enforced on save. */
  @Prop({ type: LocalizedTextSchema, required: true })
  description: LocalizedText;

  /** The longer introduction printed above the competitions (owner decision
   *  5, 2026-11-29). */
  @Prop({ type: LocalizedTextSchema, default: null })
  about: LocalizedText | null;

  @Prop({ type: Boolean, default: false })
  isInternationallyCertified: boolean;

  @Prop({ required: true })
  iconKey: string;

  /** The share image is `seo.ogImageId` and nothing else (owner decision 4,
   *  2026-11-29). */
  @Prop({ type: PageSeoSchema, default: () => ({}) })
  seo: PageSeo;

  /** Printed order = array order. */
  @Prop({ type: [CompetitionSchema], default: [] })
  competitions: Competition[];

  /** Denormalized ← `publications` (ADR-0020). Not `required`: rows written
   *  before Task 5 have none, and the default reads them as a Draft. */
  @Prop({ type: String, enum: PUBLICATION_STATES, default: 'Draft' })
  publicationState: PublicationState;

  /** Set by `PublishingService.markLive` from the publication row. */
  @Prop({ type: Date, default: null })
  publishDate: Date | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null })
  publishedBy: Types.ObjectId | null;

  /** Shown on the site at all (owner decision 1). Operational. */
  @Prop({ type: Boolean, default: true, select: false })
  isVisible: boolean;

  /** Practised in the country's clubs today. `false` shows the "not
   *  currently available" badge; it never hides the discipline (owner
   *  decision 1). Operational. */
  @Prop({ type: Boolean, default: true, select: false })
  isAvailableInClubs: boolean;

  /** Position in the public list, 1-based; `null` sorts last. Operational. */
  @Prop({ type: Number, default: null, select: false })
  displayOrder: number | null;

  /** Competitions taken off the site without touching the published content.
   *  Ids of `competitions[]` subdocuments, not a collection. Operational. */
  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [], select: false })
  hiddenCompetitionIds: Types.ObjectId[];
}

export const DisciplineSchema = SchemaFactory.createForClass(Discipline);
// Partial (not a plain `unique: true` @Prop) so a soft-deleted discipline's
// slug doesn't permanently block a corrected re-creation
// (schema-audit-2026-09-04.md §9.2, P1 finding).
DisciplineSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });

/** The operational fields, asked for by name (see the class note). */
export const DISCIPLINE_OPERATIONAL_FIELDS = '+isVisible +isAvailableInClubs +displayOrder +hiddenCompetitionIds';
