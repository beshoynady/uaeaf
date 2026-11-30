import { birthRangeOf, findGaps, findOverlaps } from "@uaeaf/content/athletics";
import type { AgeBasis, AgeCategoryRow, BirthRange } from "@uaeaf/content/athletics";
import type { LocalizedText } from "@/lib/api/types";

/**
 * The age-category set as the editor holds it (dash-04 / dash-04b).
 *
 * Client-safe: no server imports, so the editor and the loader share one
 * reading of the API's shape (api-contracts §3). The rules themselves —
 * a row's birth window, overlaps, gaps — are `@uaeaf/content/athletics`,
 * the same code the public calculator runs, never restated here.
 */

export const AGE_BASES = ["AgeAtDate", "BirthDateRange"] as const satisfies readonly AgeBasis[];

/** One stored row, as `GET /age-category-sets` returns it. */
export interface AgeCategory {
  id: string;
  name: LocalizedText;
  code: string;
  minAge: number | null;
  maxAge: number | null;
  bornFrom: string | null;
  bornTo: string | null;
}

/** A set as the admin screen reads it. */
export interface AdminAgeCategorySet {
  id: string;
  seasonId: string;
  basis: AgeBasis;
  referenceDate: string | null;
  categories: AgeCategory[];
  publicationState: string;
  updatedAt: string | null;
}

/** A season as the picker offers it. */
export interface SeasonOption {
  id: string;
  name: LocalizedText;
  isCurrent: boolean;
  startDate: string | null;
}

type Row = Record<string, unknown>;

const record = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;

const text = (value: unknown): string => (typeof value === "string" ? value : "");

const idOf = (row: Row): string | null => {
  const id = row._id ?? row.id;
  return typeof id === "string" && id.length > 0 ? id : null;
};

const nameOf = (value: unknown): LocalizedText => {
  const name = record(value);
  return { ar: text(name?.ar), en: text(name?.en) };
};

const numberOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

const dateOrNull = (value: unknown): string | null =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

export const toAgeCategorySet = (raw: unknown): AdminAgeCategorySet | null => {
  const row = record(raw);
  if (!row) return null;
  const id = idOf(row);
  const seasonId = typeof row.seasonId === "string" ? row.seasonId : null;
  if (!id || !seasonId) return null;
  const categories = Array.isArray(row.categories) ? row.categories : [];
  return {
    id,
    seasonId,
    basis: row.basis === "BirthDateRange" ? "BirthDateRange" : "AgeAtDate",
    referenceDate: dateOrNull(row.referenceDate),
    categories: categories.flatMap((entry): AgeCategory[] => {
      const category = record(entry);
      if (!category) return [];
      return [
        {
          id: idOf(category) ?? "",
          name: nameOf(category.name),
          code: text(category.code),
          minAge: numberOrNull(category.minAge),
          maxAge: numberOrNull(category.maxAge),
          bornFrom: dateOrNull(category.bornFrom),
          bornTo: dateOrNull(category.bornTo),
        },
      ];
    }),
    publicationState: typeof row.publicationState === "string" ? row.publicationState : "Draft",
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
  };
};

export const toAgeCategorySets = (raw: unknown): AdminAgeCategorySet[] =>
  Array.isArray(raw) ? raw.flatMap((entry) => toAgeCategorySet(entry) ?? []) : [];

/** Seasons from the admin list (`_id`) or the public archive (`id`). */
export const toSeasonOptions = (raw: unknown): SeasonOption[] =>
  (Array.isArray(raw) ? raw : []).flatMap((entry): SeasonOption[] => {
    const row = record(entry);
    const id = row ? idOf(row) : null;
    if (!row || !id) return [];
    return [
      {
        id,
        name: nameOf(row.name),
        isCurrent: row.isCurrent === true,
        startDate: typeof row.startDate === "string" ? row.startDate : null,
      },
    ];
  });

/** Most recently started first; a season with no start sorts last. */
export const byNewestStart = (a: SeasonOption, b: SeasonOption): number =>
  (b.startDate ? Date.parse(b.startDate) : -Infinity) - (a.startDate ? Date.parse(a.startDate) : -Infinity);

// ── The draft ──────────────────────────────────────────────────────────────

/** One row as typed. Numbers stay strings until the save builds the body, so
 *  a half-typed value is never silently turned into something else. */
export interface CategoryDraft {
  /** Stable React key, also for rows not yet saved. */
  key: string;
  /** The stored row's id, kept on save. Absent for a new row. */
  id: string | null;
  nameAr: string;
  nameEn: string;
  code: string;
  minAge: string;
  maxAge: string;
  bornFrom: string;
  bornTo: string;
}

export interface AgeCategoryDraft {
  basis: AgeBasis;
  referenceDate: string;
  categories: CategoryDraft[];
}

let keySeed = 0;
/** A key for a row made in the browser — added or copied. Never called while
 *  the server renders, so the ids built from it cannot differ across
 *  hydration. */
export const newRowKey = (): string => {
  keySeed += 1;
  return `age-row-new-${keySeed}`;
};

