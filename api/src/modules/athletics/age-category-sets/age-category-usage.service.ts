import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Discipline } from '../disciplines/schemas/discipline.schema.js';
import type { DisciplineDocument } from '../disciplines/schemas/discipline.schema.js';

/**
 * Which age-category codes something else still points at.
 *
 * The hook behind `ageCategoryInUse` (409). A competition names its youngest
 * category by code (`U16`), not by row id, so removing or renaming a code a
 * competition uses would leave that competition pointing at nothing.
 *
 * Competitions live embedded in `disciplines` (Phase 1 Task 5). Read from the
 * stored rows of live disciplines — the drafts editors work on — not from
 * published snapshots: a published competition still naming a code is
 * corrected by editing and republishing its discipline, and the draft is
 * where that edit happens.
 */
@Injectable()
export class AgeCategoryUsageService {
  constructor(@InjectModel(Discipline.name) private readonly disciplineModel: Model<DisciplineDocument>) {}

  /** The subset of `codes` still in use, in the order given. */
  async codesInUse(codes: readonly string[]): Promise<string[]> {
    if (codes.length === 0) {
      return [];
    }
    const used = await this.disciplineModel
      .distinct('competitions.minAgeCategoryCode', {
        archivedAt: null,
        'competitions.minAgeCategoryCode': { $in: [...codes] },
      })
      .exec();
    const usedSet = new Set(used.map(String));
    return codes.filter((code) => usedSet.has(code));
  }
}
