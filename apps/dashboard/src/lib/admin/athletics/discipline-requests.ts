import { isLocalizedText, isMongoId } from "@/lib/admin/request-shapes";
import { COMPETITION_GENDERS, COMPETITION_MEASUREMENTS, DISCIPLINE_DESCRIPTION_MAX, RECORD_SCOPES } from "./discipline-draft";
import type { Parsed } from "./requests";

/**
 * Body guards for the disciplines route handlers (api-contracts §4).
 *
 * The API validates everything again and is the arbiter of every rule — a
 * taken address, a repeated record, a category the season does not have.
 * These exist so a malformed body is refused before it costs a round trip,
 * and so a handler forwards only the fields the DTO declares:
 * `forbidNonWhitelisted` refuses a whole request over one stray key (the age
 * categories' and seasons' guards' reasoning, unchanged).
 *
 * Mirrors `CreateDisciplineDto`, `UpdateDisciplineDto`,
 * `CreateCompetitionDto`, `UpdateCompetitionDto`, `CompetitionRecordDto`,
 * `OrderDto`, `DisciplineVisibilityDto` and `CompetitionVisibilityDto` field
 * by field.
 */

type Row = Record<string, unknown>;

const object = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;

const onlyKeys = (row: Row, keys: readonly string[]): boolean => Object.keys(row).every((key) => keys.includes(key));

const nonEmpty = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const pairOf = (value: { ar: string; en: string }) => ({ ar: value.ar, en: value.en });

const isOneOf = (list: readonly string[], value: unknown): value is string =>
  typeof value === "string" && list.includes(value);

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const COMPETITION_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A calendar day that exists, as `IsISO8601({ strict })` requires. */
const isDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
};

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

// ── Disciplines ────────────────────────────────────────────────────────────────

const DISCIPLINE_KEYS = ["name", "slug", "coverImage", "description", "about", "isInternationallyCertified", "iconKey", "seo"];
const DISCIPLINE_REQUIRED = ["name", "slug", "description", "iconKey"];
const SEO_KEYS = ["metaTitle", "metaDescription", "ogImageId"];

/** `PageSeoDto`, or `null` (which clears it). `undefined` when malformed. */
export const readSeo = (value: unknown): Row | null | undefined => {
  if (value === null) return null;
  const seo = object(value);
  if (!seo || !onlyKeys(seo, SEO_KEYS)) return undefined;
  const out: Row = {};
  for (const key of ["metaTitle", "metaDescription"] as const) {
    if (seo[key] === undefined) continue;
    if (!isLocalizedText(seo[key])) return undefined;
    out[key] = pairOf(seo[key]);
  }
  if (seo.ogImageId !== undefined) {
    if (!isMongoId(seo.ogImageId)) return undefined;
    out.ogImageId = seo.ogImageId;
  }
  return out;
};

const isDescription = (value: unknown): value is { ar: string; en: string } => {
  if (!isLocalizedText(value)) return false;
  return value.ar.length <= DISCIPLINE_DESCRIPTION_MAX && value.en.length <= DISCIPLINE_DESCRIPTION_MAX;
};

/** Shared by create and update: every key present is checked; which keys
 *  must be present is the caller's question. */
const readDisciplineFields = (raw: Row): Row | null => {
  const body: Row = {};
  if (raw.name !== undefined) {
    if (!isLocalizedText(raw.name)) return null;
    body.name = pairOf(raw.name);
  }
  if (raw.slug !== undefined) {
    if (!nonEmpty(raw.slug)) return null;
    body.slug = raw.slug;
  }
  if (raw.coverImage !== undefined) {
    if (raw.coverImage !== null && !isMongoId(raw.coverImage)) return null;
    body.coverImage = raw.coverImage;
  }
  if (raw.description !== undefined) {
    if (!isDescription(raw.description)) return null;
    body.description = pairOf(raw.description);
  }
  if (raw.about !== undefined) {
    if (raw.about !== null && !isLocalizedText(raw.about)) return null;
    body.about = raw.about === null ? null : pairOf(raw.about);
  }
  if (raw.isInternationallyCertified !== undefined) {
    if (typeof raw.isInternationallyCertified !== "boolean") return null;
    body.isInternationallyCertified = raw.isInternationallyCertified;
  }
  if (raw.iconKey !== undefined) {
    if (!nonEmpty(raw.iconKey)) return null;
    body.iconKey = raw.iconKey;
  }
  if (raw.seo !== undefined) {
    const seo = readSeo(raw.seo);
    if (seo === undefined) return null;
    body.seo = seo;
  }
  return body;
};

export const readCreateDiscipline = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, DISCIPLINE_KEYS)) return { ok: false };
  if (DISCIPLINE_REQUIRED.some((key) => raw[key] === undefined || raw[key] === null)) return { ok: false };
  const body = readDisciplineFields(raw);
  return body ? { ok: true, body } : { ok: false };
};

export const readPatchDiscipline = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, DISCIPLINE_KEYS)) return { ok: false };
  // `null` is refused upstream on these four; refused here first.
  if (DISCIPLINE_REQUIRED.some((key) => raw[key] === null)) return { ok: false };
  const body = readDisciplineFields(raw);
  return body && Object.keys(body).length > 0 ? { ok: true, body } : { ok: false };
};

