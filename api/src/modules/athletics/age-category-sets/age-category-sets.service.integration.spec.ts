import { jest } from '@jest/globals';
import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AgeCategorySetSchema } from './schemas/age-category-set.schema.js';
import type { AgeCategorySetDocument } from './schemas/age-category-set.schema.js';
import { AgeCategorySetsRepository } from './age-category-sets.repository.js';
import { AgeCategorySetsService } from './age-category-sets.service.js';
import { AgeCategoryUsageService } from './age-category-usage.service.js';
import { SeasonSchema } from '../../media-center/seasons/schemas/season.schema.js';
import type { SeasonDocument } from '../../media-center/seasons/schemas/season.schema.js';
import { DisciplineSchema } from '../disciplines/schemas/discipline.schema.js';
import type { DisciplineDocument } from '../disciplines/schemas/discipline.schema.js';
import type { PublicationsService } from '../../workflow/publications/publications.service.js';
import type { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  registerTestModel,
} from '../../../../test/utils/mongo-memory-server.js';

// ageCategorySets against a real database (plan Task 3 and Review Focus 2 and 4).
// Publications and revisions are stubbed: the public read must go through them.

const pair = (value: string) => ({ en: value, ar: value });
const row = (code: string, minAge: number | null, maxAge: number | null) => ({ name: pair(code), code, minAge, maxAge });
const actor = new Types.ObjectId();
const idOf = (item: unknown) => String((item as { _id: unknown })._id);

