import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import type { HydratedDocument } from 'mongoose';
import { BaseSchema } from '../../../../common/schemas/base.schema.js';
import { LocalizedText, LocalizedTextSchema } from '../../../../common/schemas/localized-text.schema.js';
import { PageSeo, PageSeoSchema } from '../../../../common/schemas/page-seo.schema.js';
import { PUBLICATION_STATES } from '../../../../common/constants/publication-states.js';
import type { PublicationState } from '../../../../common/constants/publication-states.js';

export type AthleticsPageDocument = HydratedDocument<AthleticsPage>;

/** The page's sections below the hero, by their anchor on the site. The hero
 *  is not one of them: it cannot be hidden or moved (plan Task 8). */
export const ATHLETICS_SECTION_KEYS = ['whatIs', 'disciplines', 'ages', 'start', 'clubs', 'faq'] as const;
export type AthleticsSectionKey = (typeof ATHLETICS_SECTION_KEYS)[number];

/** The federation's founding year (plan §2 item 6), editable later. */
export const DEFAULT_FOUNDING_YEAR = 1974;

/** "Nearest club" is built now and stays switched off until the clubs phase
 *  (owner decision 2, plan §2): no empty section for visitors. */
export const DEFAULT_HIDDEN_SECTIONS: readonly AthleticsSectionKey[] = ['clubs'];

/** How many steps "how to start" has: three, fixed by the design. */
export const START_STEP_COUNT = 3;

@Schema({ _id: false })
export class AthleticsHero {
  @Prop({ type: LocalizedTextSchema, required: true })
  title: LocalizedText;

  @Prop({ type: LocalizedTextSchema, required: true })
  description: LocalizedText;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'MediaAsset', default: null })
  imageId: Types.ObjectId | null;
}

export const AthleticsHeroSchema = SchemaFactory.createForClass(AthleticsHero);

@Schema({ _id: false })
export class AthleticsWhatIs {
  @Prop({ type: LocalizedTextSchema, required: true })
  title: LocalizedText;

  @Prop({ type: LocalizedTextSchema, required: true })
  body: LocalizedText;

  /** Printed under the text (owner decision 5) — a layout concern only. */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'MediaAsset', default: null })
  imageId: Types.ObjectId | null;

  @Prop({ type: Number, default: DEFAULT_FOUNDING_YEAR })
  foundingYear: number;
}

export const AthleticsWhatIsSchema = SchemaFactory.createForClass(AthleticsWhatIs);

@Schema({ _id: false })
export class AthleticsStartStep {
  @Prop({ type: LocalizedTextSchema, required: true })
  title: LocalizedText;

  @Prop({ type: LocalizedTextSchema, required: true })
  body: LocalizedText;
}

export const AthleticsStartStepSchema = SchemaFactory.createForClass(AthleticsStartStep);

/** One question. Keeps a stable `_id` across saves (the About page's list
 *  rule), so the editor's open row survives a save. */
@Schema()
export class AthleticsFaqItem {
  @Prop({ type: LocalizedTextSchema, required: true })
  question: LocalizedText;

  @Prop({ type: LocalizedTextSchema, required: true })
  answer: LocalizedText;
}

export const AthleticsFaqItemSchema = SchemaFactory.createForClass(AthleticsFaqItem);

/**
 * Implements: `athleticsPage` collection, Domain 3 — Athletics (Phase 1,
 * Task 8). The `/athletics` page. One row: the first draft save creates it,
 * every later save edits it.
 *
 * Workflow-governed (List A + List B), as the About page: saved as a draft,
 * published through `PublishingService`, and read by the site through
 * `publications → revisions.snapshotData`, never this row.
 *
 * Section headings are not stored: they are fixed in the site's messages
 * (owner decision 7). This row holds only content.
 *
 * `sectionOrder` and `hiddenSections` are content, as `hiddenSections` is on
 * the About page: they are part of what a version of the page *was*, so they
 * are frozen with it and published with it.
 */
@Schema({ collection: 'athleticsPage', timestamps: true })
export class AthleticsPage extends BaseSchema {
  /**
   * Whether the finished page is served at all. `false` shows visitors the
   * "in preparation" screen. Operational: changed outside the review cycle,
   * under Publish, at once.
   *
   * `select: false` for the About page's reason: a snapshot freezes what a
   * plain `.lean()` read returns and a restore writes the snapshot back, so an
   * ordinary field would let restoring old wording also restore an old
   * live/offline state. Readers that need it ask by name.
   */
  @Prop({ type: Boolean, default: false, select: false })
  isActive: boolean;

  @Prop({ type: AthleticsHeroSchema, default: null })
  hero: AthleticsHero | null;

  @Prop({ type: AthleticsWhatIsSchema, default: null })
  whatIs: AthleticsWhatIs | null;

  /** Exactly `START_STEP_COUNT` when set (enforced on save). */
  @Prop({ type: [AthleticsStartStepSchema], default: [] })
  startSteps: AthleticsStartStep[];

  @Prop({ type: [AthleticsFaqItemSchema], default: [] })
  faq: AthleticsFaqItem[];

  /** Every key once, in printed order. */
  @Prop({ type: [String], enum: ATHLETICS_SECTION_KEYS, default: () => [...ATHLETICS_SECTION_KEYS] })
  sectionOrder: AthleticsSectionKey[];

  @Prop({ type: [String], enum: ATHLETICS_SECTION_KEYS, default: () => [...DEFAULT_HIDDEN_SECTIONS] })
  hiddenSections: AthleticsSectionKey[];

  /** The share image is `seo.ogImageId` only (owner decision 4). */
  @Prop({ type: PageSeoSchema, default: () => ({}) })
  seo: PageSeo;

  /** Denormalized ← `publications` (ADR-0020). */
  @Prop({ type: String, enum: PUBLICATION_STATES, required: true, default: 'Draft' })
  publicationState: PublicationState;

  @Prop({ type: Date, default: null })
  publishDate: Date | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null })
  publishedBy: Types.ObjectId | null;
}

export const AthleticsPageSchema = SchemaFactory.createForClass(AthleticsPage);
