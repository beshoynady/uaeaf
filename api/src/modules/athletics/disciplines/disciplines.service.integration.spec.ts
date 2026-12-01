import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DisciplineSchema } from './schemas/discipline.schema.js';
import type { DisciplineDocument } from './schemas/discipline.schema.js';
import { DisciplinesRepository } from './disciplines.repository.js';
import { DisciplinesService } from './disciplines.service.js';
import type { CreateCompetitionDto } from './dto/competition.dto.js';
import { AthleteSchema } from '../../people-organizations/athletes/schemas/athlete.schema.js';
import { CoachSchema } from '../../people-organizations/coaches/schemas/coach.schema.js';
import { OfficialSchema } from '../../people-organizations/officials/schemas/official.schema.js';
import { AthleteCoachHistorySchema } from '../../people-organizations/athlete-coach-history/schemas/athlete-coach-history.schema.js';
import type { MediaAssetsService } from '../../media-center/media-assets/media-assets.service.js';
import type { PublicationsService } from '../../workflow/publications/publications.service.js';
import type { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import type { AgeCategorySetsService } from '../age-category-sets/age-category-sets.service.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  registerTestModel,
} from '../../../../test/utils/mongo-memory-server.js';

// Disciplines and their embedded competitions against a real database (plan Task 5).
// Publishing is simulated the way PublishingService does it: a plain lean read
// frozen into a revision, so the select:false switches never enter the snapshot.

const pair = (value: string) => ({ en: value, ar: value });
const actor = new Types.ObjectId();
const idOf = (item: unknown) => String((item as { _id: unknown })._id);

const competition = (slug: string, extra: Partial<CreateCompetitionDto> = {}): CreateCompetitionDto => ({
  slug,
  name: pair(slug),
  measurement: 'Time',
  genders: ['Men'],
  ...extra,
});