const toCategoryDraft = (category: AgeCategory, key: string, keepId: boolean): CategoryDraft => ({
  key,
  id: keepId && category.id ? category.id : null,
  nameAr: category.name.ar,
  nameEn: category.name.en,
  code: category.code,
  minAge: category.minAge === null ? "" : String(category.minAge),
  maxAge: category.maxAge === null ? "" : String(category.maxAge),
  bornFrom: category.bornFrom ?? "",
  bornTo: category.bornTo ?? "",
});

export const draftFromSet = (set: AdminAgeCategorySet): AgeCategoryDraft => ({
  basis: set.basis,
  referenceDate: set.referenceDate ?? "",
  // Keyed by the stored id (or position), not by a counter: this runs while
  // the server renders, and the row keys become element ids.
  categories: set.categories.map((category, index) =>
    toCategoryDraft(category, category.id ? `age-row-${category.id}` : `age-row-at-${index}`, true),
  ),
});

/** Another season's set as new rows of this one: no ids, so nothing of the
 *  source is touched when this draft is saved. */
export const draftCopiedFrom = (source: AdminAgeCategorySet): AgeCategoryDraft => ({
  basis: source.basis,
  referenceDate: source.referenceDate ?? "",
  categories: source.categories.map((category) => toCategoryDraft(category, newRowKey(), false)),
});

export const emptyCategory = (): CategoryDraft => ({
  key: newRowKey(),
  id: null,
  nameAr: "",
  nameEn: "",
  code: "",
  minAge: "",
  maxAge: "",
  bornFrom: "",
  bornTo: "",
});

/** `""` is open-ended; anything else must be a whole number from 0. */
const ageOf = (value: string): number | null | "invalid" => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  return Number(trimmed);
};

const dayOf = (value: string): string | null => dateOrNull(value.trim());

/** The row as the shared rules read it, or `null` while a bound is unreadable. */
export const ruleRowOf = (draft: AgeCategoryDraft, row: CategoryDraft): AgeCategoryRow | null => {
  if (draft.basis === "AgeAtDate") {
    const minAge = ageOf(row.minAge);
    const maxAge = ageOf(row.maxAge);
    if (minAge === "invalid" || maxAge === "invalid") return null;
    return { code: row.code.trim(), minAge, maxAge, bornFrom: null, bornTo: null };
  }
  if ((row.bornFrom.trim() && !dayOf(row.bornFrom)) || (row.bornTo.trim() && !dayOf(row.bornTo))) return null;
  return { code: row.code.trim(), minAge: null, maxAge: null, bornFrom: dayOf(row.bornFrom), bornTo: dayOf(row.bornTo) };
};

const referenceOf = (draft: AgeCategoryDraft): string | null => dayOf(draft.referenceDate);

/** The birth window a row means, or `null` when it cannot be worked out yet
 *  (an unreadable bound, both bounds empty, or no reference date). */
export const birthWindowOf = (draft: AgeCategoryDraft, row: CategoryDraft): BirthRange | null => {
  const rule = ruleRowOf(draft, row);
  if (!rule) return null;
  const empty =
    draft.basis === "AgeAtDate" ? rule.minAge === null && rule.maxAge === null : rule.bornFrom === null && rule.bornTo === null;
  if (empty) return null;
  if (draft.basis === "AgeAtDate" && !referenceOf(draft)) return null;
  return birthRangeOf(draft.basis, rule, referenceOf(draft));
};

/** The rows the overlap and gap checks can read, by code. */
const codedWindows = (draft: AgeCategoryDraft) =>
  draft.categories.flatMap((row) => {
    const range = birthWindowOf(draft, row);
    return range && !isInverted(draft, row) ? [{ code: row.code.trim() || "?", range }] : [];
  });

const isInverted = (draft: AgeCategoryDraft, row: CategoryDraft): boolean => {
  const rule = ruleRowOf(draft, row);
  if (!rule) return false;
  return draft.basis === "AgeAtDate"
    ? rule.minAge !== null && rule.maxAge !== null && rule.minAge > rule.maxAge
    : rule.bornFrom !== null && rule.bornTo !== null && rule.bornFrom > rule.bornTo;
};

export const overlapsOf = (draft: AgeCategoryDraft): [string, string][] => findOverlaps(codedWindows(draft));

export const gapsOf = (draft: AgeCategoryDraft): [string, string][] => findGaps(codedWindows(draft));

/** Rows with no upper age (no earliest birth date) and no lower age (no
 *  latest birth date): allowed, and worth a second look. */
export const openEndsOf = (draft: AgeCategoryDraft): { noUpper: CategoryDraft[]; noLower: CategoryDraft[] } => {
  const readable = draft.categories.filter((row) => birthWindowOf(draft, row) !== null);
  return {
    noUpper: readable.filter((row) => birthWindowOf(draft, row)?.from === null),
    noLower: readable.filter((row) => birthWindowOf(draft, row)?.to === null),
  };
};

