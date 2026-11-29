import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { UpdateQuery } from 'mongoose';
import { DisciplinesRepository } from './disciplines.repository.js';
import type { DisciplineDocument } from './schemas/discipline.schema.js';
import type { CompetitionGender, CompetitionMeasurement, RecordScope } from './schemas/discipline.schema.js';
import { CreateDisciplineDto } from './dto/create-discipline.dto.js';
import { UpdateDisciplineDto } from './dto/update-discipline.dto.js';
import { CreateCompetitionDto, UpdateCompetitionDto } from './dto/competition.dto.js';
import type { CompetitionRecordDto, DisciplineVisibilityDto } from './dto/competition.dto.js';
import { partialUpdate, setObjectIdField } from '../../../common/utils/partial-update.util.js';
import { toPageSeo } from '../../../common/dto/page-seo.dto.js';
import type { PageSeoDto } from '../../../common/dto/page-seo.dto.js';
import { isDuplicateKeyError } from '../../../common/utils/mongo-errors.util.js';
import type { LocalizedText } from '../../../common/schemas/localized-text.schema.js';
import { PublicationsService } from '../../workflow/publications/publications.service.js';
import { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import { MediaAssetsService } from '../../media-center/media-assets/media-assets.service.js';
import type { PublicImageDto } from '../../../common/dto/public-page.dto.js';
import { AgeCategorySetsService } from '../age-category-sets/age-category-sets.service.js';

const ENTITY_TYPE = 'disciplines' as const;

/** A record as a visitor receives it. */
export interface PublicCompetitionRecord {
  scope: RecordScope;
  gender: CompetitionGender;
  mark: string;
  athleteName: LocalizedText;
  place: LocalizedText | null;
  date: string | null;
  sourceUrl: string | null;
}

export interface PublicCompetition {
  id: string;
  slug: string;
  name: LocalizedText;
  measurement: CompetitionMeasurement;
  genders: CompetitionGender[];
  minAgeCategoryCode: string | null;
  description: LocalizedText | null;
  rules: LocalizedText[];
  image: PublicImageDto | null;
  records: PublicCompetitionRecord[];
}

/** One entry of `GET /disciplines/public`. */
export interface PublicDisciplineListItem {
  id: string;
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  iconKey: string;
  isInternationallyCertified: boolean;
  isAvailableInClubs: boolean;
  coverImage: PublicImageDto | null;
  /** Competitions a visitor sees (hidden ones not counted). */
  competitionCount: number;
}

/** `GET /disciplines/public/:slug`. */
export interface PublicDisciplineDetail extends Omit<PublicDisciplineListItem, 'competitionCount'> {
  about: LocalizedText | null;
  seo: { metaTitle: LocalizedText | null; metaDescription: LocalizedText | null; ogImage: PublicImageDto | null };
  competitions: PublicCompetition[];
  publishedAt: string;
}

/** A visible discipline's published content, joined to its current
 *  operational state. */
interface LiveDiscipline {
  id: string;
  snapshot: Record<string, unknown>;
  publishedAt: Date;
  isAvailableInClubs: boolean;
  hiddenCompetitionIds: Set<string>;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const text = (value: unknown): LocalizedText => {
  const source = asRecord(value);
  return { en: String(source.en ?? ''), ar: String(source.ar ?? '') };
};

const textOrNull = (value: unknown): LocalizedText | null => (value ? text(value) : null);

const stringOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

const idOrNull = (value: unknown): string | null => (value ? String(value) : null);

const objectId = (value: string): Types.ObjectId => new Types.ObjectId(value);

/** The stored shape of a validated `seo` body; `null` clears all three. */
const storedSeo = (seo: PageSeoDto | null) =>
  seo ? toPageSeo(seo) : { metaTitle: null, metaDescription: null, ogImageId: null };

/** Records as stored: every optional field present, `null` when not sent. */
const storedRecords = (records: readonly CompetitionRecordDto[] | null | undefined) =>
  (records ?? []).map((record) => ({
    scope: record.scope,
    gender: record.gender,
    mark: record.mark,
    athleteName: { en: record.athleteName.en, ar: record.athleteName.ar },
    place: record.place ? { en: record.place.en, ar: record.place.ar } : null,
    date: record.date ?? null,
    sourceUrl: record.sourceUrl ?? null,
  }));

const storedRules = (rules: readonly LocalizedText[] | null | undefined) =>
  (rules ?? []).map((rule) => ({ en: rule.en, ar: rule.ar }));

/** A new competition as stored, with its own fresh `_id`. */
const newCompetition = (dto: CreateCompetitionDto) => ({
  _id: new Types.ObjectId(),
  slug: dto.slug,
  name: { en: dto.name.en, ar: dto.name.ar },
  measurement: dto.measurement,
  genders: dto.genders,
  minAgeCategoryCode: dto.minAgeCategoryCode ?? null,
  description: dto.description ? { en: dto.description.en, ar: dto.description.ar } : null,
  rules: storedRules(dto.rules),
  imageId: dto.imageId ? objectId(dto.imageId) : null,
  records: storedRecords(dto.records),
});

/**
 * The positional `$set` for the competition fields a partial body sent, under
 * the `c` array filter. A field left out is untouched; an optional field sent
 * as `null` is cleared (a list sent as `null` becomes empty).
 */
const competitionSet = (dto: UpdateCompetitionDto): Record<string, unknown> => {
  const at = (field: string) => `competitions.$[c].${field}`;
  const set: Record<string, unknown> = {};
  if (dto.slug !== undefined) set[at('slug')] = dto.slug;
  if (dto.name !== undefined) set[at('name')] = { en: dto.name.en, ar: dto.name.ar };
  if (dto.measurement !== undefined) set[at('measurement')] = dto.measurement;
  if (dto.genders !== undefined) set[at('genders')] = dto.genders;
  if (dto.minAgeCategoryCode !== undefined) set[at('minAgeCategoryCode')] = dto.minAgeCategoryCode;
  if (dto.description !== undefined) {
    set[at('description')] = dto.description ? { en: dto.description.en, ar: dto.description.ar } : null;
  }
  if (dto.rules !== undefined) set[at('rules')] = storedRules(dto.rules);
  if (dto.imageId !== undefined) set[at('imageId')] = dto.imageId ? objectId(dto.imageId) : null;
  if (dto.records !== undefined) set[at('records')] = storedRecords(dto.records);
  return set;
};

/**
 * At most one record per `(scope, gender)` in a competition: the site's box
 * prints one World and one National mark per gender, and two would leave it
 * to choose.
 *
 * @throws BadRequestException (`competitionRecordDuplicate`) naming the pairs.
 */
const assertUniqueRecords = (records: readonly CompetitionRecordDto[] | null | undefined): void => {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  (records ?? []).forEach((record) => {
    const key = `${record.scope}/${record.gender}`;
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  });
  if (repeated.size > 0) {
    throw new BadRequestException({
      code: 'competitionRecordDuplicate',
      message: `One record per scope and gender. Repeated: ${[...repeated].join(', ')}.`,
      pairs: [...repeated].map((key) => {
        const [scope, gender] = key.split('/');
        return { scope, gender };
      }),
    });
  }
};

/**
 * Implements: disciplines collection, Domain 3 (FigJam node `289:4472`;
 * extended in Phase 1 Task 5). Reference data used by athletes/coaches/
 * officials.disciplineIds and athleteCoachHistory.disciplineId, and, since
 * Task 5, a workflow-governed page: content (the discipline's fields and its
 * embedded competitions) is a draft published through `PublishingService`;
 * the operational switches take effect at once under Publish.
 */
@Injectable()
export class DisciplinesService {
  constructor(
    private readonly repository: DisciplinesRepository,
    private readonly mediaAssetsService: MediaAssetsService,
    private readonly publicationsService: PublicationsService,
    private readonly revisionsService: RevisionsService,
    private readonly ageCategorySetsService: AgeCategorySetsService,
  ) {}

  /** Saves a new Draft. @throws ConflictException (`slugTaken`). */
  async create(dto: CreateDisciplineDto, createdBy: Types.ObjectId): Promise<DisciplineDocument> {
    await this.assertUsableImages([dto.coverImage, dto.seo?.ogImageId]);
    try {
      return await this.repository.create({
        name: dto.name,
        slug: dto.slug,
        coverImage: dto.coverImage ? objectId(dto.coverImage) : null,
        description: dto.description,
        about: dto.about ?? null,
        isInternationallyCertified: dto.isInternationallyCertified ?? false,
        iconKey: dto.iconKey,
        seo: storedSeo(dto.seo ?? null),
        competitions: [],
        publicationState: 'Draft',
        createdBy,
        updatedBy: createdBy,
      } as Partial<DisciplineDocument>);
    } catch (error) {
      throw this.slugConflictOr(error);
    }
  }

  /** The admin listing, in public order, with the operational switches. */
  async findAll(): Promise<DisciplineDocument[]> {
    return this.repository.findAllWithOperational();
  }

  async findById(id: string): Promise<DisciplineDocument | null> {
    return this.repository.findByIdWithOperational(id);
  }

  /** Saves the discipline's own fields to the draft. Competitions have their
   *  own routes. Never changes `publicationState`.
   *
   *  `coverImage` is nullable on the schema (`default: null`) — `{ coverImage:
   *  null }` clears it via `setObjectIdField`, the fix for the Fix round 2
   *  defect where a bare `new Types.ObjectId(dto.coverImage)` minted a fresh
   *  random id for that exact request instead.
   *  @throws NotFoundException when no such discipline exists.
   *  @throws ConflictException (`slugTaken`). */
  async update(id: string, dto: UpdateDisciplineDto, updatedBy?: Types.ObjectId): Promise<DisciplineDocument> {
    await this.assertUsableImages([dto.coverImage, dto.seo?.ogImageId]);
    const update = partialUpdate(dto);
    setObjectIdField(update, dto, 'coverImage', { nullable: true });
    if (dto.seo !== undefined) update.seo = storedSeo(dto.seo);
    // Optional since Task 5 and never null on the schema: `null` reads as
    // "not certified", the same as leaving it out of a create.
    if (dto.isInternationallyCertified === null) update.isInternationallyCertified = false;
    if (updatedBy) update.updatedBy = updatedBy;
    try {
      const updated = await this.repository.updateById(id, update);
      if (!updated) {
        throw new NotFoundException(`Discipline ${id} not found.`);
      }
      return updated;
    } catch (error) {
      throw this.slugConflictOr(error);
    }
  }

  /**
   * Archives a discipline, refused while it still holds competitions or a
   * live athlete, coach, official or coaching-history row points at it. Read
   * at the archive itself (CLAUDE.md §31).
   *
   * @throws ConflictException (`disciplineInUse`) naming what still uses it.
   */
  async remove(id: string, archivedBy: Types.ObjectId): Promise<DisciplineDocument | null> {
    const [record, referrers] = await Promise.all([this.repository.findById(id), this.repository.referrersOf(id)]);
    const competitions = record?.competitions?.length ?? 0;
    if (record && (competitions > 0 || referrers.length > 0)) {
      throw new ConflictException({
        code: 'disciplineInUse',
        message: `Discipline ${id} is still in use${competitions > 0 ? ` by ${competitions} competition(s)` : ''}${
          referrers.length > 0 ? ` and by ${referrers.join(', ')}` : ''
        }. Hide it instead, or remove those first.`,
        competitions,
        referrers,
      });
    }
    return this.repository.softDelete(id, archivedBy);
  }

  /** @throws ConflictException (`slugTaken`) when another live discipline
   *  took its slug meanwhile. */
  async unarchive(id: string): Promise<DisciplineDocument | null> {
    try {
      return await this.repository.restore(id);
    } catch (error) {
      throw this.slugConflictOr(error);
    }
  }

  // ── Operational switches (Publish, immediate, no review) ──────────────────

  /** @throws BadRequestException when neither switch is sent. */
  async setVisibility(id: string, dto: DisciplineVisibilityDto, updatedBy: Types.ObjectId): Promise<DisciplineDocument> {
    const set: Record<string, unknown> = { updatedBy };
    if (dto.isVisible !== undefined) set.isVisible = dto.isVisible;
    if (dto.isAvailableInClubs !== undefined) set.isAvailableInClubs = dto.isAvailableInClubs;
    if (Object.keys(set).length === 1) {
      throw new BadRequestException('Send isVisible, isAvailableInClubs, or both.');
    }
    return this.found(await this.repository.updateLive({ _id: id }, { $set: set }), `Discipline ${id} not found.`);
  }

  /**
   * The public order. `ids` must name every live discipline exactly once.
   *
   * @throws ConflictException (`invalidListOrder`) when it does not — the list
   *   changed after the editor read it.
   */
  async setOrder(ids: readonly string[], updatedBy: Types.ObjectId): Promise<DisciplineDocument[]> {
    const live = new Set(await this.repository.liveIds());
    if (ids.length !== live.size || ids.some((id) => !live.has(id))) {
      throw new ConflictException({
        code: 'invalidListOrder',
        message: 'The list of disciplines changed after it was read. Reload it and order again.',
      });
    }
    await this.repository.setDisplayOrder(ids, updatedBy);
    return this.repository.findAllWithOperational();
  }

  /** Takes one competition off the site, or puts it back, without touching
   *  the published content. */
  async setCompetitionVisibility(
    id: string,
    competitionId: string,
    isVisible: boolean,
    updatedBy: Types.ObjectId,
  ): Promise<DisciplineDocument> {
    const cid = objectId(competitionId);
    const change = isVisible ? { $pull: { hiddenCompetitionIds: cid } } : { $addToSet: { hiddenCompetitionIds: cid } };
    return this.found(
      await this.repository.updateLive({ _id: id, 'competitions._id': cid }, { ...change, $set: { updatedBy } }),
      `Competition ${competitionId} of discipline ${id} not found.`,
    );
  }

  // ── Competitions (draft content, one atomic statement each) ───────────────

  /**
   * Appends a competition to the draft. The slug check is part of the write's
   * own filter, so two editors adding the same slug at once cannot both win.
   *
   * @throws ConflictException (`slugTaken`) when the discipline already has it.
   */
  async addCompetition(id: string, dto: CreateCompetitionDto, updatedBy: Types.ObjectId): Promise<DisciplineDocument> {
    await this.assertCompetitionContent(dto);
    const competition = newCompetition(dto);
    const updated = await this.repository.updateLive(
      { _id: id, 'competitions.slug': { $ne: dto.slug } },
      { $push: { competitions: competition }, $set: { updatedBy } } as UpdateQuery<DisciplineDocument>,
    );
    if (updated) {
      return updated;
    }
    return this.refuseFailedCompetitionWrite(id, null, dto.slug);
  }

  /**
   * Changes the fields a partial body sends on one competition, in place.
   * Other competitions, and fields of this one the body leaves out, are not
   * written at all.
   *
   * @throws ConflictException (`slugTaken`) when another competition of the
   *   discipline already has the new slug.
   */
  async updateCompetition(
    id: string,
    competitionId: string,
    dto: UpdateCompetitionDto,
    updatedBy: Types.ObjectId,
  ): Promise<DisciplineDocument> {
    await this.assertCompetitionContent(dto);
    const cid = objectId(competitionId);
    const filter: Record<string, unknown> = { _id: id, 'competitions._id': cid };
    if (dto.slug !== undefined) {
      filter.competitions = { $not: { $elemMatch: { slug: dto.slug, _id: { $ne: cid } } } };
    }
    const updated = await this.repository.updateLive(
      filter,
      { $set: { ...competitionSet(dto), updatedBy } } as UpdateQuery<DisciplineDocument>,
      [{ 'c._id': cid }],
    );
    if (updated) {
      return updated;
    }
    return this.refuseFailedCompetitionWrite(id, competitionId, dto.slug ?? null);
  }

  /** Removes one competition from the draft, and from the hidden list. */
  async removeCompetition(id: string, competitionId: string, updatedBy: Types.ObjectId): Promise<DisciplineDocument> {
    const cid = objectId(competitionId);
    return this.found(
      await this.repository.updateLive(
        { _id: id, 'competitions._id': cid },
        { $pull: { competitions: { _id: cid }, hiddenCompetitionIds: cid }, $set: { updatedBy } } as UpdateQuery<DisciplineDocument>,
      ),
      `Competition ${competitionId} of discipline ${id} not found.`,
    );
  }

  /**
   * Reorders the competitions. `ids` must name every competition exactly once.
   *
   * @throws ConflictException (`invalidListOrder`) when it does not.
   */
  async reorderCompetitions(id: string, ids: readonly string[], updatedBy: Types.ObjectId): Promise<DisciplineDocument> {
    const updated = await this.repository.reorderCompetitions(id, ids, updatedBy);
    if (updated) {
      return updated;
    }
    if (!(await this.repository.findById(id))) {
      throw new NotFoundException(`Discipline ${id} not found.`);
    }
    throw new ConflictException({
      code: 'invalidListOrder',
      message: 'The competitions changed after they were read. Reload them and order again.',
    });
  }

  // ── Public reads ───────────────────────────────────────────────────────────

  /** Every visible discipline with something Live, in public order. Hidden
   *  disciplines and drafts never published are left out. */
  async listPublic(): Promise<PublicDisciplineListItem[]> {
    const live = await this.liveDisciplines();
    const images = await this.mediaAssetsService.resolvePublicImages(live.map(({ snapshot }) => snapshot.coverImage));
    return live.map((discipline) => ({
      ...this.publicBase(discipline, images),
      competitionCount: this.visibleCompetitions(discipline).length,
    }));
  }

  /**
   * One visible discipline by its published slug, with its visible
   * competitions. `null` — still 200 — when no visible discipline has that
   * slug Live.
   */
  async getPublicBySlug(slug: string): Promise<PublicDisciplineDetail | null> {
    const discipline = (await this.liveDisciplines()).find(({ snapshot }) => snapshot.slug === slug);
    if (!discipline) {
      return null;
    }
    const competitions = this.visibleCompetitions(discipline);
    const seo = asRecord(discipline.snapshot.seo);
    const images = await this.mediaAssetsService.resolvePublicImages([
      discipline.snapshot.coverImage,
      seo.ogImageId,
      ...competitions.map((competition) => competition.imageId),
    ]);
    const image = (value: unknown): PublicImageDto | null => (value ? (images.get(String(value)) ?? null) : null);

    return {
      ...this.publicBase(discipline, images),
      about: textOrNull(discipline.snapshot.about),
      seo: {
        metaTitle: textOrNull(seo.metaTitle),
        metaDescription: textOrNull(seo.metaDescription),
        ogImage: image(seo.ogImageId),
      },
      competitions: competitions.map((competition) => ({
        id: String(competition._id),
        slug: String(competition.slug ?? ''),
        name: text(competition.name),
        measurement: competition.measurement as CompetitionMeasurement,
        genders: asArray(competition.genders).map(String) as CompetitionGender[],
        minAgeCategoryCode: stringOrNull(competition.minAgeCategoryCode),
        description: textOrNull(competition.description),
        rules: asArray(competition.rules).map(text),
        image: image(competition.imageId),
        records: asArray(competition.records).map((value) => {
          const record = asRecord(value);
          return {
            scope: record.scope as RecordScope,
            gender: record.gender as CompetitionGender,
            mark: String(record.mark ?? ''),
            athleteName: text(record.athleteName),
            place: textOrNull(record.place),
            date: stringOrNull(record.date),
            sourceUrl: stringOrNull(record.sourceUrl),
          };
        }),
      })),
      publishedAt: discipline.publishedAt.toISOString(),
    };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Visible rows with a Live publication, in public order, each joined to its
   *  frozen snapshot and its current switches. */
  private async liveDisciplines(): Promise<LiveDiscipline[]> {
    const rows = await this.repository.findVisibleWithOperational();
    const joined = await Promise.all(
      rows.map(async (row): Promise<LiveDiscipline | null> => {
        const entityId = row._id as Types.ObjectId;
        const publication = await this.publicationsService.findLive(ENTITY_TYPE, entityId);
        if (!publication) {
          return null;
        }
        const revision = await this.revisionsService.findById(publication.revisionId.toString());
        if (!revision?.snapshotData) {
          return null;
        }
        return {
          id: entityId.toString(),
          snapshot: revision.snapshotData as Record<string, unknown>,
          publishedAt: publication.publishedAt,
          isAvailableInClubs: row.isAvailableInClubs !== false,
          hiddenCompetitionIds: new Set((row.hiddenCompetitionIds ?? []).map(String)),
        };
      }),
    );
    return joined.filter((discipline): discipline is LiveDiscipline => discipline !== null);
  }

  private visibleCompetitions(discipline: LiveDiscipline): Record<string, unknown>[] {
    return asArray(discipline.snapshot.competitions)
      .map(asRecord)
      .filter((competition) => !discipline.hiddenCompetitionIds.has(String(competition._id)));
  }

  /** The fields the list and the detail share. Never the audit trail. */
  private publicBase(discipline: LiveDiscipline, images: Map<string, PublicImageDto>) {
    const { snapshot } = discipline;
    const cover = idOrNull(snapshot.coverImage);
    return {
      id: discipline.id,
      slug: String(snapshot.slug ?? ''),
      name: text(snapshot.name),
      description: text(snapshot.description),
      iconKey: String(snapshot.iconKey ?? ''),
      isInternationallyCertified: snapshot.isInternationallyCertified === true,
      isAvailableInClubs: discipline.isAvailableInClubs,
      coverImage: cover ? (images.get(cover) ?? null) : null,
    };
  }

  /**
   * Checks a competition body before anything is written: one record per
   * scope and gender, a youngest category the current season actually has,
   * and a usable image.
   *
   * @throws BadRequestException (`competitionRecordDuplicate`, `ageCategoryUnknown`).
   */
  private async assertCompetitionContent(dto: UpdateCompetitionDto): Promise<void> {
    assertUniqueRecords(dto.records);
    if (typeof dto.minAgeCategoryCode === 'string') {
      const codes = await this.ageCategorySetsService.currentSeasonCodes();
      if (!codes?.includes(dto.minAgeCategoryCode)) {
        throw new BadRequestException({
          code: 'ageCategoryUnknown',
          message: codes
            ? `"${dto.minAgeCategoryCode}" is not a category of the current season. Choose one of: ${codes.join(', ') || 'none yet'}.`
            : 'There is no current season with age categories yet, so no youngest category can be set.',
          codes: codes ?? [],
        });
      }
    }
    await this.assertUsableImages([dto.imageId]);
  }

  /** Every image a body names must exist and be an image, checked before
   *  anything is written. */
  private async assertUsableImages(ids: readonly (string | null | undefined)[]): Promise<void> {
    const wanted = ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
    await Promise.all(wanted.map((id) => this.mediaAssetsService.assertUsableImage(id)));
  }

  /** Why a competition write matched nothing: no discipline, no such
   *  competition, or the slug is taken. */
  private async refuseFailedCompetitionWrite(id: string, competitionId: string | null, slug: string | null): Promise<never> {
    const record = await this.repository.findById(id);
    if (!record) {
      throw new NotFoundException(`Discipline ${id} not found.`);
    }
    if (competitionId && !(record.competitions ?? []).some((competition) => String(asRecord(competition)._id) === competitionId)) {
      throw new NotFoundException(`Competition ${competitionId} of discipline ${id} not found.`);
    }
    throw new ConflictException({
      code: 'slugTaken',
      message: `Another competition of this discipline already uses the address "${slug ?? ''}".`,
    });
  }

  private found(record: DisciplineDocument | null, message: string): DisciplineDocument {
    if (!record) {
      throw new NotFoundException(message);
    }
    return record;
  }

  /** A unique-index violation on `slug` as the code the dashboard explains;
   *  anything else unchanged. */
  private slugConflictOr(error: unknown): unknown {
    return isDuplicateKeyError(error)
      ? new ConflictException({ code: 'slugTaken', message: 'Another discipline already uses this address.' })
      : error;
  }
}
