import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AgeCategorySet, AgeCategorySetSchema } from './schemas/age-category-set.schema.js';
import { AgeCategorySetsRepository } from './age-category-sets.repository.js';
import { AgeCategorySetsService } from './age-category-sets.service.js';
import { AgeCategorySetsController } from './age-category-sets.controller.js';
import { AgeCategoryUsageService } from './age-category-usage.service.js';
import { PublicationsModule } from '../../workflow/publications/publications.module.js';
import { RevisionsModule } from '../../workflow/revisions/revisions.module.js';
import { PublishingModule } from '../../workflow/publishing/publishing.module.js';
import { Season, SeasonSchema } from '../../media-center/seasons/schemas/season.schema.js';

/**
 * `Season` is registered here only to be read (does it exist, which is
 * current). Registering the same model+schema pair in a second module's
 * `forFeature()` is safe — Mongoose reuses the compiled model for a given
 * connection+name while the schema instance is reference-identical — and the
 * About page module does the same for the records it counts.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AgeCategorySet.name, schema: AgeCategorySetSchema },
      { name: Season.name, schema: SeasonSchema },
    ]),
    PublicationsModule,
    RevisionsModule,
    PublishingModule,
  ],
  controllers: [AgeCategorySetsController],
  providers: [AgeCategorySetsRepository, AgeCategorySetsService, AgeCategoryUsageService],
  exports: [AgeCategorySetsService],
})
export class AgeCategorySetsModule {}
