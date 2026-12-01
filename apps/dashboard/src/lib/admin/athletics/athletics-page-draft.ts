import type { SeoDraft } from "@/lib/admin/editorial-draft";
import type { LocalizedText } from "@/lib/api/types";
import { pairState } from "./discipline-draft";

/**
 * The «تعرّف على ألعاب القوى» page as the editor reads and writes it
 * (api-contracts §5, dash-06). Client-safe.
 *
 * One row, saved at `PATCH /athletics-page/draft`; the first save creates it.
 * Before that, `GET /athletics-page/draft` answers `null`, which is drawn as
 * the same form, empty, rather than as an error.
 *
 * -- What a save sends ----------------------------------------------------------
 *
 * "A section that is sent replaces the stored one", and `null` is refused on
 * everything but `seo`. So the hero, the "what is" section and the three
 * steps are sent only when whole: wholly empty, they are left out, which
 * keeps nothing because nothing was stored yet; partly written, or emptied
 * after they were saved, they are a problem named beside them. The order and
 * the hidden sections are content (§5) and travel with every save.
 */

/** `ATHLETICS_SECTION_KEYS` upstream, in the default print order. The hero
 *  is not one: it is always first and always shown. */
export const ATHLETICS_SECTION_KEYS = ["whatIs", "disciplines", "ages", "start", "clubs", "faq"] as const;
export type AthleticsSectionKey = (typeof ATHLETICS_SECTION_KEYS)[number];

/** `DEFAULT_HIDDEN_SECTIONS` upstream: the clubs section waits for the clubs
 *  data. */
const DEFAULT_HIDDEN: readonly AthleticsSectionKey[] = ["clubs"];
/** `DEFAULT_FOUNDING_YEAR` upstream. */
export const DEFAULT_FOUNDING_YEAR = 1974;
/** `START_STEP_COUNT` upstream: exactly three once saved. */
export const START_STEP_COUNT = 3;