/** The ages the rows span under `AgeAtDate`, for "no gap between 12 and 20". */
export const ageSpanOf = (draft: AgeCategoryDraft): { from: number; to: number } | null => {
  if (draft.basis !== "AgeAtDate") return null;
  const ages = draft.categories.flatMap((row) => {
    const rule = ruleRowOf(draft, row);
    return rule ? [rule.minAge, rule.maxAge].filter((age): age is number => age !== null) : [];
  });
  return ages.length >= 2 ? { from: Math.min(...ages), to: Math.max(...ages) } : null;
};

// ── Problems, judged at the save press ────────────────────────────────────

export type RowProblemCode = "nameRequired" | "codeRequired" | "boundsRequired" | "boundsInvalid" | "boundsInverted";

export interface DraftProblems {
  referenceRequired: boolean;
  rows: Map<string, RowProblemCode>;
  duplicateCodes: string[];
  overlaps: [string, string][];
}

export const draftProblems = (draft: AgeCategoryDraft): DraftProblems => {
  const rows = new Map<string, RowProblemCode>();
  for (const row of draft.categories) {
    const rule = ruleRowOf(draft, row);
    if (!row.nameAr.trim() || !row.nameEn.trim()) rows.set(row.key, "nameRequired");
    else if (!row.code.trim()) rows.set(row.key, "codeRequired");
    else if (!rule) rows.set(row.key, "boundsInvalid");
    else if (
      draft.basis === "AgeAtDate" ? rule.minAge === null && rule.maxAge === null : rule.bornFrom === null && rule.bornTo === null
    )
      rows.set(row.key, "boundsRequired");
    else if (isInverted(draft, row)) rows.set(row.key, "boundsInverted");
  }

  const seen = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const row of draft.categories) {
    const code = row.code.trim();
    if (!code) continue;
    const key = code.toLowerCase();
    if (seen.has(key)) duplicates.add(seen.get(key) ?? code);
    else seen.set(key, code);
  }

  return {
    referenceRequired: draft.basis === "AgeAtDate" && referenceOf(draft) === null,
    rows,
    duplicateCodes: [...duplicates],
    overlaps: overlapsOf(draft),
  };
};

export const hasProblems = (problems: DraftProblems): boolean =>
  problems.referenceRequired || problems.rows.size > 0 || problems.duplicateCodes.length > 0 || problems.overlaps.length > 0;

/**
 * `PATCH /age-category-sets/:id`: the whole draft (`UpdateAgeCategorySetDto`).
 * Only the bounds of the chosen basis are sent; the other pair goes as
 * `null`, so switching basis never stores a stale pair beside the live one.
 */
export const toPatchBody = (draft: AgeCategoryDraft) => ({
  basis: draft.basis,
  referenceDate: referenceOf(draft),
  categories: draft.categories.map((row) => {
    const rule = ruleRowOf(draft, row);
    return {
      ...(row.id ? { _id: row.id } : {}),
      name: { ar: row.nameAr.trim(), en: row.nameEn.trim() },
      code: row.code.trim(),
      minAge: rule?.minAge ?? null,
      maxAge: rule?.maxAge ?? null,
      bornFrom: rule?.bornFrom ?? null,
      bornTo: rule?.bornTo ?? null,
    };
  }),
});

// ── Display ────────────────────────────────────────────────────────────────

/** A birth window in words, as the "means born" chip prints it. */
export type WindowLabel =
  | { kind: "years"; from: string; to: string }
  | { kind: "year"; year: string }
  | { kind: "until"; to: string }
  | { kind: "since"; from: string }
  | { kind: "dates"; from: string; to: string }
  | { kind: "all" };

const yearStart = (day: string | null): boolean => day !== null && day.endsWith("-01-01");
const yearEnd = (day: string | null): boolean => day !== null && day.endsWith("-12-31");

/** Whole calendar years print as years ("2013 – 2014"); anything else prints
 *  as the exact days, ISO-written so the digits read the same in both
 *  languages. */
export const windowLabelOf = (range: BirthRange): WindowLabel => {
  const { from, to } = range;
  const aligned = (from === null || yearStart(from)) && (to === null || yearEnd(to));
  const fromText = from === null ? "" : aligned ? from.slice(0, 4) : from;
  const toText = to === null ? "" : aligned ? to.slice(0, 4) : to;
  if (from === null && to === null) return { kind: "all" };
  if (from === null) return { kind: "until", to: toText };
  if (to === null) return { kind: "since", from: fromText };
  if (aligned && fromText === toText) return { kind: "year", year: fromText };
  return aligned ? { kind: "years", from: fromText, to: toText } : { kind: "dates", from: fromText, to: toText };
};

/** How many competitions name each code as their youngest category, from
 *  `GET /disciplines` (live disciplines' stored rows — what the API's own
 *  in-use check reads). */
export const competitionUsageOf = (disciplines: unknown): Map<string, number> => {
  const usage = new Map<string, number>();
  for (const entry of Array.isArray(disciplines) ? disciplines : []) {
    const discipline = record(entry);
    if (!discipline || discipline.archivedAt) continue;
    for (const competition of Array.isArray(discipline.competitions) ? discipline.competitions : []) {
      const code = record(competition)?.minAgeCategoryCode;
      if (typeof code === "string" && code) usage.set(code, (usage.get(code) ?? 0) + 1);
    }
  }
  return usage;
};
