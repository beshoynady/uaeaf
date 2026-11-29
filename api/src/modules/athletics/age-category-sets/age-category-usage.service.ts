import { Injectable } from '@nestjs/common';

/**
 * Which age-category codes something else still points at.
 *
 * The hook behind `ageCategoryInUse` (409). A competition names its youngest
 * category by code (`U16`), not by row id, so removing or renaming a code a
 * competition uses would leave that competition pointing at nothing.
 *
 * Competitions do not exist yet: they arrive embedded in `disciplines` in
 * Phase 1 Task 5, which fills this method in (reading
 * `disciplines.competitions`). Until then nothing can use a code, so the
 * answer is always empty, and every caller is already wired to refuse on a
 * non-empty one.
 */
@Injectable()
export class AgeCategoryUsageService {
  /** The subset of `codes` still in use, in the order given. */
  async codesInUse(codes: readonly string[]): Promise<string[]> {
    if (codes.length === 0) {
      return [];
    }
    return [];
  }
}
