import { SLUG_PATTERN } from "@/lib/admin/articles";
import type { LocalizedText } from "@/lib/api/types";
import type { CompetitionMeasurement } from "@uaeaf/content/athletics";
import { pairState } from "./discipline-draft";
import type { AdminCompetition, CompetitionGender, CompetitionRecord, RecordScope } from "./discipline-draft";

/**
 * The competition form's draft (dash-03), and the body it becomes.
 *
 * -- Records (owner Decision 3) -------------------------------------------------
 *
 * Four fixed slots: the World and the National (Emirati) record, for men and
 * for women. A slot left wholly empty is no record; a slot started is held to
 * what `CompetitionRecordDto` requires. A stored record outside the four
 * slots (a mixed-gender one) is not drawn and is sent back as it was, so
 * saving this form never deletes something it did not show.
 */

export const RECORD_SLOTS: readonly { scope: RecordScope; gender: CompetitionGender }[] = [
  { scope: "World", gender: "Men" },
  { scope: "World", gender: "Women" },
  { scope: "National", gender: "Men" },
  { scope: "National", gender: "Women" },
];

/** `mark`'s `@MaxLength(40)` upstream. */
export const RECORD_MARK_MAX = 40;
/** `sourceUrl`'s `@MaxLength(2048)` upstream. */
const SOURCE_URL_MAX = 2048;

export const slotKey = (slot: { scope: RecordScope; gender: CompetitionGender }): string => `${slot.scope}/${slot.gender}`;

export interface RecordDraft {
  scope: RecordScope;
  gender: CompetitionGender;
  mark: string;
  athleteAr: string;
  athleteEn: string;
  placeAr: string;
  placeEn: string;
  date: string;
  sourceUrl: string;
}

export interface RuleDraft {
  key: string;
  ar: string;
  en: string;
}

export interface CompetitionDraft {
  slug: string;
  nameAr: string;
  nameEn: string;
  measurement: CompetitionMeasurement | "";
  genders: CompetitionGender[];
  /** `""` is "none" (`null` upstream). */
  minAgeCategoryCode: string;
  descriptionAr: string;
  descriptionEn: string;
  rules: RuleDraft[];
  imageId: string;
  records: RecordDraft[];
  /** Stored records outside the four slots, sent back untouched. */
  otherRecords: CompetitionRecord[];
}

let ruleCounter = 0;

/** A key for a rule added in the browser. Stored rules get a key from their
 *  position instead, so the server and the browser render the same one. */
export const newRuleKey = (): string => {
  ruleCounter += 1;
  return `rule-new-${ruleCounter}`;
};

const recordDraftOf = (slot: { scope: RecordScope; gender: CompetitionGender }, stored?: CompetitionRecord): RecordDraft => ({
  scope: slot.scope,
  gender: slot.gender,
  mark: stored?.mark ?? "",
  athleteAr: stored?.athleteName.ar ?? "",
  athleteEn: stored?.athleteName.en ?? "",
  placeAr: stored?.place?.ar ?? "",
  placeEn: stored?.place?.en ?? "",
  date: stored?.date ?? "",
  sourceUrl: stored?.sourceUrl ?? "",
});

export const draftFromCompetition = (competition: AdminCompetition | null): CompetitionDraft => {
  const stored = competition?.records ?? [];
  const inSlot = (record: CompetitionRecord) =>
    RECORD_SLOTS.some((slot) => slot.scope === record.scope && slot.gender === record.gender);
  return {
    slug: competition?.slug ?? "",
    nameAr: competition?.name.ar ?? "",
    nameEn: competition?.name.en ?? "",
    measurement: competition?.measurement ?? "",
    genders: competition?.genders ?? [],
    minAgeCategoryCode: competition?.minAgeCategoryCode ?? "",
    descriptionAr: competition?.description?.ar ?? "",
    descriptionEn: competition?.description?.en ?? "",
    rules: (competition?.rules ?? []).map((rule, index) => ({ key: `rule-${index}`, ar: rule.ar, en: rule.en })),
    imageId: competition?.imageId ?? "",
    records: RECORD_SLOTS.map((slot) =>
      recordDraftOf(
        slot,
        stored.find((record) => record.scope === slot.scope && record.gender === slot.gender),
      ),
    ),
    otherRecords: stored.filter((record) => !inSlot(record)),
  };
};

export const COMPETITION_PROBLEMS = [
  "slugInvalid",
  "nameRequired",
  "measurementRequired",
  "gendersRequired",
  "descriptionPair",
  "ruleIncomplete",
  "recordIncomplete",
] as const;

export type CompetitionProblem = (typeof COMPETITION_PROBLEMS)[number];

export const RECORD_PROBLEMS = ["markRequired", "markTooLong", "athleteRequired", "placePair", "dateInvalid", "sourceInvalid"] as const;
export type RecordProblem = (typeof RECORD_PROBLEMS)[number];