export interface AthleticsPageAdmin {
  id: string;
  isActive: boolean;
  hero: { title: LocalizedText; description: LocalizedText; imageId: string | null } | null;
  whatIs: { title: LocalizedText; body: LocalizedText; imageId: string | null; foundingYear: number } | null;
  startSteps: { title: LocalizedText; body: LocalizedText }[];
  faq: { id: string; question: LocalizedText; answer: LocalizedText }[];
  sectionOrder: AthleticsSectionKey[];
  hiddenSections: AthleticsSectionKey[];
  seo: { metaTitle: LocalizedText | null; metaDescription: LocalizedText | null; ogImageId: string | null };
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

const textOf = (value: unknown): LocalizedText => {
  const row = objectOf(value);
  return { ar: typeof row?.ar === "string" ? row.ar : "", en: typeof row?.en === "string" ? row.en : "" };
};

const optionalTextOf = (value: unknown): LocalizedText | null => (objectOf(value) ? textOf(value) : null);

const isSectionKey = (value: unknown): value is AthleticsSectionKey =>
  typeof value === "string" && (ATHLETICS_SECTION_KEYS as readonly string[]).includes(value);

/** Every key once, in the stored order; a key the stored order lacks is
 *  appended, so the list always names all six. */
export const completeOrder = (value: unknown): AthleticsSectionKey[] => {
  const stored = Array.isArray(value) ? value.filter(isSectionKey) : [];
  const unique = [...new Set(stored)];
  return [...unique, ...ATHLETICS_SECTION_KEYS.filter((key) => !unique.includes(key))];
};

/** The row, or `null` for a value that is not one (the empty singleton). */
export const toAthleticsPage = (value: unknown): AthleticsPageAdmin | null => {
  const row = objectOf(value);
  const id = row ? idOf(row) : null;
  if (!row || !id) return null;
  const hero = objectOf(row.hero);
  const whatIs = objectOf(row.whatIs);
  const seo = objectOf(row.seo);
  return {
    id,
    isActive: row.isActive === true,
    hero: hero ? { title: textOf(hero.title), description: textOf(hero.description), imageId: idOf(hero.imageId) } : null,
    whatIs: whatIs
      ? {
          title: textOf(whatIs.title),
          body: textOf(whatIs.body),
          imageId: idOf(whatIs.imageId),
          foundingYear: typeof whatIs.foundingYear === "number" ? whatIs.foundingYear : DEFAULT_FOUNDING_YEAR,
        }
      : null,
    startSteps: Array.isArray(row.startSteps)
      ? row.startSteps.map((step) => ({ title: textOf(objectOf(step)?.title), body: textOf(objectOf(step)?.body) }))
      : [],
    faq: Array.isArray(row.faq)
      ? row.faq.flatMap((item) => {
          const entry = objectOf(item);
          const itemId = entry ? idOf(entry) : null;
          return entry && itemId ? [{ id: itemId, question: textOf(entry.question), answer: textOf(entry.answer) }] : [];
        })
      : [],
    sectionOrder: completeOrder(row.sectionOrder),
    hiddenSections: Array.isArray(row.hiddenSections) ? [...new Set(row.hiddenSections.filter(isSectionKey))] : [...DEFAULT_HIDDEN],
    seo: {
      metaTitle: optionalTextOf(seo?.metaTitle),
      metaDescription: optionalTextOf(seo?.metaDescription),
      ogImageId: idOf(seo?.ogImageId),
    },
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
  };
};

// ── The draft ───────────────────────────────────────────────────────────────

export interface PairDraft {
  ar: string;
  en: string;
}

export interface StepDraft {
  title: PairDraft;
  body: PairDraft;
}

export interface FaqDraft {
  key: string;
  /** The stored item's id, kept so a save updates it rather than replacing it. */
  id: string | null;
  question: PairDraft;
  answer: PairDraft;
}

export interface AthleticsPageDraft {
  heroTitle: PairDraft;
  heroDescription: PairDraft;
  heroImageId: string;
  whatIsTitle: PairDraft;
  whatIsBody: PairDraft;
  whatIsImageId: string;
  /** As typed. Empty keeps the stored year (or the API's default). */
  foundingYear: string;
  steps: StepDraft[];
  faq: FaqDraft[];
  sectionOrder: AthleticsSectionKey[];
  hiddenSections: AthleticsSectionKey[];
  seo: SeoDraft;
}

const EMPTY: PairDraft = { ar: "", en: "" };

let faqCounter = 0;

/** A key for a question added in the browser. Stored questions are keyed by
 *  their id, so the server and the browser render the same key. */
export const newFaqKey = (): string => {
  faqCounter += 1;
  return `faq-new-${faqCounter}`;
};

export const draftFromPage = (page: AthleticsPageAdmin | null): AthleticsPageDraft => ({
  heroTitle: page?.hero?.title ?? EMPTY,
  heroDescription: page?.hero?.description ?? EMPTY,
  heroImageId: page?.hero?.imageId ?? "",
  whatIsTitle: page?.whatIs?.title ?? EMPTY,
  whatIsBody: page?.whatIs?.body ?? EMPTY,
  whatIsImageId: page?.whatIs?.imageId ?? "",
  foundingYear: String(page?.whatIs?.foundingYear ?? DEFAULT_FOUNDING_YEAR),
  steps: Array.from({ length: START_STEP_COUNT }, (_, index) => ({
    title: page?.startSteps[index]?.title ?? EMPTY,
    body: page?.startSteps[index]?.body ?? EMPTY,
  })),
  faq: (page?.faq ?? []).map((item) => ({
    key: `faq-${item.id}`,
    id: item.id,
    question: item.question,
    answer: item.answer,
  })),
  sectionOrder: page ? page.sectionOrder : [...ATHLETICS_SECTION_KEYS],
  hiddenSections: page ? page.hiddenSections : [...DEFAULT_HIDDEN],
  seo: {
    metaTitle: page?.seo.metaTitle ?? EMPTY,
    metaDescription: page?.seo.metaDescription ?? EMPTY,
    ogImageId: page?.seo.ogImageId ?? "",
  },
});

export const ATHLETICS_PAGE_PROBLEMS = [
  "heroIncomplete",
  "whatIsIncomplete",
  "foundingYearInvalid",
  "stepsIncomplete",
  "faqIncomplete",
  "seoTitlePair",
  "seoDescriptionPair",
] as const;

export type AthleticsPageProblem = (typeof ATHLETICS_PAGE_PROBLEMS)[number];

export interface AthleticsPageProblems {
  codes: AthleticsPageProblem[];
  /** Keys of the questions with something missing. */
  faq: Set<string>;
}

type Fill = "complete" | "partial" | "empty";

/** Whether a group of pairs is wholly written, partly written, or empty. */
const fillOf = (pairs: readonly PairDraft[]): Fill => {
  const states = pairs.map((pair) => pairState(pair.ar, pair.en));
  if (states.every((state) => state === "complete")) return "complete";
  return states.every((state) => state === "empty") ? "empty" : "partial";
};

const stepPairs = (steps: readonly StepDraft[]): PairDraft[] => steps.flatMap((step) => [step.title, step.body]);

const yearOf = (value: string): number | null => {
  const trimmed = value.trim();
  if (!/^\d{4}$/.test(trimmed)) return null;
  const year = Number(trimmed);
  return year >= 1900 && year <= 2100 ? year : null;
};

/**
 * What would make the API refuse the draft, or make a save silently keep
 * something the editor emptied, judged at the press. `stored` is the saved
 * row: a section it holds cannot be cleared (`null` is refused), so emptying
 * it is a problem rather than a no-op.
 */
export const athleticsPageProblems = (
  draft: AthleticsPageDraft,
  stored: AthleticsPageAdmin | null,
): AthleticsPageProblems => {
  const codes: AthleticsPageProblem[] = [];
  const hero = fillOf([draft.heroTitle, draft.heroDescription]);
  if (hero === "partial" || (hero === "empty" && (stored?.hero ?? null) !== null)) codes.push("heroIncomplete");
  const whatIs = fillOf([draft.whatIsTitle, draft.whatIsBody]);
  if (whatIs === "partial" || (whatIs === "empty" && (stored?.whatIs ?? null) !== null)) codes.push("whatIsIncomplete");
  if (draft.foundingYear.trim() !== "" && yearOf(draft.foundingYear) === null) codes.push("foundingYearInvalid");
  const steps = fillOf(stepPairs(draft.steps));
  if (steps === "partial" || (steps === "empty" && (stored?.startSteps.length ?? 0) > 0)) codes.push("stepsIncomplete");

  const faq = new Set(
    draft.faq.filter((item) => fillOf([item.question, item.answer]) === "partial").map((item) => item.key),
  );
  if (faq.size > 0) codes.push("faqIncomplete");

  if (pairState(draft.seo.metaTitle.ar, draft.seo.metaTitle.en) === "half") codes.push("seoTitlePair");
  if (pairState(draft.seo.metaDescription.ar, draft.seo.metaDescription.en) === "half") codes.push("seoDescriptionPair");
  return { codes, faq };
};

const pair = (value: PairDraft): LocalizedText => ({ ar: value.ar.trim(), en: value.en.trim() });

const trimmedPair = (value: PairDraft): LocalizedText | null =>
  pairState(value.ar, value.en) === "complete" ? pair(value) : null;

/** `PATCH /athletics-page/draft`'s body, for a draft with no problems. */
export const toAthleticsPageBody = (draft: AthleticsPageDraft): Record<string, unknown> => {
  const body: Record<string, unknown> = {};
  if (fillOf([draft.heroTitle, draft.heroDescription]) === "complete") {
    body.hero = { title: pair(draft.heroTitle), description: pair(draft.heroDescription), imageId: draft.heroImageId || null };
  }
  if (fillOf([draft.whatIsTitle, draft.whatIsBody]) === "complete") {
    const year = yearOf(draft.foundingYear);
    body.whatIs = {
      title: pair(draft.whatIsTitle),
      body: pair(draft.whatIsBody),
      imageId: draft.whatIsImageId || null,
      // Omitted keeps the stored year (§5).
      ...(year !== null ? { foundingYear: year } : {}),
    };
  }
  if (fillOf(stepPairs(draft.steps)) === "complete") {
    body.startSteps = draft.steps.map((step) => ({ title: pair(step.title), body: pair(step.body) }));
  }
  // The whole list, so a removed question is removed; a wholly empty one is
  // dropped rather than sent.
  body.faq = draft.faq
    .filter((item) => fillOf([item.question, item.answer]) === "complete")
    .map((item) => ({ ...(item.id ? { _id: item.id } : {}), question: pair(item.question), answer: pair(item.answer) }));
  body.sectionOrder = [...draft.sectionOrder];
  body.hiddenSections = draft.sectionOrder.filter((key) => draft.hiddenSections.includes(key));
  const metaTitle = trimmedPair(draft.seo.metaTitle);
  const metaDescription = trimmedPair(draft.seo.metaDescription);
  body.seo = {
    ...(metaTitle ? { metaTitle } : {}),
    ...(metaDescription ? { metaDescription } : {}),
    ...(draft.seo.ogImageId ? { ogImageId: draft.seo.ogImageId } : {}),
  };
  return body;
};