describe('AgeCategorySetsService (integration)', () => {
  let server: MongoMemoryServer;
  let setModel: Model<AgeCategorySetDocument>;
  let seasonModel: Model<SeasonDocument>;
  let disciplineModel: Model<DisciplineDocument>;
  let service: AgeCategorySetsService;
  const stub = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
  const publications = { findLive: stub(), getPublicSnapshot: stub() };
  const revisions = { findById: stub() };

  beforeAll(async () => {
    server = await connectTestDatabase();
    setModel = registerTestModel<AgeCategorySetDocument>('AgeCategorySet', AgeCategorySetSchema);
    seasonModel = registerTestModel<SeasonDocument>('Season', SeasonSchema);
    disciplineModel = registerTestModel<DisciplineDocument>('Discipline', DisciplineSchema);
    await setModel.syncIndexes();
    service = new AgeCategorySetsService(
      new AgeCategorySetsRepository(setModel, seasonModel),
      publications as unknown as PublicationsService,
      revisions as unknown as RevisionsService,
      new AgeCategoryUsageService(disciplineModel),
    );
  });

  beforeEach(() => {
    publications.findLive.mockReset().mockResolvedValue(null);
    publications.getPublicSnapshot.mockReset().mockResolvedValue(null);
    revisions.findById.mockReset().mockResolvedValue(null);
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase(server);
  });

  // Raw insert: only `isCurrent` and `archivedAt` matter here (slug is uniquely indexed).
  const season = async (isCurrent: boolean): Promise<string> => {
    const slug = `season-${new Types.ObjectId().toString()}`;
    const { insertedId } = await seasonModel.collection.insertOne({ slug, isCurrent, archivedAt: null });
    return insertedId.toString();
  };

  const save = (id: string, categories: ReturnType<typeof row>[]) =>
    service.update(id, { basis: 'AgeAtDate', referenceDate: '2026-12-31', categories }, actor);

  const setFor = async (seasonId: string, categories = [row('U16', 14, 15), row('U18', 16, 17)]) => {
    const created = await service.create({ seasonId }, actor);
    return save(String(created._id), categories);
  };

  // A live discipline whose competition names `code` as its youngest category.
  const competitionUsing = async (code: string, archived = false) =>
    disciplineModel.create({
      name: pair('Sprints'),
      slug: `sprints-${code.toLowerCase()}`,
      description: pair('d'),
      iconKey: 'sprint',
      archivedAt: archived ? new Date() : null,
      competitions: [{ slug: '100m', name: pair('100 m'), measurement: 'Time', genders: ['Men'], minAgeCategoryCode: code }],
    });

  describe('public current read', () => {
    it('answers null when no season is current', async () => {
      await setFor(await season(false));
      publications.findLive.mockResolvedValue({ publishedAt: new Date() });

      await expect(service.getPublicCurrent()).resolves.toBeNull();
    });

    it('answers null when the current season has no set', async () => {
      await season(true);

      await expect(service.getPublicCurrent()).resolves.toBeNull();
    });

    it('answers null while the current set was never published', async () => {
      await setFor(await season(true));

      await expect(service.getPublicCurrent()).resolves.toBeNull();
    });

    it('serves the published snapshot, never the draft row', async () => {
      const seasonId = await season(true);
      const set = await setFor(seasonId);
      publications.findLive.mockResolvedValue({ publishedAt: new Date('2026-11-01T00:00:00.000Z') });
      publications.getPublicSnapshot.mockResolvedValue({
        seasonId,
        basis: 'AgeAtDate',
        referenceDate: '2026-12-31',
        categories: [{ _id: new Types.ObjectId(), ...row('U14', 12, 13), bornFrom: null, bornTo: null }],
        createdBy: actor,
      });

      const result = await service.getPublicCurrent();

      expect(String(publications.findLive.mock.calls[0][1])).toBe(String(set._id));
      expect(result?.categories.map((category) => category.code)).toEqual(['U14']);
      expect(Object.keys(result ?? {}).sort()).toEqual(['basis', 'categories', 'publishedAt', 'referenceDate', 'seasonId']);
    });
  });

  describe('saving the draft', () => {
    it('refuses an overlap and writes nothing', async () => {
      const set = await setFor(await season(true));

      await expect(
        save(String(set._id), [row('U16', 14, 15), row('U18', 15, 17)]),
      ).rejects.toMatchObject({ response: { code: 'ageCategoryOverlap', pairs: [['U16', 'U18']] } });

      const stored = await setModel.findById(set._id).lean();
      expect(stored?.categories.map((category) => category.maxAge)).toEqual([15, 17]);
      expect(stored?.categories.map((category) => category.minAge)).toEqual([14, 16]);
    });

    it('accepts a gap between categories', async () => {
      const set = await setFor(await season(true), [row('U14', 12, 13), row('U18', 16, 17)]);

      expect(set.categories.map((category) => category.code)).toEqual(['U14', 'U18']);
    });

    it('refuses a code repeated in another case', async () => {
      const set = await setFor(await season(true));

      await expect(
        save(String(set._id), [row('U16', 14, 15), row('u16', 16, 17)]),
      ).rejects.toMatchObject({ response: { code: 'ageCategoryDuplicateCode' } });
    });

    it('refuses an inverted range, naming the row', async () => {
      const set = await setFor(await season(true));

      await expect(
        save(String(set._id), [row('U16', 15, 14)]),
      ).rejects.toMatchObject({ response: { code: 'ageCategoryInvalidRange', row: { index: 0, code: 'U16' } } });
    });

    it('refuses to drop a code a competition uses', async () => {
      const set = await setFor(await season(true));
      await competitionUsing('U16');

      await expect(
        save(String(set._id), [row('U18', 16, 17)]),
      ).rejects.toMatchObject({ status: 409, response: { code: 'ageCategoryInUse', codes: ['U16'] } });
    });

    it('ignores a competition of an archived discipline', async () => {
      const set = await setFor(await season(true));
      await competitionUsing('U16', true);

      const saved = await save(String(set._id), [row('U18', 16, 17)]);

      expect(saved.categories.map((category) => category.code)).toEqual(['U18']);
    });
  });

  describe('archiving a set', () => {
    it('refuses the current season set while a competition uses one of its codes', async () => {
      const set = await setFor(await season(true));
      await competitionUsing('U18');

      await expect(service.remove(String(set._id), actor)).rejects.toMatchObject({
        status: 409,
        response: { code: 'ageCategoryInUse', codes: ['U18'] },
      });
      expect((await setModel.findById(set._id).lean())?.archivedAt).toBeNull();
    });

    it('archives another season set freely', async () => {
      await season(true);
      const set = await setFor(await season(false));
      await competitionUsing('U18');

      const archived = await service.remove(String(set._id), actor);

      expect(archived?.archivedAt).toBeInstanceOf(Date);
    });
  });

  it('refuses a restore that would drop a code in use', async () => {
    const set = await setFor(await season(true));
    await competitionUsing('U18');
    revisions.findById.mockResolvedValue({
      entityType: 'ageCategorySets',
      entityId: set._id,
      snapshotData: { categories: [row('U16', 14, 15)] },
    });

    await expect(service.assertRestoreKeepsCodesInUse(String(set._id), String(new Types.ObjectId()))).rejects.toMatchObject({
      response: { code: 'ageCategoryInUse', codes: ['U18'] },
    });
  });

  it('copies another season rows with new ids', async () => {
    const source = await setFor(await season(false));

    const copy = await service.create({ seasonId: await season(true), copyFromSeasonId: String(source.seasonId) }, actor);

    expect(copy.categories.map((category) => category.code)).toEqual(['U16', 'U18']);
    const sourceIds = source.categories.map(idOf);
    copy.categories.forEach((category) => {
      expect(sourceIds).not.toContain(idOf(category));
    });
  });
});
