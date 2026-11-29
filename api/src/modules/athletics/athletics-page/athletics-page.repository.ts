import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { QueryFilter, UpdateQuery } from 'mongoose';
import { BaseRepository } from '../../../common/repositories/base.repository.js';
import { AthleticsPage } from './schemas/athletics-page.schema.js';
import type { AthleticsPageDocument } from './schemas/athletics-page.schema.js';

type Filter = QueryFilter<AthleticsPageDocument>;

/** Implements: `athleticsPage` collection, Domain 3 — Athletics. One row.
 *  `findOneWithActivation` (the dashboard's read and the public read) is
 *  inherited from `BaseRepository`. */
@Injectable()
export class AthleticsPageRepository extends BaseRepository<AthleticsPageDocument> {
  constructor(@InjectModel(AthleticsPage.name) model: Model<AthleticsPageDocument>) {
    super(model);
  }

  /**
   * Writes the draft into the one live row, creating it on the first save —
   * in one statement, so the first save cannot race a separate "does it
   * exist?" read into two rows. Defaults (`isActive: false`, `hiddenSections:
   * ['clubs']`, the full `sectionOrder`, `Draft`) are written on insert.
   */
  async upsertDraft(update: UpdateQuery<AthleticsPageDocument>): Promise<AthleticsPageDocument> {
    return this.model
      .findOneAndUpdate({ archivedAt: null } as Filter, update, {
        upsert: true,
        returnDocument: 'after',
        setDefaultsOnInsert: true,
      })
      .select('+isActive')
      .orFail()
      .exec();
  }

  /** The switch alone, on the named live row, answered with `isActive`. */
  async setActive(id: string, update: UpdateQuery<AthleticsPageDocument>): Promise<AthleticsPageDocument | null> {
    return this.model
      .findOneAndUpdate({ _id: id, archivedAt: null } as Filter, update, { returnDocument: 'after' })
      .select('+isActive')
      .exec();
  }
}
