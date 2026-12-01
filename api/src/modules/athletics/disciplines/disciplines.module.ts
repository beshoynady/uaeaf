import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Discipline, DisciplineSchema } from './schemas/discipline.schema.js';
import { DisciplinesRepository } from './disciplines.repository.js';
import { DisciplinesService } from './disciplines.service.js';
import { DisciplinesController } from './disciplines.controller.js';
import { PublicationsModule } from '../../workflow/publications/publications.module.js';
import { RevisionsModule } from '../../workflow/revisions/revisions.module.js';
import { PublishingModule } from '../../workflow/publishing/publishing.module.js';
import { MediaAssetsModule } from '../../media-center/media-assets/media-assets.module.js';
import { AgeCategorySetsModule } from '../age-category-sets/age-category-sets.module.js';
import { Athlete, AthleteSchema } from '../../people-organizations/athletes/schemas/athlete.schema.js';
import { Coach, CoachSchema } from '../../people-organizations/coaches/schemas/coach.schema.js';
import { Official, OfficialSchema } from '../../people-organizations/officials/schemas/official.schema.js';
import {
  AthleteCoachHistory,
  AthleteCoachHistorySchema,
} from '../../people-organizations/athlete-coach-history/schemas/athlete-coach-history.schema.js';

/**
 * The four people collections are registered here only to be counted, for
 * the archive refusal. Registering the same model+schema pair in a second
 * module's `forFeature()` is safe — Mongoose reuses the compiled model while
 * the schema instance is reference-identical — and the About page module does
 * the same; importing the owning modules would pull their controllers and
 * services in for the sake of an `exists`.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Discipline.name, schema: DisciplineSchema },
      { name: Athlete.name, schema: AthleteSchema },
      { name: Coach.name, schema: CoachSchema },
      { name: Official.name, schema: OfficialSchema },
      { name: AthleteCoachHistory.name, schema: AthleteCoachHistorySchema },
    ]),
    PublicationsModule,
    RevisionsModule,
    PublishingModule,
    MediaAssetsModule,
    // The current season's categories, which `minAgeCategoryCode` must name.
    AgeCategorySetsModule,
  ],
  controllers: [DisciplinesController],
  providers: [DisciplinesRepository, DisciplinesService],
  exports: [DisciplinesService],
})
export class DisciplinesModule {}