export interface CompetitionProblems {
  codes: CompetitionProblem[];
  /** Keys of the rules with one language written and not the other. */
  rules: Set<string>;
  /** Each started slot's first problem, by `slotKey`. */
  records: Map<string, RecordProblem>;
}

const isBlankRecord = (record: RecordDraft): boolean =>
  [record.mark, record.athleteAr, record.athleteEn, record.placeAr, record.placeEn, record.date, record.sourceUrl].every(
    (value) => value.trim() === "",
  );

/** A calendar day that exists, as `IsISO8601({ strict })` requires. */
const isDay = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
};

/** `IsUrl({ protocols: ['http','https'], require_protocol: true })`. */
export const isSourceUrl = (value: string): boolean => {
  if (value.length > SOURCE_URL_MAX) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".");
  } catch {
    return false;
  }
};

const recordProblemOf = (record: RecordDraft): RecordProblem | null => {
  if (record.mark.trim() === "") return "markRequired";
  if (record.mark.trim().length > RECORD_MARK_MAX) return "markTooLong";
  if (pairState(record.athleteAr, record.athleteEn) !== "complete") return "athleteRequired";
  if (pairState(record.placeAr, record.placeEn) === "half") return "placePair";
  if (record.date.trim() !== "" && !isDay(record.date.trim())) return "dateInvalid";
  if (record.sourceUrl.trim() !== "" && !isSourceUrl(record.sourceUrl.trim())) return "sourceInvalid";
  return null;
};

/** What would make the API refuse the draft, judged at the press. */
export const competitionProblems = (draft: CompetitionDraft): CompetitionProblems => {
  const codes: CompetitionProblem[] = [];
  if (!SLUG_PATTERN.test(draft.slug)) codes.push("slugInvalid");
  if (pairState(draft.nameAr, draft.nameEn) !== "complete") codes.push("nameRequired");
  if (draft.measurement === "") codes.push("measurementRequired");
  if (draft.genders.length === 0) codes.push("gendersRequired");
  if (pairState(draft.descriptionAr, draft.descriptionEn) === "half") codes.push("descriptionPair");

  const rules = new Set(draft.rules.filter((rule) => pairState(rule.ar, rule.en) === "half").map((rule) => rule.key));
  if (rules.size > 0) codes.push("ruleIncomplete");

  const records = new Map<string, RecordProblem>();
  draft.records.forEach((record) => {
    if (isBlankRecord(record)) return;
    const problem = recordProblemOf(record);
    if (problem) records.set(slotKey(record), problem);
  });
  if (records.size > 0) codes.push("recordIncomplete");

  return { codes, rules, records };
};

export const hasCompetitionProblems = (problems: CompetitionProblems): boolean => problems.codes.length > 0;

const trimmedPair = (ar: string, en: string): LocalizedText | null =>
  pairState(ar, en) === "complete" ? { ar: ar.trim(), en: en.trim() } : null;

const recordBody = (record: RecordDraft): Record<string, unknown> => ({
  scope: record.scope,
  gender: record.gender,
  mark: record.mark.trim(),
  athleteName: { ar: record.athleteAr.trim(), en: record.athleteEn.trim() },
  place: trimmedPair(record.placeAr, record.placeEn),
  date: record.date.trim() || null,
  sourceUrl: record.sourceUrl.trim() || null,
});

const storedRecordBody = (record: CompetitionRecord): Record<string, unknown> => ({
  scope: record.scope,
  gender: record.gender,
  mark: record.mark,
  athleteName: record.athleteName,
  place: record.place,
  date: record.date,
  sourceUrl: record.sourceUrl,
});

/**
 * The body of both `POST /disciplines/:id/competitions` and
 * `PATCH /disciplines/:id/competitions/:competitionId`.
 *
 * Every field is sent, so an emptied one is cleared: `null` for the youngest
 * category, the explanation and the picture; the rules and records as the
 * list now on screen. A rule left wholly empty is dropped rather than sent.
 */
export const toCompetitionBody = (draft: CompetitionDraft): Record<string, unknown> => ({
  slug: draft.slug,
  name: { ar: draft.nameAr.trim(), en: draft.nameEn.trim() },
  measurement: draft.measurement,
  genders: draft.genders,
  minAgeCategoryCode: draft.minAgeCategoryCode || null,
  description: trimmedPair(draft.descriptionAr, draft.descriptionEn),
  rules: draft.rules.flatMap((rule) => trimmedPair(rule.ar, rule.en) ?? []),
  imageId: draft.imageId || null,
  records: [
    ...draft.records.filter((record) => !isBlankRecord(record)).map(recordBody),
    ...draft.otherRecords.map(storedRecordBody),
  ],
});
