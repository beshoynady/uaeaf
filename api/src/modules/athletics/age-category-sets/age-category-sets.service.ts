import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { UpdateQuery } from 'mongoose';
import { AgeCategorySetsRepository } from './age-category-sets.repository.js';
import type { AgeCategorySetDocument } from './schemas/age-category-set.schema.js';
import { CreateAgeCategorySetDto } from './dto/create-age-category-set.dto.js';
import { UpdateAgeCategorySetDto } from './dto/update-age-category-set.dto.js';
import type { AgeCategoryRowDto } from './dto/update-age-category-set.dto.js';
import { AgeCategoryUsageService } from './age-category-usage.service.js';
import { birthRangeOf, findOverlaps } from './age-category-rules.js';
import type { AgeBasis, AgeCategoryRow } from './age-category-rules.js';
import { PublicationsService } from '../../workflow/publications/publications.service.js';
import { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import type { LocalizedText } from '../../../common/schemas/localized-text.schema.js';
import { isDuplicateKeyError } from '../../../common/utils/mongo-errors.util.js';

const ENTITY_TYPE = 'ageCategorySets' as const;

/** One category as a visitor receives it. */
export interface AgeCategoryPublicRow {
  id: string;
  name: LocalizedText;
  code: string;
  minAge: number | null;
  maxAge: number | null;
  bornFrom: string | null;
  bornTo: string | null;
}

/** What `GET /age-category-sets/public/current` answers when something is
 *  published for the current season. */
export interface AgeCategorySetPublicResponse {
  seasonId: string;
  basis: AgeBasis;
  referenceDate: string | null;
  categories: AgeCategoryPublicRow[];
  publishedAt: string;
}

/** A row as it will be stored: an `_id`, a trimmed code, and a null for
 *  every bound the request left out. */
type StoredRow = AgeCategoryRow & { _id: Types.ObjectId; name: LocalizedText };

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** A stored row as data. A hydrated subdocument carries Mongoose internals;
 *  spreading one copies those rather than the row's fields. */
const plain = (row: object): Record<string, unknown> =>
  'toObject' in row && typeof row.toObject === 'function'
    ? (row.toObject() as Record<string, unknown>)
    : (row as Record<string, unknown>);

const nullable = <T>(value: T | null | undefined): T | null => (value === undefined ? null : value);

const nameOf = (value: unknown): LocalizedText => {
  const name = asRecord(value);
  return { en: String(name.en ?? ''), ar: String(name.ar ?? '') };
};

/** The codes of a stored or snapshotted row list. */
const codesOf = (rows: unknown): string[] =>
  (Array.isArray(rows) ? rows : []).map((row) => String(plain(asRecord(row)).code ?? ''));

/**
 * The incoming rows as they will be stored.
 *
 * A row keeps its id when the stored set already holds it, and is otherwise
 * new — a stale or foreign id is never adopted, so two rows can never share
 * one (the About page's `normaliseList` rule).
 */
const normaliseRows = (incoming: readonly AgeCategoryRowDto[], current: readonly unknown[]): StoredRow[] => {
  const known = new Set(current.map((row) => String(asRecord(row)._id)));
  return incoming.map((row) => ({
    _id: row._id && known.has(row._id) ? new Types.ObjectId(row._id) : new Types.ObjectId(),
    name: { en: row.name.en, ar: row.name.ar },
    code: row.code.trim(),
    minAge: nullable(row.minAge),
    maxAge: nullable(row.maxAge),
    bornFrom: nullable(row.bornFrom),
    bornTo: nullable(row.bornTo),
  }));
};

/** A copy of another season's rows, each with a new id. */
const copyRows = (rows: readonly unknown[]): StoredRow[] =>
  rows.map((source) => {
    const row = plain(asRecord(source));
    return {
      _id: new Types.ObjectId(),
      name: nameOf(row.name),
      code: String(row.code ?? ''),
      minAge: (row.minAge as number | null | undefined) ?? null,
      maxAge: (row.maxAge as number | null | undefined) ?? null,
      bornFrom: (row.bornFrom as string | null | undefined) ?? null,
      bornTo: (row.bornTo as string | null | undefined) ?? null,
    };
  });

/**
 * Every row names a usable window under the set's basis: at least one bound of
 * the pair that basis reads, and, when both are given, the earlier one first.
 *
 * Checked before the overlap rule, because the shared rules assume a window
 * that runs forward: an inverted one would be answered as an overlap or a gap
 * that does not exist.
 *
 * @throws BadRequestException (`ageCategoryInvalidRange`) naming the row.
 */
const assertWellFormedRows = (basis: AgeBasis, rows: readonly StoredRow[]): void => {
  const ages = basis === 'AgeAtDate';
  const fields = ages ? 'minAge/maxAge' : 'bornFrom/bornTo';
  rows.forEach((row, index) => {
    const missing = ages ? row.minAge === null && row.maxAge === null : row.bornFrom === null && row.bornTo === null;
    // Ages compare as numbers, 'YYYY-MM-DD' dates as text: both orders are natural.
    const inverted = ages
      ? row.minAge !== null && row.maxAge !== null && row.minAge > row.maxAge
      : row.bornFrom !== null && row.bornTo !== null && row.bornFrom > row.bornTo;
    if (missing || inverted) {
      throw new BadRequestException({
        code: 'ageCategoryInvalidRange',
        message: missing
          ? `Category "${row.code}" needs at least one of ${fields} under ${basis}.`
          : `Category "${row.code}" has ${fields} the wrong way round.`,
        row: { index, code: row.code },
      });
    }
  });
};

/**
 * No two rows share a code, ignoring case and surrounding spaces: a
 * competition names its category by code, and two rows answering to `U16` and
 * `u16` would leave that reference ambiguous.
 *
 * @throws BadRequestException (`ageCategoryDuplicateCode`) naming the codes.
 */
const assertUniqueCodes = (rows: readonly StoredRow[]): void => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  rows.forEach((row) => {
    const key = row.code.toLowerCase();
    if (seen.has(key)) {
      duplicates.add(row.code);
    }
    seen.add(key);
  });
  if (duplicates.size > 0) {
    throw new BadRequestException({
      code: 'ageCategoryDuplicateCode',
      message: `Each category needs its own code. Repeated: ${[...duplicates].join(', ')}.`,
      codes: [...duplicates],
    });
  }
};

