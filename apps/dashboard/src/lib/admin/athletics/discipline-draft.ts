import { SLUG_PATTERN } from "@/lib/admin/articles";
import type { SeoDraft } from "@/lib/admin/editorial-draft";
import type { LocalizedText } from "@/lib/api/types";
import type { CompetitionMeasurement } from "@uaeaf/content/athletics";

/**
 * A discipline and its competitions as the dashboard reads and writes them
 * (api-contracts §4). Client-safe: the board, both forms and the loaders all
 * read through these, so the API's raw `_id` shape is turned into `id` in one
 * place.
 */

export const COMPETITION_MEASUREMENTS: readonly CompetitionMeasurement[] = ["Time", "DistanceHeight", "Points"];
export const COMPETITION_GENDERS = ["Men", "Women", "Mixed"] as const;
export const RECORD_SCOPES = ["World", "National"] as const;

export type CompetitionGender = (typeof COMPETITION_GENDERS)[number];
export type RecordScope = (typeof RECORD_SCOPES)[number];

/** `DISCIPLINE_DESCRIPTION_MAX` upstream: each language of the short
 *  description, which the card and the page header print whole. */
export const DISCIPLINE_DESCRIPTION_MAX = 180;

export interface CompetitionRecord {
  scope: RecordScope;
  gender: CompetitionGender;
  mark: string;
  athleteName: LocalizedText;
  place: LocalizedText | null;
  date: string | null;
  sourceUrl: string | null;
}

export interface AdminCompetition {
  id: string;
  slug: string;
  name: LocalizedText;
  measurement: CompetitionMeasurement;
  genders: CompetitionGender[];
  minAgeCategoryCode: string | null;
  description: LocalizedText | null;
  rules: LocalizedText[];
  imageId: string | null;
  records: CompetitionRecord[];
  /** Not in `hiddenCompetitionIds`: an operational switch, not content. */
  isVisible: boolean;
}

export interface AdminDiscipline {
  id: string;
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  about: LocalizedText | null;
  coverImage: string | null;
  iconKey: string;
  seo: { metaTitle: LocalizedText | null; metaDescription: LocalizedText | null; ogImageId: string | null };
  competitions: AdminCompetition[];
  publicationState: string;
  isVisible: boolean;
  isAvailableInClubs: boolean;
  updatedAt: string | null;
}

type Row = Record<string, unknown>;

const objectOf = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;

const idOf = (value: unknown): string | null => {
  const row = objectOf(value);
  const id = row ? (row._id ?? row.id) : value;
  return typeof id === "string" && id !== "" ? id : null;
};

const textOf = (value: unknown): LocalizedText | null => {
  const row = objectOf(value);
  if (!row) return null;
  return { ar: typeof row.ar === "string" ? row.ar : "", en: typeof row.en === "string" ? row.en : "" };
};

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

const stringOrNull = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

const toRecord = (value: unknown): CompetitionRecord[] => {
  const row = objectOf(value);
  if (!row || !isOneOf(RECORD_SCOPES, row.scope) || !isOneOf(COMPETITION_GENDERS, row.gender)) return [];
  return [
    {
      scope: row.scope,
      gender: row.gender,
      mark: typeof row.mark === "string" ? row.mark : "",
      athleteName: textOf(row.athleteName) ?? { ar: "", en: "" },
      place: textOf(row.place),
      // A stored date may come back as a full instant; the form edits the day.
      date: typeof row.date === "string" && row.date !== "" ? row.date.slice(0, 10) : null,
      sourceUrl: stringOrNull(row.sourceUrl),
    },
  ];
};

const toCompetition = (value: unknown, hidden: ReadonlySet<string>): AdminCompetition[] => {
  const row = objectOf(value);
  const id = row ? idOf(row) : null;
  if (!row || !id || !isOneOf(COMPETITION_MEASUREMENTS, row.measurement)) return [];
  return [
    {
      id,
      slug: typeof row.slug === "string" ? row.slug : "",
      name: textOf(row.name) ?? { ar: "", en: "" },
      measurement: row.measurement,
      genders: Array.isArray(row.genders) ? row.genders.filter((entry) => isOneOf(COMPETITION_GENDERS, entry)) : [],
      minAgeCategoryCode: stringOrNull(row.minAgeCategoryCode),
      description: textOf(row.description),
      rules: Array.isArray(row.rules) ? row.rules.flatMap((rule) => textOf(rule) ?? []) : [],
      imageId: idOf(row.imageId),
      records: Array.isArray(row.records) ? row.records.flatMap(toRecord) : [],
      isVisible: !hidden.has(id),
    },
  ];
};

/** One discipline, or `null` when the value is not one. */
export const toAdminDiscipline = (value: unknown): AdminDiscipline | null => {
  const row = objectOf(value);
  const id = row ? idOf(row) : null;
  if (!row || !id) return null;
  const hidden = new Set(
    Array.isArray(row.hiddenCompetitionIds) ? row.hiddenCompetitionIds.flatMap((entry) => idOf(entry) ?? []) : [],
  );
  const seo = objectOf(row.seo);
  return {
    id,
    slug: typeof row.slug === "string" ? row.slug : "",
    name: textOf(row.name) ?? { ar: "", en: "" },
    description: textOf(row.description) ?? { ar: "", en: "" },
    about: textOf(row.about),
    coverImage: idOf(row.coverImage),
    iconKey: typeof row.iconKey === "string" ? row.iconKey : "",
    seo: {
      metaTitle: textOf(seo?.metaTitle),
      metaDescription: textOf(seo?.metaDescription),
      ogImageId: idOf(seo?.ogImageId),
    },
    competitions: Array.isArray(row.competitions)
      ? row.competitions.flatMap((competition) => toCompetition(competition, hidden))
      : [],
    publicationState: typeof row.publicationState === "string" ? row.publicationState : "Draft",
    // Operational switches default on upstream; an absent one reads as on.
    isVisible: row.isVisible !== false,
    isAvailableInClubs: row.isAvailableInClubs !== false,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
  };
};

