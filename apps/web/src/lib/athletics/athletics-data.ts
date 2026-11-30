import { cache } from "react";
import type { AgeBasis, CompetitionMeasurement } from "@uaeaf/content/athletics";
import { fetchPublic } from "@/lib/api/public-client";
import type { LocalizedText, PublicImage } from "@/lib/api/types";
import type { SeasonPublic } from "@/lib/seasons/types";

/**
 * The public reads behind the athletics pages: `GET /disciplines/public` and
 * `GET /disciplines/public/:slug` (API contract §4, `PublicDisciplineListItem`
 * and `PublicDisciplineDetail` in `api/src/modules/athletics/disciplines`),
 * `GET /athletics-page/public` (§5) and `GET /age-category-sets/public/current`
 * (§3).
 *
 * `null` means "nothing to show", whether the API answered `null` (hidden,
 * unpublished or unknown slug) or did not answer at all (`fetchPublic`). A
 * page reads it as a 404 for one discipline and as "no list" for the list.
 */

export type { CompetitionMeasurement };

export type CompetitionGender = "Men" | "Women" | "Mixed";

export type RecordScope = "World" | "National";

export interface CompetitionRecordPublic {
  scope: RecordScope;
  gender: CompetitionGender;
  /** As the federation typed it, e.g. `9.58` or `8.95 m`. Always printed LTR. */
  mark: string;
  athleteName: LocalizedText;
  place: LocalizedText | null;
  /** `YYYY-MM-DD`. */
  date: string | null;
  sourceUrl: string | null;
}

export interface CompetitionPublic {
  id: string;
  /** Kebab-case, unique within the discipline; the competition's anchor. */
  slug: string;
  name: LocalizedText;
  measurement: CompetitionMeasurement;
  genders: CompetitionGender[];
  /** The youngest age category that takes part, by code (`U16`). */
  minAgeCategoryCode: string | null;
  description: LocalizedText | null;
  rules: LocalizedText[];
  image: PublicImage | null;
  /** At most one per (scope, gender). */
  records: CompetitionRecordPublic[];
}

export interface DisciplineListItem {
  id: string;
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  iconKey: string;
  isInternationallyCertified: boolean;
  /** `false` draws the «غير متاح حاليًا» badge (owner decision 2). */
  isAvailableInClubs: boolean;
  coverImage: PublicImage | null;
  /** Competitions a visitor sees; hidden ones are not counted. */
  competitionCount: number;
}

export interface DisciplineDetail extends Omit<DisciplineListItem, "competitionCount"> {
  about: LocalizedText | null;
  seo: {
    metaTitle: LocalizedText | null;
    metaDescription: LocalizedText | null;
    /** The share image, and the only one (owner decision 4). */
    ogImage: PublicImage | null;
  };
  /** Hidden competitions already removed, in the federation's order. */
  competitions: CompetitionPublic[];
  publishedAt: string;
}

/** Labels that let a future revalidation bridge invalidate these reads by name. */
const TAGS = ["disciplines"] as const;

/**
 * Every visible discipline with something Live, in public order.
 *
 * Wrapped in `cache` so the page, its metadata and the neighbours read the
 * list once per request: `fetchPublic` passes an abort signal, which keeps
 * Next's own fetch memoisation from deduplicating it.
 */
export const fetchDisciplines = cache(
  (): Promise<DisciplineListItem[] | null> => fetchPublic<DisciplineListItem[]>("/disciplines/public", TAGS),
);

/** One discipline by its published slug, or `null` (→ `notFound()`). */
export const fetchDiscipline = cache(
  (slug: string): Promise<DisciplineDetail | null> =>
    fetchPublic<DisciplineDetail>(`/disciplines/public/${encodeURIComponent(slug)}`, TAGS),
);

/** The public address of one discipline, locale-relative. */
export const disciplineRoute = (slug: string): string => `/athletics/disciplines/${slug}`;

export type DisciplineNeighbour = Pick<DisciplineListItem, "slug" | "name"> | null;

/**
 * The disciplines either side of `slug` in the list order. The ends do not
 * wrap: the first has no previous and the last no next.
 */
export const neighboursOf = (
  list: readonly DisciplineListItem[],
  slug: string,
): { previous: DisciplineNeighbour; next: DisciplineNeighbour } => {
  const index = list.findIndex((item) => item.slug === slug);
  if (index === -1) return { previous: null, next: null };
  return {
    previous: index > 0 ? list[index - 1] : null,
    next: index < list.length - 1 ? list[index + 1] : null,
  };
};

/** The order the record box prints its rows in: World before Emirati, then men,
 *  women and any mixed record. */
const SCOPE_ORDER: readonly RecordScope[] = ["World", "National"];
const GENDER_ORDER: readonly CompetitionGender[] = ["Men", "Women", "Mixed"];

/**
 * The records that exist, grouped by scope in print order. A scope with no
 * record is left out, and no record at all gives an empty list (the box is
 * not drawn — owner decision 3).
 */