describe('DisciplinesService (integration)', () => {
  let server: MongoMemoryServer;
  let model: Model<DisciplineDocument>;
  let service: DisciplinesService;
  const live = new Map<string, { revisionId: Types.ObjectId; publishedAt: Date }>();
  const revisions = new Map<string, { snapshotData: unknown }>();

  beforeAll(async () => {
    server = await connectTestDatabase();
    model = registerTestModel<DisciplineDocument>('Discipline', DisciplineSchema);
    await model.syncIndexes();
    // Counted only for the archive refusal.
    const athletes = registerTestModel<unknown>('Athlete', AthleteSchema);
    const coaches = registerTestModel<unknown>('Coach', CoachSchema);
    const officials = registerTestModel<unknown>('Official', OfficialSchema);
    const coachHistory = registerTestModel<unknown>('AthleteCoachHistory', AthleteCoachHistorySchema);
    service = new DisciplinesService(
      new DisciplinesRepository(model, athletes, coaches, officials, coachHistory),
      {
        assertUsableImage: async () => undefined,
        resolvePublicImages: async () => new Map(),
      } as unknown as MediaAssetsService,
      { findLive: async (_type: string, id: Types.ObjectId) => live.get(String(id)) ?? null } as unknown as PublicationsService,
      { findById: async (id: string) => revisions.get(id) ?? null } as unknown as RevisionsService,
      { currentSeasonCodes: async () => ['U16', 'U18'] } as unknown as AgeCategorySetsService,
    );
  });

  afterEach(async () => {
    live.clear();
    revisions.clear();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase(server);
  });

  const create = async (slug = 'sprints'): Promise<string> => {
    const created = await service.create({ name: pair('Sprints'), slug, description: pair('Short line'), iconKey: 'sprint' }, actor);
    return String(created._id);
  };

  // What PublishingService.publishDirect freezes: the row's plain lean read.
  const publish = async (id: string): Promise<void> => {
    const revisionId = new Types.ObjectId();
    revisions.set(String(revisionId), { snapshotData: await model.findById(id).lean() });
    live.set(id, { revisionId, publishedAt: new Date('2026-11-01T00:00:00.000Z') });
  };

  describe('public reads', () => {
    it('leaves out a discipline that was never published', async () => {
      await create();

      await expect(service.listPublic()).resolves.toEqual([]);
      await expect(service.getPublicBySlug('sprints')).resolves.toBeNull();
    });

    it('serves the published version, not a later draft edit', async () => {
      const id = await create();
      await publish(id);
      await service.update(id, { name: pair('Draft name'), slug: 'renamed' }, actor);

      const [item] = await service.listPublic();
      expect(item.name).toEqual(pair('Sprints'));
      expect((await service.getPublicBySlug('sprints'))?.name).toEqual(pair('Sprints'));
      await expect(service.getPublicBySlug('renamed')).resolves.toBeNull();
    });

    it('drops a hidden discipline from the list and answers null for its page', async () => {
      const id = await create();
      await publish(id);
      await service.setVisibility(id, { isVisible: false }, actor);

      await expect(service.listPublic()).resolves.toEqual([]);
      await expect(service.getPublicBySlug('sprints')).resolves.toBeNull();

      // The switch is operational: back on at once, no republish.
      await service.setVisibility(id, { isVisible: true }, actor);
      expect(await service.listPublic()).toHaveLength(1);
    });

    it('still lists a discipline not available in clubs, with its flag', async () => {
      const id = await create();
      await publish(id);
      await service.setVisibility(id, { isAvailableInClubs: false }, actor);

      const [item] = await service.listPublic();
      expect(item.isAvailableInClubs).toBe(false);
      expect((await service.getPublicBySlug('sprints'))?.isAvailableInClubs).toBe(false);
    });

    it('carries no audit or publication bookkeeping', async () => {
      const id = await create();
      await publish(id);

      const [item] = await service.listPublic();
      expect(Object.keys(item).sort()).toEqual([
        'competitionCount',
        'coverImage',
        'description',
        'iconKey',
        'id',
        'isAvailableInClubs',
        'isInternationallyCertified',
        'name',
        'slug',
      ]);
      const detail = await service.getPublicBySlug('sprints');
      ['createdBy', 'updatedBy', 'publicationState', 'publishedBy', 'archivedAt'].forEach((key) => {
        expect(detail).not.toHaveProperty(key);
      });
    });

    it('removes a hidden competition from the page and from the count', async () => {
      const id = await create();
      await service.addCompetition(id, competition('100m'), actor);
      const added = await service.addCompetition(id, competition('200m'), actor);
      await publish(id);
      await service.setCompetitionVisibility(id, idOf(added.competitions[1]), false, actor);

      const [item] = await service.listPublic();
      expect(item.competitionCount).toBe(1);
      expect((await service.getPublicBySlug('sprints'))?.competitions.map((entry) => entry.slug)).toEqual(['100m']);
    });
  });

  describe('competitions', () => {
    it('keeps both of two concurrent edits to different competitions', async () => {
      const id = await create();
      await service.addCompetition(id, competition('100m'), actor);
      const added = await service.addCompetition(id, competition('200m'), actor);
      const [first, second] = added.competitions.map(idOf);

      await Promise.all([
        service.updateCompetition(id, first, { name: pair('100 metres') }, actor),
        service.updateCompetition(id, second, { rules: [pair('Lanes')] }, actor),
      ]);

      const stored = await model.findById(id).lean();
      expect(stored?.competitions[0].name).toEqual(pair('100 metres'));
      expect(stored?.competitions[1].rules).toEqual([pair('Lanes')]);
    });

    it('keeps a field edit that lands with a reorder', async () => {
      const id = await create();
      await service.addCompetition(id, competition('100m'), actor);
      const added = await service.addCompetition(id, competition('200m'), actor);
      const [first, second] = added.competitions.map(idOf);

      await Promise.all([
        service.reorderCompetitions(id, [second, first], actor),
        service.updateCompetition(id, first, { name: pair('100 metres') }, actor),
      ]);

      const stored = await model.findById(id).lean();
      expect(stored?.competitions.map((entry) => entry.slug)).toEqual(['200m', '100m']);
      expect(stored?.competitions[1].name).toEqual(pair('100 metres'));
    });

    it('refuses a youngest category the current season does not have', async () => {
      const id = await create();

      await expect(service.addCompetition(id, competition('100m', { minAgeCategoryCode: 'U12' }), actor)).rejects.toMatchObject({
        response: { code: 'ageCategoryUnknown', codes: ['U16', 'U18'] },
      });
    });

    it('refuses a second competition with the same slug', async () => {
      const id = await create();
      await service.addCompetition(id, competition('100m'), actor);

      await expect(service.addCompetition(id, competition('100m'), actor)).rejects.toMatchObject({
        status: 409,
        response: { code: 'slugTaken' },
      });
    });
  });

  it('refuses to archive a discipline that still holds competitions', async () => {
    const id = await create();
    await service.addCompetition(id, competition('100m'), actor);

    await expect(service.remove(id, actor)).rejects.toMatchObject({
      status: 409,
      response: { code: 'disciplineInUse', competitions: 1 },
    });
  });
});