/**
 * No birth date falls in two categories of the same season. Gaps are allowed.
 *
 * @throws BadRequestException (`ageCategoryOverlap`) naming every overlapping
 *   pair, in row order.
 */
const assertNoOverlap = (basis: AgeBasis, referenceDate: string | null, rows: readonly StoredRow[]): void => {
  const pairs = findOverlaps(rows.map((row) => ({ code: row.code, range: birthRangeOf(basis, row, referenceDate) })));
  if (pairs.length > 0) {
    throw new BadRequestException({
      code: 'ageCategoryOverlap',
      message: `Some birth dates would fall in two categories: ${pairs.map(([a, b]) => `${a}/${b}`).join(', ')}.`,
      pairs,
    });
  }
};

/**
 * Implements: `ageCategorySets` collection, Domain 3 — Athletics (Phase 1,
 * Task 3).
 *
 * Workflow-governed: saved as a draft here and published through
 * `PublishingService`, like the About page. The public read goes through
 * `publications → revisions`, so editing a published set changes nothing a
 * visitor sees until it is published again.
 */
@Injectable()
export class AgeCategorySetsService {
  constructor(
    private readonly repository: AgeCategorySetsRepository,
    private readonly publicationsService: PublicationsService,
    private readonly revisionsService: RevisionsService,
    private readonly usage: AgeCategoryUsageService,
  ) {}

