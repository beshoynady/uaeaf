import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { QueryFilter, UpdateQuery } from 'mongoose';
import { BaseRepository } from '../../../common/repositories/base.repository.js';
import { AgeCategorySet } from './schemas/age-category-set.schema.js';
import type { AgeCategorySetDocument } from './schemas/age-category-set.schema.js';
import { Season } from '../../media-center/seasons/schemas/season.schema.js';
import type { SeasonDocument } from '../../media-center/seasons/schemas/season.schema.js';

/**
 * Implements: `ageCategorySets` collection, Domain 3 — Athletics.
 *
 * Reads `seasons` directly, for two facts only: whether a season exists, and
 * which one is current. The seasons module exports a service that answers
 * neither without loading whole documents through its public projections, and
 * importing it would pull albums and videos in for the sake of one `exists`.
 */
@Injectable()
export class AgeCategorySetsRepository extends BaseRepository<AgeCategorySetDocument> {
  constructor(
    @InjectModel(AgeCategorySet.name) model: Model<AgeCategorySetDocument>,
    @InjectModel(Season.name) private readonly seasonModel: Model<SeasonDocument>,
  ) {
    super(model);
  }

  /** The live set of one season, or `null`. At most one exists (partial
   *  unique index on `seasonId`). */
  async findBySeason(seasonId: string | Types.ObjectId): Promise<AgeCategorySetDocument | null> {
    return this.findOne({ seasonId: new Types.ObjectId(String(seasonId)) } as QueryFilter<AgeCategorySetDocument>);
  }

  /** The admin listing, newest first; narrowed to one season when asked. */
  async list(seasonId?: string): Promise<AgeCategorySetDocument[]> {
    const filter = seasonId ? { seasonId: new Types.ObjectId(seasonId), archivedAt: null } : { archivedAt: null };
    return this.model
      .find(filter as QueryFilter<AgeCategorySetDocument>)
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Writes the draft only while the set is still live, in one statement.
   *
   * `updateById` would also write an archived row: between the read that
   * validated this save and the write, another request may archive the set,
   * and the write would then change a record nobody can see.
   */
  async updateLive(id: string, update: UpdateQuery<AgeCategorySetDocument>): Promise<AgeCategorySetDocument | null> {
    return this.model
      .findOneAndUpdate({ _id: id, archivedAt: null } as QueryFilter<AgeCategorySetDocument>, update, {
        returnDocument: 'after',
      })
      .exec();
  }

  /** Whether a live (not archived) season has this id. */
  async seasonExists(seasonId: string): Promise<boolean> {
    return (await this.seasonModel.exists({ _id: seasonId, archivedAt: null }).exec()) !== null;
  }

  /** The season marked current, or `null` when none is. Its own publication
   *  state is not consulted: the season page and the age categories are
   *  published separately. */
  async findCurrentSeasonId(): Promise<Types.ObjectId | null> {
    const season = await this.seasonModel
      .findOne({ isCurrent: true, archivedAt: null })
      .select('_id')
      .lean<{ _id: Types.ObjectId }>()
      .exec();
    return season?._id ?? null;
  }
}
