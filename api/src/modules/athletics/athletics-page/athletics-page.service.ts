import { Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { UpdateQuery } from 'mongoose';
import { AthleticsPageRepository } from './athletics-page.repository.js';
import { ATHLETICS_SECTION_KEYS, DEFAULT_FOUNDING_YEAR } from './schemas/athletics-page.schema.js';
import type { AthleticsPageDocument, AthleticsSectionKey } from './schemas/athletics-page.schema.js';
import { UpdateAthleticsPageDto } from './dto/update-athletics-page.dto.js';
import { PublicationsService } from '../../workflow/publications/publications.service.js';
import { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import { MediaAssetsService } from '../../media-center/media-assets/media-assets.service.js';
import { toPageSeo } from '../../../common/dto/page-seo.dto.js';
import type { PublicImageDto } from '../../../common/dto/public-page.dto.js';
import type { LocalizedText } from '../../../common/schemas/localized-text.schema.js';

const ENTITY_TYPE = 'athleticsPage' as const;

/** What `GET /athletics-page/public` answers while the page is switched on
 *  and published. A hidden section's content is left out entirely. */
export interface AthleticsPagePublic {
  isActive: true;
  publishedAt: string;
  /** Every section key, in printed order, hidden ones included. */
  sectionOrder: AthleticsSectionKey[];
  hiddenSections: AthleticsSectionKey[];
  hero: { title: LocalizedText; description: LocalizedText; image: PublicImageDto | null } | null;
  whatIs?: { title: LocalizedText; body: LocalizedText; image: PublicImageDto | null; foundingYear: number } | null;
  startSteps?: { title: LocalizedText; body: LocalizedText }[];
  faq?: { id: string; question: LocalizedText; answer: LocalizedText }[];
  seo: { metaTitle: LocalizedText | null; metaDescription: LocalizedText | null; ogImage: PublicImageDto | null };
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const text = (value: unknown): LocalizedText => {
  const source = asRecord(value);
  return { en: String(source.en ?? ''), ar: String(source.ar ?? '') };
};

const textOrNull = (value: unknown): LocalizedText | null => (value ? text(value) : null);

const ref = (id: string | null | undefined): Types.ObjectId | null => (id ? new Types.ObjectId(id) : null);

const lt = (value: LocalizedText): LocalizedText => ({ en: value.en, ar: value.ar });

const sectionKeys = (value: unknown): AthleticsSectionKey[] =>
  asArray(value).filter((key): key is AthleticsSectionKey =>
    (ATHLETICS_SECTION_KEYS as readonly string[]).includes(String(key)),
  );

/**
 * Implements: `athleticsPage` collection, Domain 3 — Athletics (Phase 1,
 * Task 8).
 *
 * Workflow-governed, as the About page: the draft is saved here and published
 * through `PublishingService`; `isActive` is the one thing that does not go
 * that way — see `setActive`.
 */
@Injectable()
export class AthleticsPageService {
  constructor(
    private readonly repository: AthleticsPageRepository,
    private readonly publicationsService: PublicationsService,
    private readonly revisionsService: RevisionsService,
    private readonly mediaAssetsService: MediaAssetsService,
  ) {}

  /** The draft as the dashboard edits it, with the switch; `null` before the
   *  first save. */
  async getDraft(): Promise<AthleticsPageDocument | null> {
    return this.repository.findOneWithActivation();
  }

  /** The one row's id, or `null` before the first save — what the controller
   *  asks `assertCanEdit` about. */
  async draftId(): Promise<Types.ObjectId | null> {
    const row = await this.repository.findOne();
    return row ? (row._id as Types.ObjectId) : null;
  }

  /**
   * Saves the draft, creating the row on the first save. Never changes
   * `publicationState` or `isActive`, and never moves anything to the site.
   *
   * A section left out of the body is untouched; a section sent replaces the
   * stored one. FAQ items keep their id when the stored list holds it.
   * Every image is checked before anything is written.
   */
  async saveDraft(dto: UpdateAthleticsPageDto, updatedBy: Types.ObjectId): Promise<AthleticsPageDocument> {
    const [, current] = await Promise.all([
      this.assertUsableImages([dto.hero?.imageId, dto.whatIs?.imageId, dto.seo?.ogImageId]),
      this.repository.findOne(),
    ]);

    const set: Record<string, unknown> = { updatedBy };
    if (dto.hero !== undefined) {
      set.hero = { title: lt(dto.hero.title), description: lt(dto.hero.description), imageId: ref(dto.hero.imageId) };
    }
    if (dto.whatIs !== undefined) {
      set.whatIs = {
        title: lt(dto.whatIs.title),
        body: lt(dto.whatIs.body),
        imageId: ref(dto.whatIs.imageId),
        foundingYear: dto.whatIs.foundingYear ?? current?.whatIs?.foundingYear ?? DEFAULT_FOUNDING_YEAR,
      };
    }
    if (dto.startSteps !== undefined) {
      set.startSteps = dto.startSteps.map((step) => ({ title: lt(step.title), body: lt(step.body) }));
    }
    if (dto.faq !== undefined) {
      const known = new Set((current?.faq ?? []).map((item) => String(asRecord(item)._id)));
      set.faq = dto.faq.map((item) => ({
        _id: item._id && known.has(item._id) ? new Types.ObjectId(item._id) : new Types.ObjectId(),
        question: lt(item.question),
        answer: lt(item.answer),
      }));
    }
    if (dto.sectionOrder !== undefined) set.sectionOrder = dto.sectionOrder;
    if (dto.hiddenSections !== undefined) set.hiddenSections = dto.hiddenSections;
    if (dto.seo !== undefined) {
      set.seo = dto.seo ? toPageSeo(dto.seo) : { metaTitle: null, metaDescription: null, ogImageId: null };
    }

    return this.repository.upsertDraft({
      $set: set,
      $setOnInsert: { createdBy: updatedBy },
    } as UpdateQuery<AthleticsPageDocument>);
  }

  /**
   * Switches the finished page on or off for visitors, at once — outside the
   * review cycle, under Publish (ADR-0102, the About page's `setActive`).
   * Writes nothing but the switch and who threw it. The answer carries `_id`
   * for the audit log.
   *
   * @throws NotFoundException before the first save: a switch with no page
   *   behind it would serve an empty page.
   */
  async setActive(id: string, isActive: boolean, updatedBy: Types.ObjectId): Promise<AthleticsPageDocument> {
    const updated = await this.repository.setActive(id, { $set: { isActive, updatedBy } } as UpdateQuery<AthleticsPageDocument>);
    if (!updated) {
      throw new NotFoundException('Athletics page not found.');
    }
    return updated;
  }

  /**
   * The page at `/athletics`.
   *
   * - `{ isActive: false }` and nothing else while the page is switched off,
   *   or before it was ever saved: no content leaks through a page that is
   *   not served.
   * - `null` while it is switched on but nothing was ever published — the
   *   About page's answer for "nothing Live".
   * - Otherwise the newest Live snapshot. `isActive` is read from the row
   *   (never frozen into a version); everything else, `sectionOrder` and
   *   `hiddenSections` included, from the version the federation published.
   */
  async getPublic(): Promise<AthleticsPagePublic | { isActive: false } | null> {
    const row = await this.repository.findOneWithActivation();
    if (!row || row.isActive !== true) {
      return { isActive: false };
    }
    const entityId = row._id as Types.ObjectId;
    const publication = await this.publicationsService.findLive(ENTITY_TYPE, entityId);
    if (!publication) {
      return null;
    }
    const revision = await this.revisionsService.findById(publication.revisionId.toString());
    if (!revision?.snapshotData) {
      return null;
    }
    return this.toPublic(revision.snapshotData as Record<string, unknown>, publication.publishedAt);
  }

  private async toPublic(snapshot: Record<string, unknown>, publishedAt: Date): Promise<AthleticsPagePublic> {
    const hidden = sectionKeys(snapshot.hiddenSections);
    const shown = (key: AthleticsSectionKey) => !hidden.includes(key);
    const storedOrder = sectionKeys(snapshot.sectionOrder);
    // A version saved before a key existed still prints every section once.
    const sectionOrder = [...storedOrder, ...ATHLETICS_SECTION_KEYS.filter((key) => !storedOrder.includes(key))];

    const hero = snapshot.hero ? asRecord(snapshot.hero) : null;
    const whatIs = snapshot.whatIs ? asRecord(snapshot.whatIs) : null;
    const seo = asRecord(snapshot.seo);
    const images = await this.mediaAssetsService.resolvePublicImages([hero?.imageId, whatIs?.imageId, seo.ogImageId]);
    const image = (value: unknown): PublicImageDto | null => (value ? (images.get(String(value)) ?? null) : null);

    return {
      isActive: true,
      publishedAt: publishedAt.toISOString(),
      sectionOrder,
      hiddenSections: hidden,
      hero: hero ? { title: text(hero.title), description: text(hero.description), image: image(hero.imageId) } : null,
      ...(shown('whatIs')
        ? {
            whatIs: whatIs
              ? {
                  title: text(whatIs.title),
                  body: text(whatIs.body),
                  image: image(whatIs.imageId),
                  foundingYear: typeof whatIs.foundingYear === 'number' ? whatIs.foundingYear : DEFAULT_FOUNDING_YEAR,
                }
              : null,
          }
        : {}),
      ...(shown('start')
        ? { startSteps: asArray(snapshot.startSteps).map((step) => ({ title: text(asRecord(step).title), body: text(asRecord(step).body) })) }
        : {}),
      ...(shown('faq')
        ? {
            faq: asArray(snapshot.faq).map((value) => {
              const item = asRecord(value);
              return { id: String(item._id), question: text(item.question), answer: text(item.answer) };
            }),
          }
        : {}),
      seo: { metaTitle: textOrNull(seo.metaTitle), metaDescription: textOrNull(seo.metaDescription), ogImage: image(seo.ogImageId) },
    };
  }

  private async assertUsableImages(ids: readonly (string | null | undefined)[]): Promise<void> {
    const wanted = ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
    await Promise.all(wanted.map((id) => this.mediaAssetsService.assertUsableImage(id)));
  }
}