/** `DisciplineVisibilityDto`: one switch or both, never neither. */
export const readDisciplineVisibility = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["isVisible", "isAvailableInClubs"])) return { ok: false };
  const body: Row = {};
  for (const key of ["isVisible", "isAvailableInClubs"] as const) {
    if (raw[key] === undefined) continue;
    if (typeof raw[key] !== "boolean") return { ok: false };
    body[key] = raw[key];
  }
  return Object.keys(body).length > 0 ? { ok: true, body } : { ok: false };
};

/** `CompetitionVisibilityDto`. */
export const readCompetitionVisibility = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["isVisible"]) || typeof raw.isVisible !== "boolean") return { ok: false };
  return { ok: true, body: { isVisible: raw.isVisible } };
};

/** `OrderDto`: unique ids. Whether they name every row is the API's check. */
export const readOrder = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, ["ids"]) || !Array.isArray(raw.ids)) return { ok: false };
  const ids = raw.ids;
  if (!ids.every(isMongoId) || new Set(ids).size !== ids.length) return { ok: false };
  return { ok: true, body: { ids: [...ids] } };
};

// ── Competitions ───────────────────────────────────────────────────────────────

const COMPETITION_KEYS = [
  "slug",
  "name",
  "measurement",
  "genders",
  "minAgeCategoryCode",
  "description",
  "rules",
  "imageId",
  "records",
];
const COMPETITION_REQUIRED = ["slug", "name", "measurement", "genders"];
const RECORD_KEYS = ["scope", "gender", "mark", "athleteName", "place", "date", "sourceUrl"];

const readRecord = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, RECORD_KEYS)) return null;
  if (!isOneOf(RECORD_SCOPES, raw.scope) || !isOneOf(COMPETITION_GENDERS, raw.gender)) return null;
  if (!nonEmpty(raw.mark) || raw.mark.trim().length > 40) return null;
  if (!isLocalizedText(raw.athleteName)) return null;
  const record: Row = {
    scope: raw.scope,
    gender: raw.gender,
    mark: raw.mark.trim(),
    athleteName: pairOf(raw.athleteName),
  };
  if (raw.place !== undefined) {
    if (raw.place !== null && !isLocalizedText(raw.place)) return null;
    record.place = raw.place === null ? null : pairOf(raw.place);
  }
  if (raw.date !== undefined) {
    if (raw.date !== null && !isDay(raw.date)) return null;
    record.date = raw.date;
  }
  if (raw.sourceUrl !== undefined) {
    if (raw.sourceUrl !== null && !isHttpUrl(raw.sourceUrl)) return null;
    record.sourceUrl = raw.sourceUrl;
  }
  return record;
};

const readCompetitionFields = (raw: Row): Row | null => {
  const body: Row = {};
  if (raw.slug !== undefined) {
    if (typeof raw.slug !== "string" || !COMPETITION_SLUG.test(raw.slug)) return null;
    body.slug = raw.slug;
  }
  if (raw.name !== undefined) {
    if (!isLocalizedText(raw.name)) return null;
    body.name = pairOf(raw.name);
  }
  if (raw.measurement !== undefined) {
    if (!isOneOf(COMPETITION_MEASUREMENTS, raw.measurement)) return null;
    body.measurement = raw.measurement;
  }
  if (raw.genders !== undefined) {
    const genders = raw.genders;
    if (
      !Array.isArray(genders) ||
      genders.length === 0 ||
      !genders.every((gender) => isOneOf(COMPETITION_GENDERS, gender)) ||
      new Set(genders).size !== genders.length
    ) {
      return null;
    }
    body.genders = [...genders];
  }
  if (raw.minAgeCategoryCode !== undefined) {
    if (raw.minAgeCategoryCode !== null && !nonEmpty(raw.minAgeCategoryCode)) return null;
    body.minAgeCategoryCode = raw.minAgeCategoryCode === null ? null : raw.minAgeCategoryCode.trim();
  }
  if (raw.description !== undefined) {
    if (raw.description !== null && !isLocalizedText(raw.description)) return null;
    body.description = raw.description === null ? null : pairOf(raw.description);
  }
  if (raw.rules !== undefined) {
    if (raw.rules !== null && (!Array.isArray(raw.rules) || !raw.rules.every(isLocalizedText))) return null;
    body.rules = raw.rules === null ? null : (raw.rules as { ar: string; en: string }[]).map(pairOf);
  }
  if (raw.imageId !== undefined) {
    if (raw.imageId !== null && !isMongoId(raw.imageId)) return null;
    body.imageId = raw.imageId;
  }
  if (raw.records !== undefined) {
    if (raw.records === null) {
      body.records = null;
    } else {
      if (!Array.isArray(raw.records)) return null;
      const records = raw.records.map(readRecord);
      if (records.some((record) => record === null)) return null;
      body.records = records;
    }
  }
  return body;
};

export const readCreateCompetition = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, COMPETITION_KEYS)) return { ok: false };
  if (COMPETITION_REQUIRED.some((key) => raw[key] === undefined || raw[key] === null)) return { ok: false };
  const body = readCompetitionFields(raw);
  return body ? { ok: true, body } : { ok: false };
};

export const readPatchCompetition = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !onlyKeys(raw, COMPETITION_KEYS)) return { ok: false };
  if (COMPETITION_REQUIRED.some((key) => raw[key] === null)) return { ok: false };
  const body = readCompetitionFields(raw);
  return body && Object.keys(body).length > 0 ? { ok: true, body } : { ok: false };
};
