import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AthleticsPage, AthleticsPageSchema } from './schemas/athletics-page.schema.js';
import { AthleticsPageRepository } from './athletics-page.repository.js';
import { AthleticsPageService } from './athletics-page.service.js';
import { AthleticsPageController } from './athletics-page.controller.js';
import { PublicationsModule } from '../../workflow/publications/publications.module.js';
import { RevisionsModule } from '../../workflow/revisions/revisions.module.js';
import { PublishingModule } from '../../workflow/publishing/publishing.module.js';
import { MediaAssetsModule } from '../../media-center/media-assets/media-assets.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: AthleticsPage.name, schema: AthleticsPageSchema }]),
    PublicationsModule,
    RevisionsModule,
    PublishingModule,
    MediaAssetsModule,
  ],
  controllers: [AthleticsPageController],
  providers: [AthleticsPageRepository, AthleticsPageService],
  exports: [AthleticsPageService],
})
export class AthleticsPageModule {}
