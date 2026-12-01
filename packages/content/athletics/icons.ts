/**
 * Discipline and measurement icons, vendored from the approved design
 * `docs/design-specs/athletics/html/Learn.dc.html` (owner decision 12).
 * One source for the dashboard's icon picker and the public site.
 *
 * Draw each path in a 24×24 viewBox, `fill="none"`, `stroke="currentColor"`,
 * round caps and joins; the design uses stroke-width 1.8 at 22px and 2 at 15px.
 */

/** The seven World Athletics discipline groups. `Discipline.iconKey` holds one of these. */
export const DISCIPLINE_ICON_KEYS = [
  "track",
  "jumps",
  "throws",
  "combined",
  "road",
  "walk",
  "cross-country",
] as const;

export type DisciplineIconKey = (typeof DISCIPLINE_ICON_KEYS)[number];

const POINTS_PATH = "M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z";

export const DISCIPLINE_ICON_PATHS: Record<DisciplineIconKey, string> = {
  track: "M4 18c3-6 13-6 16 0M6 14c2.5-4 9.5-4 12 0M12 5v3",
  jumps: "M4 19h16M6 15c3-8 9-8 12-3",
  throws: "M5 19l6-6M11 13l8-8M15 5h4v4",
  combined: POINTS_PATH,
  road: "M8 21l2-18M16 21l-2-18M12 6v2M12 11v2M12 16v2",
  walk: "M13 4a2 2 0 1 0 0 .1M9 21l2-6 3 2v4M11 15l1-5 3 3h3",
  "cross-country": "M3 19l5-8 4 5 3-4 6 7z",
};

/** An `iconKey` stored before this list existed draws nothing rather than a wrong icon. */
export const disciplineIconPath = (key: string): string | null =>
  (DISCIPLINE_ICON_PATHS as Record<string, string>)[key] ?? null;

export type CompetitionMeasurement = "Time" | "DistanceHeight" | "Points";

export const MEASUREMENT_ICON_PATHS: Record<CompetitionMeasurement, string> = {
  Time: "M12 5a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 9v4l3 2M9 2h6",
  DistanceHeight: "M3 17h18M6 17v-3M10 17v-5M14 17v-3M18 17v-5",
  Points: POINTS_PATH,
};