export const groupRecords = (
  records: readonly CompetitionRecordPublic[],
): { scope: RecordScope; records: CompetitionRecordPublic[] }[] =>
  SCOPE_ORDER.map((scope) => ({
    scope,
    records: records
      .filter((record) => record.scope === scope && record.mark.trim() !== "")
      .toSorted((a, b) => GENDER_ORDER.indexOf(a.gender) - GENDER_ORDER.indexOf(b.gender)),
  })).filter((group) => group.records.length > 0);

/** Each value once, in the order first met. */
const unique = <T,>(values: readonly T[]): T[] => [...new Set(values)];

/** The measurements a discipline's competitions use, for the hero's summary. */
export const measurementsOf = (competitions: readonly CompetitionPublic[]): CompetitionMeasurement[] =>
  unique(competitions.map((competition) => competition.measurement));

/** The genders a discipline's competitions are held for, men first. */
export const gendersOf = (competitions: readonly CompetitionPublic[]): CompetitionGender[] =>
  unique(competitions.flatMap((competition) => competition.genders)).toSorted(
    (a, b) => GENDER_ORDER.indexOf(a) - GENDER_ORDER.indexOf(b),
  );

// ── /athletics ────────────────────────────────────────────────────────────────

/** The page's sections, in the API's vocabulary (contract §5). The hero is not
 *  one: it always prints first. */
export const ATHLETICS_SECTION_KEYS = ["whatIs", "disciplines", "ages", "start", "clubs", "faq"] as const;
export type AthleticsSectionKey = (typeof ATHLETICS_SECTION_KEYS)[number];

/** Each section's anchor on the page. These are the addresses the header's
 *  Athletics panel already links to (`/athletics#disciplines` …). */
export const SECTION_ANCHOR: Record<AthleticsSectionKey, string> = {
  whatIs: "what-is",
  disciplines: "disciplines",
  ages: "ages",
  start: "start",
  clubs: "clubs",
  faq: "faq",
};

/** `GET /athletics-page/public` while the page is on and has a Live version. */
export interface AthleticsPageLive {
  isActive: true;
  publishedAt: string;
  /** Every key, in print order, hidden ones included. */
  sectionOrder: AthleticsSectionKey[];
  hiddenSections: AthleticsSectionKey[];
  hero: { title: LocalizedText; description: LocalizedText; image: PublicImage | null } | null;
  /** Absent when the section is hidden. */
  whatIs?: { title: LocalizedText; body: LocalizedText; image: PublicImage | null; foundingYear: number } | null;
  startSteps?: { title: LocalizedText; body: LocalizedText }[];
  faq?: { id: string; question: LocalizedText; answer: LocalizedText }[];
  seo: { metaTitle: LocalizedText | null; metaDescription: LocalizedText | null; ogImage: PublicImage | null };
}

/** `{ isActive: false }` (switched off or never saved), `null` (on, nothing
 *  Live — or the API did not answer), or the Live page. */
export type AthleticsPagePublic = { isActive: false } | AthleticsPageLive | null;

/** The page's own read. `cache` for the same reason as the discipline reads:
 *  metadata, the page and the indexability rule all ask for it. */
export const fetchAthleticsPage = cache(
  (): Promise<AthleticsPagePublic> => fetchPublic<AthleticsPageLive | { isActive: false }>("/athletics-page/public", ["athleticsPage"]),
);

/** The page has something to show: switched on, Live, and its hero standing
 *  (publish requires `hero`, so a Live version always has one). */
export const isAthleticsPageLive = (record: AthleticsPagePublic): record is AthleticsPageLive =>
  record !== null && record.isActive === true && record.hero !== null;

export interface AgeCategoryPublic {
  id: string;
  name: LocalizedText;
  code: string;
  minAge: number | null;
  maxAge: number | null;
  bornFrom: string | null;
  bornTo: string | null;
}

/** `GET /age-category-sets/public/current`: `null` when there is no current
 *  season, no set, or nothing Live — and then the ages section is not drawn. */
export interface AgeCategorySetPublic {
  seasonId: string;
  basis: AgeBasis;
  referenceDate: string | null;
  categories: AgeCategoryPublic[];
  publishedAt: string;
}

export const fetchCurrentAgeSet = cache(
  (): Promise<AgeCategorySetPublic | null> =>
    fetchPublic<AgeCategorySetPublic>("/age-category-sets/public/current", ["ageCategorySets"]),
);

/** The current season, for the ages heading's name. `null` leaves the heading
 *  on its generic wording. */
export const fetchCurrentSeason = cache(
  (): Promise<SeasonPublic | null> => fetchPublic<SeasonPublic>("/seasons/public/current", ["seasons"]),
);

/** Every visible discipline with its competitions, for the explorer. One read
 *  per discipline, in parallel; a discipline whose read fails is left out
 *  rather than drawn empty. */
export const fetchDisciplineDetails = async (
  list: readonly DisciplineListItem[],
): Promise<DisciplineDetail[]> => {
  const details = await Promise.all(list.map((item) => fetchDiscipline(item.slug)));
  return details.filter((detail): detail is DisciplineDetail => detail !== null);
};
