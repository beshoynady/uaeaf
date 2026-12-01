import { jest } from '@jest/globals';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AthleticsPageSchema, ATHLETICS_SECTION_KEYS } from './schemas/athletics-page.schema.js';
import type { AthleticsPageDocument } from './schemas/athletics-page.schema.js';
import { AthleticsPageRepository } from './athletics-page.repository.js';
import { AthleticsPageService } from './athletics-page.service.js';
import { UpdateAthleticsPageDto } from './dto/update-athletics-page.dto.js';
import type { MediaAssetsService } from '../../media-center/media-assets/media-assets.service.js';
import type { PublicationsService } from '../../workflow/publications/publications.service.js';
import type { RevisionsService } from '../../workflow/revisions/revisions.service.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  registerTestModel,
} from '../../../../test/utils/mongo-memory-server.js';

// The /athletics page against a real database (plan Task 8). Publishing and
// restore are simulated the way PublishingService does them: a plain lean read
// frozen into a revision, and that snapshot $set back over the row.

const pair = (value: string) => ({ en: value, ar: value });
const actor = new Types.ObjectId();
const hero = (title: string) => ({ title: pair(title), description: pair('d') });
const whatIs = { title: pair('What is'), body: pair('Body') };
const idOf = (item: unknown) => String((item as { _id: unknown })._id);

describe('AthleticsPageService (integration)', () => {
  let server: MongoMemoryServer;
  let model: Model<AthleticsPageDocument>;
  let service: AthleticsPageService;
  let snapshot: Record<string, unknown> | null = null;
  const findLive = jest.fn(async () => (snapshot ? { revisionId: new Types.ObjectId(), publishedAt: new Date('2026-11-01T00:00:00.000Z') } : null));

  beforeAll(async () => {
    server = await connectTestDatabase();
    model = registerTestModel<AthleticsPageDocument>('AthleticsPage', AthleticsPageSchema);
    service = new AthleticsPageService(
      new AthleticsPageRepository(model),
      { findLive } as unknown as PublicationsService,
      { findById: async () => (snapshot ? { snapshotData: snapshot } : null) } as unknown as RevisionsService,
      { assertUsableImage: async () => undefined, resolvePublicImages: async () => new Map() } as unknown as MediaAssetsService,
    );
  });

  afterEach(async () => {
    snapshot = null;
    findLive.mockClear();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase(server);
  });

  // What PublishingService freezes: the row's plain lean read.
  const publish = async (): Promise<void> => {
    snapshot = await model.findOne().lean<Record<string, unknown>>();
  };

  const switchOn = async (): Promise<void> => {
    const row = await model.findOne();
    await service.setActive(String(row?._id), true, actor);
  };

  describe('public read', () => {
    it('answers { isActive: false } and nothing else before the first save', async () => {
      await expect(service.getPublic()).resolves.toEqual({ isActive: false });
    });

    it('answers { isActive: false } while switched off, even with a Live version', async () => {
      await service.saveDraft({ hero: hero('Published'), whatIs }, actor);
      await publish();

      await expect(service.getPublic()).resolves.toEqual({ isActive: false });
      expect(findLive).not.toHaveBeenCalled();
    });

    it('answers null while switched on but never published', async () => {
      await service.saveDraft({ hero: hero('Draft'), whatIs }, actor);
      await switchOn();

      await expect(service.getPublic()).resolves.toBeNull();
    });

    it('serves the published version, not a later draft', async () => {
      await service.saveDraft({ hero: hero('Published'), whatIs }, actor);
      await publish();
      await service.saveDraft({ hero: hero('Draft') }, actor);
      await switchOn();

      const page = await service.getPublic();
      expect(page && 'hero' in page ? page.hero?.title : null).toEqual(pair('Published'));
    });

    it('leaves out the content of sections hidden in the published version', async () => {
      await service.saveDraft(
        {
          hero: hero('Published'),
          whatIs,
          faq: [{ question: pair('Q'), answer: pair('A') }],
          hiddenSections: ['whatIs', 'start', 'faq'],
        },
        actor,
      );
      await publish();
      await switchOn();

      const page = (await service.getPublic()) as Record<string, unknown>;
      expect(page).not.toHaveProperty('whatIs');
      expect(page).not.toHaveProperty('startSteps');
      expect(page).not.toHaveProperty('faq');
      expect(page.sectionOrder).toEqual([...ATHLETICS_SECTION_KEYS]);
    });
  });

  describe('saving the draft', () => {
    it('creates one row on the first save and updates it on the second', async () => {
      const first = await service.saveDraft({ hero: hero('One') }, actor);
      const second = await service.saveDraft({ whatIs }, actor);

      expect(await model.countDocuments()).toBe(1);
      expect(String(second._id)).toBe(String(first._id));
      expect(second.hero?.title.en).toBe('One');
    });

    it('starts switched off, as a Draft, with clubs hidden', async () => {
      const saved = await service.saveDraft({ hero: hero('One') }, actor);

      expect(saved.isActive).toBe(false);
      expect(saved.publicationState).toBe('Draft');
      expect(saved.hiddenSections).toEqual(['clubs']);
      expect(saved.sectionOrder).toEqual([...ATHLETICS_SECTION_KEYS]);
    });

    it('keeps the founding year and the FAQ ids across saves', async () => {
      const first = await service.saveDraft({ whatIs: { ...whatIs, foundingYear: 1980 }, faq: [{ question: pair('Q'), answer: pair('A') }] }, actor);
      const faqId = idOf(first.faq[0]);

      const second = await service.saveDraft({ whatIs, faq: [{ _id: faqId, question: pair('Q2'), answer: pair('A2') }] }, actor);

      expect(second.whatIs?.foundingYear).toBe(1980);
      expect(idOf(second.faq[0])).toBe(faqId);
    });
  });

  it('a restore cannot change isActive', async () => {
    await service.saveDraft({ hero: hero('Old'), whatIs }, actor);
    await publish();
    await service.saveDraft({ hero: hero('New') }, actor);
    await switchOn();

    // PublishingService.restore: $set the snapshot minus _id and timestamps.
    const { _id, createdAt, updatedAt, ...content } = snapshot ?? {};
    void createdAt;
    void updatedAt;
    expect(content).not.toHaveProperty('isActive');
    await model.updateOne({ _id: _id as Types.ObjectId }, { $set: content });

    const row = await model.findOne().select('+isActive').lean();
    expect(row?.hero?.title).toEqual(pair('Old'));
    expect(row?.isActive).toBe(true);
  });

  describe('request body', () => {
    // The app's global pipe (main.ts / test-app.ts).
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const validate = (body: unknown) => pipe.transform(body, { type: 'body', metatype: UpdateAthleticsPageDto });

    // Unknown section keys, an order missing a key, an unknown body key, and null on a section.
    it.each([
      { hiddenSections: ['clubs', 'news'] },
      { sectionOrder: ['whatIs', 'disciplines', 'ages', 'start', 'clubs', 'news'] },
      { sectionOrder: ['whatIs', 'disciplines', 'ages', 'start', 'clubs'] },
      { news: [] },
      { hero: null },
    ])('refuses %j', async (body) => {
      await expect(validate(body)).rejects.toThrow(BadRequestException);
    });

    it('accepts a known hidden subset', async () => {
      await expect(validate({ hiddenSections: ['clubs', 'faq'] })).resolves.toBeInstanceOf(UpdateAthleticsPageDto);
    });
  });
});