export const toAdminDisciplines = (value: unknown): AdminDiscipline[] =>
  Array.isArray(value) ? value.flatMap((entry) => toAdminDiscipline(entry) ?? []) : [];

// ── The discipline form's draft ───────────────────────────────────────────────

export interface DisciplineDraft {
  nameAr: string;
  nameEn: string;
  slug: string;
  iconKey: string;
  descriptionAr: string;
  descriptionEn: string;
  coverImage: string;
  aboutAr: string;
  aboutEn: string;
  seo: SeoDraft;
}

const EMPTY_PAIR: LocalizedText = { ar: "", en: "" };

export const draftFromDiscipline = (record: AdminDiscipline | null): DisciplineDraft => ({
  nameAr: record?.name.ar ?? "",
  nameEn: record?.name.en ?? "",
  slug: record?.slug ?? "",
  iconKey: record?.iconKey ?? "",
  descriptionAr: record?.description.ar ?? "",
  descriptionEn: record?.description.en ?? "",
  coverImage: record?.coverImage ?? "",
  aboutAr: record?.about?.ar ?? "",
  aboutEn: record?.about?.en ?? "",
  seo: {
    metaTitle: record?.seo.metaTitle ?? EMPTY_PAIR,
    metaDescription: record?.seo.metaDescription ?? EMPTY_PAIR,
    ogImageId: record?.seo.ogImageId ?? "",
  },
});

export const DISCIPLINE_PROBLEMS = [
  "nameRequired",
  "slugInvalid",
  "iconRequired",
  "descriptionRequired",
  "descriptionTooLong",
  "aboutPair",
  "seoTitlePair",
  "seoDescriptionPair",
] as const;

export type DisciplineProblem = (typeof DISCIPLINE_PROBLEMS)[number];

type PairState = "complete" | "half" | "empty";

export const pairState = (ar: string, en: string): PairState => {
  const hasAr = ar.trim() !== "";
  const hasEn = en.trim() !== "";
  if (hasAr && hasEn) return "complete";
  return hasAr || hasEn ? "half" : "empty";
};

/**
 * What would make the API refuse the draft, judged at the press.
 *
 * The address uses the articles' and seasons' rule — lowercase letters and
 * digits joined by single hyphens — though the discipline DTO asks only for
 * a non-empty string: it is a public URL segment, and the competition slugs
 * beside it upstream are held to exactly this pattern. A stored address that
 * predates the rule is left alone until someone changes it.
 */
export const disciplineProblems = (draft: DisciplineDraft, storedSlug: string | null): DisciplineProblem[] => {
  const found: DisciplineProblem[] = [];
  if (pairState(draft.nameAr, draft.nameEn) !== "complete") found.push("nameRequired");
  if (draft.slug !== storedSlug && !SLUG_PATTERN.test(draft.slug)) found.push("slugInvalid");
  if (draft.iconKey === "") found.push("iconRequired");
  if (pairState(draft.descriptionAr, draft.descriptionEn) !== "complete") found.push("descriptionRequired");
  if (
    draft.descriptionAr.trim().length > DISCIPLINE_DESCRIPTION_MAX ||
    draft.descriptionEn.trim().length > DISCIPLINE_DESCRIPTION_MAX
  ) {
    found.push("descriptionTooLong");
  }
  if (pairState(draft.aboutAr, draft.aboutEn) === "half") found.push("aboutPair");
  if (pairState(draft.seo.metaTitle.ar, draft.seo.metaTitle.en) === "half") found.push("seoTitlePair");
  if (pairState(draft.seo.metaDescription.ar, draft.seo.metaDescription.en) === "half") found.push("seoDescriptionPair");
  return found;
};

const trimmedPair = (ar: string, en: string): LocalizedText | null =>
  pairState(ar, en) === "complete" ? { ar: ar.trim(), en: en.trim() } : null;

/**
 * The body of both `POST /disciplines` and `PATCH /disciplines/:id`.
 *
 * Every field is sent, so an emptied optional one is cleared rather than
 * kept: `null` clears the cover and the about text, and the SEO object
 * replaces the stored one whole, each empty field left out (`toPageSeo`
 * stores those as `null`). `isInternationallyCertified` is not on the
 * approved form and is never sent, so it keeps whatever it holds.
 */
export const toDisciplineBody = (draft: DisciplineDraft): Record<string, unknown> => {
  const metaTitle = trimmedPair(draft.seo.metaTitle.ar, draft.seo.metaTitle.en);
  const metaDescription = trimmedPair(draft.seo.metaDescription.ar, draft.seo.metaDescription.en);
  return {
    name: { ar: draft.nameAr.trim(), en: draft.nameEn.trim() },
    slug: draft.slug,
    iconKey: draft.iconKey,
    description: { ar: draft.descriptionAr.trim(), en: draft.descriptionEn.trim() },
    coverImage: draft.coverImage || null,
    about: trimmedPair(draft.aboutAr, draft.aboutEn),
    seo: {
      ...(metaTitle ? { metaTitle } : {}),
      ...(metaDescription ? { metaDescription } : {}),
      ...(draft.seo.ogImageId ? { ogImageId: draft.seo.ogImageId } : {}),
    },
  };
};

/** The competition just created: the one in the answer whose address was sent. */
export const createdCompetitionId = (body: unknown, slug: string): string | null =>
  toAdminDiscipline(body)?.competitions.find((competition) => competition.slug === slug)?.id ?? null;