  /**
   * Opens a season's draft, empty or copied from another season's set.
   *
   * A copy takes the source row as it stands now (its draft, not its last
   * publication): that is what the editor sees when they choose it.
   *
   * @throws NotFoundException when the season does not exist, or the season to
   *   copy from has no set.
   * @throws ConflictException when the season already has a live set.
   */
  async create(dto: CreateAgeCategorySetDto, createdBy: Types.ObjectId): Promise<AgeCategorySetDocument> {
    if (!(await this.repository.seasonExists(dto.seasonId))) {
      throw new NotFoundException(`Season ${dto.seasonId} not found.`);
    }
    if (await this.repository.findBySeason(dto.seasonId)) {
      throw new ConflictException('This season already has an age-category set. Open it instead.');
    }

    let content: { basis: AgeBasis; referenceDate: string | null; categories: StoredRow[] } = {
      basis: 'AgeAtDate',
      referenceDate: null,
      categories: [],
    };
    if (dto.copyFromSeasonId) {
      const source = await this.repository.findBySeason(dto.copyFromSeasonId);
      if (!source) {
        throw new NotFoundException(`Season ${dto.copyFromSeasonId} has no age-category set to copy.`);
      }
      content = {
        basis: source.basis,
        referenceDate: source.referenceDate ?? null,
        categories: copyRows(source.categories ?? []),
      };
    }

    try {
      return await this.repository.create({
        ...content,
        seasonId: new Types.ObjectId(dto.seasonId),
        publicationState: 'Draft',
        createdBy,
        updatedBy: createdBy,
      } as Partial<AgeCategorySetDocument>);
    } catch (error) {
      // Two editors opening the same season at the same moment: the partial
      // unique index is what actually decides, and the loser hears it plainly.
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('This season already has an age-category set. Open it instead.');
      }
      throw error;
    }
  }

  async findAll(seasonId?: string): Promise<AgeCategorySetDocument[]> {
    return this.repository.list(seasonId);
  }

  /**
   * Saves the whole draft. Never changes `publicationState`, and never moves
   * anything to the public site.
   *
   * Every rule is checked against what will be stored, before anything is
   * written: a save that is refused leaves the stored draft exactly as it was.
   *
   * @throws NotFoundException when the set does not exist or is archived.
   * @throws BadRequestException `ageCategoryInvalidRange`, `ageCategoryDuplicateCode`
   *   or `ageCategoryOverlap`.
   * @throws ConflictException (`ageCategoryInUse`) when the save would drop a
   *   code something still uses.
   */
  async update(id: string, dto: UpdateAgeCategorySetDto, updatedBy: Types.ObjectId): Promise<AgeCategorySetDocument> {
    const current = await this.repository.findById(id);
    if (!current) {
      throw new NotFoundException(`Age-category set ${id} not found.`);
    }

    const referenceDate = nullable(dto.referenceDate);
    const rows = normaliseRows(dto.categories, (current.categories ?? []).map((row) => plain(row)));

    assertWellFormedRows(dto.basis, rows);
    assertUniqueCodes(rows);
    assertNoOverlap(dto.basis, referenceDate, rows);
    await this.assertKeepsCodesInUse(codesOf(current.categories), rows.map((row) => row.code));

    const updated = await this.repository.updateLive(id, {
      $set: { basis: dto.basis, referenceDate, categories: rows, updatedBy },
    } as UpdateQuery<AgeCategorySetDocument>);
    if (!updated) {
      throw new NotFoundException(`Age-category set ${id} not found.`);
    }
    return updated;
  }

  /**
   * Refuses a revision restore that would drop a code something still uses.
   *
   * `PublishingService.restore` writes a past snapshot straight over the draft
   * and knows nothing about codes, so without this a restore would be a way
   * around the check `update` makes. Called by the controller immediately
   * before the restore, reading the stored draft as it is at that moment.
   *
   * Only the codes are judged here: a snapshot was a saved draft, so its rows
   * already passed every other rule when it was taken.
   *
   * @throws NotFoundException when the set or the revision does not exist.
   * @throws ConflictException (`ageCategoryInUse`).
   */
  async assertRestoreKeepsCodesInUse(id: string, revisionId: string): Promise<void> {
    const [current, revision] = await Promise.all([
      this.repository.findById(id),
      this.revisionsService.findById(revisionId),
    ]);
    if (!current) {
      throw new NotFoundException(`Age-category set ${id} not found.`);
    }
    if (!revision || revision.entityType !== ENTITY_TYPE || String(revision.entityId) !== id) {
      throw new NotFoundException('That revision does not belong to this record.');
    }
    await this.assertKeepsCodesInUse(codesOf(current.categories), codesOf(asRecord(revision.snapshotData).categories));
  }

  /**
   * The categories visitors see: the newest Live publication of the current
   * season's set.
   *
   * `null` — still 200 — when no season is current, the current season has no
   * set, or its set has never been published. Read from the frozen revision,
   * never the row, so a draft edited after publishing stays off the site.
   */
  async getPublicCurrent(): Promise<AgeCategorySetPublicResponse | null> {
    const seasonId = await this.repository.findCurrentSeasonId();
    if (!seasonId) {
      return null;
    }
    const set = await this.repository.findBySeason(seasonId);
    if (!set) {
      return null;
    }
    const entityId = set._id as Types.ObjectId;
    const publication = await this.publicationsService.findLive(ENTITY_TYPE, entityId);
    if (!publication) {
      return null;
    }
    const snapshot = await this.publicationsService.getPublicSnapshot(ENTITY_TYPE, entityId);
    return snapshot ? AgeCategorySetsService.toPublicResponse(snapshot, publication.publishedAt) : null;
  }

  /**
   * The codes of the current season's set as stored now — its draft — or
   * `null` when no season is current or it has no set.
   *
   * What a competition's `minAgeCategoryCode` is checked against (owner
   * ruling, Task 5): the editor works against the categories being prepared,
   * and the site shows only what is published anyway.
   */
  async currentSeasonCodes(): Promise<string[] | null> {
    const seasonId = await this.repository.findCurrentSeasonId();
    if (!seasonId) {
      return null;
    }
    const set = await this.repository.findBySeason(seasonId);
    return set ? codesOf(set.categories) : null;
  }

  /**
   * Archives a set.
   *
   * Refused while it is the current season's set and a competition uses one of
   * its codes (owner ruling, Task 5): that is the set competitions' codes are
   * checked against, and archiving it would leave them naming categories that
   * no longer exist. A past or future season's set archives freely. Both facts
   * are read here, at the archive, not when the editor asked (CLAUDE.md §31).
   *
   * @throws ConflictException (`ageCategoryInUse`).
   */
  async remove(id: string, archivedBy: Types.ObjectId): Promise<AgeCategorySetDocument | null> {
    const [set, currentSeasonId] = await Promise.all([
      this.repository.findById(id),
      this.repository.findCurrentSeasonId(),
    ]);
    if (set && currentSeasonId && set.seasonId.equals(currentSeasonId)) {
      await this.assertKeepsCodesInUse(codesOf(set.categories), []);
    }
    return this.repository.softDelete(id, archivedBy);
  }

  /**
   * Brings an archived set back.
   *
   * @throws ConflictException when its season has meanwhile been given a new
   *   live set — one live set per season (partial unique index).
   */
  async unarchive(id: string): Promise<AgeCategorySetDocument | null> {
    try {
      return await this.repository.restore(id);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'Its season already has another age-category set. Archive that one first, then bring this one back.',
        );
      }
      throw error;
    }
  }

  /**
   * @throws ConflictException (`ageCategoryInUse`) when a code in `before` is
   *   absent from `after` and something still uses it. Compared exactly:
   *   competitions match a code exactly, so `U16` → `u16` is a removal too.
   */
  private async assertKeepsCodesInUse(before: readonly string[], after: readonly string[]): Promise<void> {
    const kept = new Set(after);
    const removed = before.filter((code) => !kept.has(code));
    const inUse = await this.usage.codesInUse(removed);
    if (inUse.length > 0) {
      throw new ConflictException({
        code: 'ageCategoryInUse',
        message: `Still used by competitions, so it cannot be removed or renamed: ${inUse.join(', ')}.`,
        codes: inUse,
      });
    }
  }

  /** The snapshot as a visitor receives it: ids as strings, the audit trail
   *  and the publication bookkeeping left out. */
  private static toPublicResponse(snapshot: Record<string, unknown>, publishedAt: Date): AgeCategorySetPublicResponse {
    const rows = Array.isArray(snapshot.categories) ? snapshot.categories : [];
    return {
      seasonId: String(snapshot.seasonId),
      basis: snapshot.basis === 'BirthDateRange' ? 'BirthDateRange' : 'AgeAtDate',
      referenceDate: (snapshot.referenceDate as string | null | undefined) ?? null,
      categories: rows.map((value) => {
        const row = asRecord(value);
        return {
          id: String(row._id),
          name: nameOf(row.name),
          code: String(row.code ?? ''),
          minAge: (row.minAge as number | null | undefined) ?? null,
          maxAge: (row.maxAge as number | null | undefined) ?? null,
          bornFrom: (row.bornFrom as string | null | undefined) ?? null,
          bornTo: (row.bornTo as string | null | undefined) ?? null,
        };
      }),
      publishedAt: publishedAt.toISOString(),
    };
  }
}
