import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import type { HydratedDocument } from 'mongoose';
import { BaseSchema } from '../../../../common/schemas/base.schema.js';
import { LocalizedText, LocalizedTextSchema } from '../../../../common/schemas/localized-text.schema.js';
import { PUBLICATION_STATES } from '../../../../common/constants/publication-states.js';
import type { PublicationState } from '../../../../common/constants/publication-states.js';
import type { AgeBasis } from '../age-category-rules.js';

export type AgeCategorySetDocument = HydratedDocument<AgeCategorySet>;

/** How a season's categories are measured. Mirrors `AgeBasis` in the shared
 *  rules: completed age on a reference date, or an explicit birth-date window. */
export const AGE_BASES = ['AgeAtDate', 'BirthDateRange'] as const satisfies readonly AgeBasis[];

/**
 * One category of a season, e.g. U16.
 *
 * Embedded, with a stable `_id`: a season holds a handful of rows that are
 * always read, validated and published together (the overlap check needs all
 * of them at once). Competitions point at a category by `code`, not by this
 * id, so the reference survives a new season's copy (plan §2, implementation
 * choices).
 *
 * `minAge`/`maxAge` are completed ages, inclusive, at the set's reference
 * date, and are read under `AgeAtDate`. `bornFrom`/`bornTo` are inclusive
 * 'YYYY-MM-DD' dates, read under `BirthDateRange`. Null means open-ended.
 */
@Schema()
export class AgeCategorySetRow {
  @Prop({ type: LocalizedTextSchema, required: true })
  name: LocalizedText;

  @Prop({ type: String, required: true, trim: true })
  code: string;

  @Prop({ type: Number, default: null })
  minAge: number | null;

  @Prop({ type: Number, default: null })
  maxAge: number | null;

  @Prop({ type: String, default: null })
  bornFrom: string | null;

  @Prop({ type: String, default: null })
  bornTo: string | null;
}

export const AgeCategorySetRowSchema = SchemaFactory.createForClass(AgeCategorySetRow);

/**
 * Implements: `ageCategorySets` collection, Domain 3 — Athletics (Phase 1,
 * Task 3). One document per season.
 *
 * Workflow-governed (List A + List B): saved as a draft, published through
 * `PublishingService`, and read by the public site through
 * `publications → revisions.snapshotData`, never this row.
 *
 * Lives beside the legacy `ageCategories` collection rather than replacing
 * it: `clubTeams` and the national-team history still reference that one
 * (documented debt, settled in the clubs phase).
 */
@Schema({ collection: 'ageCategorySets', timestamps: true })
export class AgeCategorySet extends BaseSchema {
  /** The season these categories apply to. One live set per season. */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Season', required: true })
  seasonId: Types.ObjectId;

  @Prop({ type: String, enum: AGE_BASES, required: true, default: 'AgeAtDate' })
  basis: AgeBasis;

  /** 'YYYY-MM-DD'. Required under `AgeAtDate` (enforced on save), unused
   *  under `BirthDateRange`. */
  @Prop({ type: String, default: null })
  referenceDate: string | null;

  /** The printed order is the array order. */
  @Prop({ type: [AgeCategorySetRowSchema], default: [] })
  categories: AgeCategorySetRow[];

  /** Denormalized ← `publications` (ADR-0020). */
  @Prop({ type: String, enum: PUBLICATION_STATES, required: true, default: 'Draft' })
  publicationState: PublicationState;

  /** Set by `PublishingService.markLive` from the publication row. */
  @Prop({ type: Date, default: null })
  publishDate: Date | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null })
  publishedBy: Types.ObjectId | null;
}

export const AgeCategorySetSchema = SchemaFactory.createForClass(AgeCategorySet);

// One live set per season. Partial on `archivedAt: null` so an archived set
// does not block a fresh one; bringing the archived one back then collides,
// and `unarchive` answers that as a conflict.
AgeCategorySetSchema.index({ seasonId: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });
