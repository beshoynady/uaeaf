import { isLocalizedText, isMongoId } from "@/lib/admin/request-shapes";
import { ATHLETICS_SECTION_KEYS, START_STEP_COUNT } from "./athletics-page-draft";
import { readSeo } from "./discipline-requests";
import type { Parsed } from "./requests";

/**
 * The body guard for `PATCH /api/admin/athletics-page/draft`, mirroring
 * `UpdateAthleticsPageDto` field by field (api-contracts §5).
 *
 * The API validates everything again; this refuses a malformed body before
 * it costs a round trip, and forwards only the declared keys, because
 * `forbidNonWhitelisted` refuses a whole save over one stray key. `null` is
 * refused on every key but `seo`, as upstream.
 */

type Row = Record<string, unknown>;

const object = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;

const onlyKeys = (row: Row, keys: readonly string[]): boolean => Object.keys(row).every((key) => keys.includes(key));

const pairOf = (value: { ar: string; en: string }) => ({ ar: value.ar, en: value.en });

const isSectionKey = (value: unknown): boolean =>
  typeof value === "string" && (ATHLETICS_SECTION_KEYS as readonly string[]).includes(value);

const PAGE_KEYS = ["hero", "whatIs", "startSteps", "faq", "sectionOrder", "hiddenSections", "seo"];

/** `imageId?`: a Mongo id, `null`, or absent. */
const readImage = (raw: Row, into: Row): boolean => {
  if (raw.imageId === undefined) return true;
  if (raw.imageId !== null && !isMongoId(raw.imageId)) return false;
  into.imageId = raw.imageId;
  return true;
};

const readHero = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["title", "description", "imageId"])) return null;
  if (!isLocalizedText(raw.title) || !isLocalizedText(raw.description)) return null;
  const hero: Row = { title: pairOf(raw.title), description: pairOf(raw.description) };
  return readImage(raw, hero) ? hero : null;
};

const readWhatIs = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["title", "body", "imageId", "foundingYear"])) return null;
  if (!isLocalizedText(raw.title) || !isLocalizedText(raw.body)) return null;
  const whatIs: Row = { title: pairOf(raw.title), body: pairOf(raw.body) };
  if (!readImage(raw, whatIs)) return null;
  if (raw.foundingYear !== undefined) {
    const year = raw.foundingYear;
    if (typeof year !== "number" || !Number.isInteger(year) || year < 1900 || year > 2100) return null;
    whatIs.foundingYear = year;
  }
  return whatIs;
};

const readStep = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["title", "body"])) return null;
  if (!isLocalizedText(raw.title) || !isLocalizedText(raw.body)) return null;
  return { title: pairOf(raw.title), body: pairOf(raw.body) };
};

const readFaqItem = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["_id", "question", "answer"])) return null;
  if (raw._id !== undefined && !isMongoId(raw._id)) return null;
  if (!isLocalizedText(raw.question) || !isLocalizedText(raw.answer)) return null;
  return {
    ...(raw._id !== undefined ? { _id: raw._id } : {}),
    question: pairOf(raw.question),
    answer: pairOf(raw.answer),
  };
};

const readList = (value: unknown, read: (entry: unknown) => Row | null): Row[] | null => {
  if (!Array.isArray(value)) return null;
  const rows = value.map(read);
  return rows.every((row): row is Row => row !== null) ? rows : null;
};

export const readPatchAthleticsPage = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, PAGE_KEYS)) return { ok: false };
  const body: Row = {};

  if (raw.hero !== undefined) {
    const hero = readHero(raw.hero);
    if (!hero) return { ok: false };
    body.hero = hero;
  }
  if (raw.whatIs !== undefined) {
    const whatIs = readWhatIs(raw.whatIs);
    if (!whatIs) return { ok: false };
    body.whatIs = whatIs;
  }
  if (raw.startSteps !== undefined) {
    const steps = readList(raw.startSteps, readStep);
    if (!steps || steps.length !== START_STEP_COUNT) return { ok: false };
    body.startSteps = steps;
  }
  if (raw.faq !== undefined) {
    const faq = readList(raw.faq, readFaqItem);
    if (!faq) return { ok: false };
    body.faq = faq;
  }
  if (raw.sectionOrder !== undefined) {
    const order = raw.sectionOrder;
    if (
      !Array.isArray(order) ||
      order.length !== ATHLETICS_SECTION_KEYS.length ||
      !order.every(isSectionKey) ||
      new Set(order).size !== order.length
    ) {
      return { ok: false };
    }
    body.sectionOrder = [...order];
  }
  if (raw.hiddenSections !== undefined) {
    const hidden = raw.hiddenSections;
    if (!Array.isArray(hidden) || !hidden.every(isSectionKey) || new Set(hidden).size !== hidden.length) {
      return { ok: false };
    }
    body.hiddenSections = [...hidden];
  }
  if (raw.seo !== undefined) {
    const seo = readSeo(raw.seo);
    if (seo === undefined) return { ok: false };
    body.seo = seo;
  }
  return Object.keys(body).length > 0 ? { ok: true, body } : { ok: false };
};
