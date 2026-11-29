import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { QueryFilter, UpdateQuery } from 'mongoose';
import { BaseRepository } from '../../../common/repositories/base.repository.js';
import { Discipline, DISCIPLINE_OPERATIONAL_FIELDS } from './schemas/discipline.schema.js';
import type { DisciplineDocument } from './schemas/discipline.schema.js';
import { Athlete } from '../../people-organizations/athletes/schemas/athlete.schema.js';
import { Coach } from '../../people-organizations/coaches/schemas/coach.schema.js';
import { Official } from '../../people-organizations/officials/schemas/official.schema.js';
import { AthleteCoachHistory } from '../../people-organizations/athlete-coach-history/schemas/athlete-coach-history.schema.js';

type Filter = QueryFilter<DisciplineDocument>;

/** Implements: disciplines collection, Domain 3.
 *
 *  Every competition write is ONE statement against the discipline row —
 *  `$push`, a positional `$set` through `arrayFilters`, `$pull`, or a
 *  pipeline that reorders the stored array server-side — never a read of the
 *  whole array followed by a write of it. Two tabs editing two different
 *  competitions of the same discipline would otherwise each write back the
 *  array as they last read it, and the second save would erase the first
 *  (plan, Review Focus 5). Each answers `null` when its filter matched
 *  nothing; the service then works out which condition failed.
 *
 *  The four people collections are registered here only to be counted, for
 *  the archive refusal (`disciplineInUse`). */
@Injectable()
export class DisciplinesRepository extends BaseRepository<DisciplineDocument> {
  constructor(
    @InjectModel(Discipline.name) model: Model<DisciplineDocument>,
    @InjectModel(Athlete.name) private readonly athleteModel: Model<unknown>,
    @InjectModel(Coach.name) private readonly coachModel: Model<unknown>,
    @InjectModel(Official.name) private readonly officialModel: Model<unknown>,
    @InjectModel(AthleteCoachHistory.name) private readonly athleteCoachHistoryModel: Model<unknown>,
  ) {
    super(model);
  }

  /** Every live discipline with its operational fields, in public order:
   *  `displayOrder` first (unset last), then slug. */
  async findAllWithOperational(): Promise<DisciplineDocument[]> {
    const rows = await this.model.find({ archivedAt: null } as Filter).select(DISCIPLINE_OPERATIONAL_FIELDS).exec();
    return rows.sort((a, b) => {
      const byOrder = (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER);
      return byOrder !== 0 ? byOrder : a.slug.localeCompare(b.slug);
    });
  }

  async findByIdWithOperational(id: string): Promise<DisciplineDocument | null> {
    return this.model
      .findOne({ _id: id, archivedAt: null } as Filter)
      .select(DISCIPLINE_OPERATIONAL_FIELDS)
      .exec();
  }

  /** Live disciplines a visitor may see at all (`isVisible` is not `false` —
   *  a row from before the field existed counts as visible). */
  async findVisibleWithOperational(): Promise<DisciplineDocument[]> {
    return (await this.findAllWithOperational()).filter((row) => row.isVisible !== false);
  }

  /** The base write, narrowed to a live row and answering the operational
   *  fields too, so the dashboard's switches survive a content save. */
  override async updateById(id: string, update: UpdateQuery<DisciplineDocument>): Promise<DisciplineDocument | null> {
    return this.model
      .findOneAndUpdate({ _id: id, archivedAt: null } as Filter, update, { returnDocument: 'after' })
      .select(DISCIPLINE_OPERATIONAL_FIELDS)
      .exec();
  }

  /** One statement on a live row, answering it with its operational fields. */
  async updateLive(filter: Filter, update: UpdateQuery<DisciplineDocument>, arrayFilters?: Record<string, unknown>[]) {
    return this.model
      .findOneAndUpdate({ ...filter, archivedAt: null } as Filter, update, {
        returnDocument: 'after',
        runValidators: true,
        ...(arrayFilters ? { arrayFilters } : {}),
      })
      .select(DISCIPLINE_OPERATIONAL_FIELDS)
      .exec();
  }

  /**
   * Reorders `competitions` to `ids` in one statement, reading the stored
   * array on the server, so a field edit landing at the same moment is kept.
   * Matches only while the stored ids are exactly `ids` (same size, all
   * present); `null` otherwise.
   */
  async reorderCompetitions(id: string, ids: readonly string[], updatedBy: Types.ObjectId) {
    const objectIds = ids.map((value) => new Types.ObjectId(value));
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          archivedAt: null,
          competitions: { $size: objectIds.length },
          ...(objectIds.length > 0 ? { 'competitions._id': { $all: objectIds } } : {}),
        } as Filter,
        [
          {
            $set: {
              updatedBy,
              competitions: {
                $map: {
                  input: objectIds,
                  as: 'wanted',
                  in: { $first: { $filter: { input: '$competitions', cond: { $eq: ['$$this._id', '$$wanted'] } } } },
                },
              },
            },
          },
        ],
        { returnDocument: 'after', updatePipeline: true },
      )
      .select(DISCIPLINE_OPERATIONAL_FIELDS)
      .exec();
  }

  /** Sets `displayOrder` = position + 1 for each id, in one bulk write. */
  async setDisplayOrder(ids: readonly string[], updatedBy: Types.ObjectId): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.model.bulkWrite(
      ids.map((value, index) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(value), archivedAt: null },
          update: { $set: { displayOrder: index + 1, updatedBy } },
        },
      })),
    );
  }

  /** Ids of every live discipline. */
  async liveIds(): Promise<string[]> {
    const rows = await this.model.find({ archivedAt: null } as Filter).select('_id').lean<{ _id: Types.ObjectId }[]>().exec();
    return rows.map((row) => row._id.toString());
  }

  /** Which live people records still point at this discipline, each named
   *  with whether any exist. */
  async referrersOf(id: string): Promise<string[]> {
    const disciplineId = new Types.ObjectId(id);
    const [athletes, coaches, officials, coachHistory] = await Promise.all([
      this.athleteModel.exists({ disciplineIds: disciplineId, archivedAt: null }).exec(),
      this.coachModel.exists({ disciplineIds: disciplineId, archivedAt: null }).exec(),
      this.officialModel.exists({ disciplineIds: disciplineId, archivedAt: null }).exec(),
      this.athleteCoachHistoryModel.exists({ disciplineId, archivedAt: null }).exec(),
    ]);
    return [
      athletes ? 'athletes' : null,
      coaches ? 'coaches' : null,
      officials ? 'officials' : null,
      coachHistory ? 'athleteCoachHistory' : null,
    ].filter((name): name is string => name !== null);
  }
}
