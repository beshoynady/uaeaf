/**
 * Age-category rules shared by the dashboard editor and the public site
 * (the `@uaeaf/content` pattern, ADR-0083). The API keeps a verbatim copy of
 * the rule block in `age.ts`.
 */
export {
  birthRangeOf,
  categoriesForBirthYear,
  findGaps,
  findOverlaps,
  parseBirthYear,
} from "./age";
export type { AgeBasis, AgeCategoryRow, BirthRange } from "./age";
export {
  DISCIPLINE_ICON_KEYS,
  DISCIPLINE_ICON_PATHS,
  MEASUREMENT_ICON_PATHS,
  disciplineIconPath,
} from "./icons";
export type { CompetitionMeasurement, DisciplineIconKey } from "./icons";
