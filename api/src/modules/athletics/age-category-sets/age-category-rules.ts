/**
 * The API's copy of the age-category rules (Phase 1, Task 3).
 *
 * The dashboard and the public site read the same rules from
 * `@uaeaf/content/athletics` (`age.ts`). The API cannot import that workspace
 * (its compiled root is `src`), so the block between the RULE markers is
 * repeated here byte for byte, and a test comparing the two texts fails the
 * day the two copies disagree (the `sponsorship-window.util.ts` pattern).
 * Edit the shared file first, then paste the block here unchanged.
 */

// RULE-START
export type AgeBasis = "AgeAtDate" | "BirthDateRange";

export type AgeCategoryRow = {
  code: string;
  minAge: number | null;
  maxAge: number | null;
  bornFrom: string | null;
  bornTo: string | null;
};

/** Inclusive on both ends; null means open-ended. Dates are 'YYYY-MM-DD'. */
export type BirthRange = { from: string | null; to: string | null };

type Ymd = { y: number; m: number; d: number };

const parseYmd = (iso: string): Ymd => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
};

const pad = (n: number, width: number) => String(n).padStart(width, "0");

const formatYmd = ({ y, m, d }: Ymd) => `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Same month and day `years` earlier; 29 February falls back to 28 February. */
const minusYears = (iso: string, years: number): string => {
  const { y, m, d } = parseYmd(iso);
  const ty = y - years;
  return formatYmd({ y: ty, m, d: Math.min(d, daysInMonth(ty, m)) });
};

const addDays = (iso: string, days: number): string => {
  const { y, m, d } = parseYmd(iso);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return formatYmd({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
};

/**
 * Birth-date window of a row. For 'AgeAtDate', minAge and maxAge are
 * completed ages, inclusive, at the reference date. Without a reference date
 * the window is open on both sides.
 */
export const birthRangeOf = (
  basis: AgeBasis,
  row: AgeCategoryRow,
  referenceDate: string | null,
): BirthRange => {
  if (basis === "BirthDateRange") {
    return { from: row.bornFrom, to: row.bornTo };
  }
  if (!referenceDate) {
    return { from: null, to: null };
  }
  return {
    from: row.maxAge === null ? null : addDays(minusYears(referenceDate, row.maxAge + 1), 1),
    to: row.minAge === null ? null : minusYears(referenceDate, row.minAge),
  };
};

type CodedRange = { code: string; range: BirthRange };

const startsBeforeOrAtEnd = (from: string | null, to: string | null) =>
  from === null || to === null || from <= to;

/** Pairs whose ranges share at least one day, in input order. */
export const findOverlaps = (ranges: CodedRange[]): [string, string][] => {
  const pairs: [string, string][] = [];
  for (let i = 0; i < ranges.length; i += 1) {
    for (let j = i + 1; j < ranges.length; j += 1) {
      const a = ranges[i].range;
      const b = ranges[j].range;
      if (startsBeforeOrAtEnd(a.from, b.to) && startsBeforeOrAtEnd(b.from, a.to)) {
        pairs.push([ranges[i].code, ranges[j].code]);
      }
    }
  }
  return pairs;
};

/**
 * Uncovered stretches between ranges, oldest births first. Each gap is the
 * pair [code before the gap, code after it] in birth-date order. The open
 * ends (before the first range, after the last) are not gaps.
 */
export const findGaps = (ranges: CodedRange[]): [string, string][] => {
  const sorted = [...ranges].sort((a, b) => {
    if (a.range.from === b.range.from) return 0;
    if (a.range.from === null) return -1;
    if (b.range.from === null) return 1;
    return a.range.from < b.range.from ? -1 : 1;
  });
  const gaps: [string, string][] = [];
  let reach: { code: string; to: string } | null = null;
  for (const { code, range } of sorted) {
    if (reach && range.from !== null && range.from > addDays(reach.to, 1)) {
      gaps.push([reach.code, code]);
    }
    // An open-ended range covers everything after it: no later gap is possible.
    if (range.to === null) break;
    if (!reach || range.to > reach.to) {
      reach = { code, to: range.to };
    }
  }
  return gaps;
};

/** Codes (row order) whose birth window touches any day of `year`. */
export const categoriesForBirthYear = (
  basis: AgeBasis,
  rows: AgeCategoryRow[],
  referenceDate: string | null,
  year: number,
): string[] => {
  const yearStart = `${pad(year, 4)}-01-01`;
  const yearEnd = `${pad(year, 4)}-12-31`;
  return rows
    .filter((row) => {
      const { from, to } = birthRangeOf(basis, row, referenceDate);
      return (from === null || from <= yearEnd) && (to === null || to >= yearStart);
    })
    .map((row) => row.code);
};

const EASTERN_ARABIC_ZERO = 0x06f0;
const ARABIC_INDIC_ZERO = 0x0660;

/** Birth year typed by a person: Latin, Arabic-Indic or Eastern digits. */
export const parseBirthYear = (input: string, currentYear: number): number | null => {
  const latin = input
    .trim()
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - ARABIC_INDIC_ZERO))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - EASTERN_ARABIC_ZERO));
  if (!/^\d+$/.test(latin)) return null;
  const year = Number(latin);
  return year >= 1900 && year <= currentYear ? year : null;
};
// RULE-END
