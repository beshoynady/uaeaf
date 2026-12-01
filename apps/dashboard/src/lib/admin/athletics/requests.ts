import { isLocalizedText, isMongoId } from "@/lib/admin/request-shapes";
import { AGE_BASES } from "./age-category-draft";

/**
 * Body guards for the age-category route handlers (api-contracts §3).
 *
 * The API validates everything again and is the arbiter of every rule — the
 * overlap, the duplicate code, the code still in use. These exist so a
 * malformed body is refused before it costs a round trip, and so a handler
 * forwards only the fields the DTO declares: `forbidNonWhitelisted` refuses a
 * whole request over one stray key, which would fail a save with nothing on
 * screen to say why (the seasons guards' reasoning, unchanged).
 *
 * Mirrors `CreateAgeCategorySetDto` and `UpdateAgeCategorySetDto` field by
 * field.
 */

export type Parsed<T> = { ok: true; body: T } | { ok: false };

type Row = Record<string, unknown>;

const object = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar day that exists: '2027-02-29' is refused, as `IsISO8601({ strict })` refuses it. */
const isDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
};

const isAge = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

const ROW_KEYS = ["_id", "name", "code", "minAge", "maxAge", "bornFrom", "bornTo"];

/** One `AgeCategoryRowDto`. Absent and `null` bounds both mean open-ended,
 *  and both are forwarded as `null`. */
const readRow = (value: unknown): Row | null => {
  const raw = object(value);
  if (!raw || !Object.keys(raw).every((key) => ROW_KEYS.includes(key))) return null;
  if (raw._id !== undefined && !isMongoId(raw._id)) return null;
  if (!isLocalizedText(raw.name)) return null;
  if (typeof raw.code !== "string" || raw.code.trim() === "") return null;

  const row: Row = {
    ...(raw._id !== undefined ? { _id: raw._id } : {}),
    name: { ar: (raw.name as { ar: string }).ar, en: (raw.name as { en: string }).en },
    code: raw.code.trim(),
  };
  for (const key of ["minAge", "maxAge"] as const) {
    const bound = raw[key];
    if (bound === undefined || bound === null) row[key] = null;
    else if (isAge(bound)) row[key] = bound;
    else return null;
  }
  for (const key of ["bornFrom", "bornTo"] as const) {
    const bound = raw[key];
    if (bound === undefined || bound === null) row[key] = null;
    else if (isDay(bound)) row[key] = bound;
    else return null;
  }
  return row;
};

/** `POST /api/admin/age-category-sets`: opens a season's set, empty or copied. */
export const readCreateAgeCategorySet = (value: unknown): Parsed<{ seasonId: string; copyFromSeasonId?: string }> => {
  const raw = object(value);
  if (!raw || !Object.keys(raw).every((key) => key === "seasonId" || key === "copyFromSeasonId")) return { ok: false };
  if (!isMongoId(raw.seasonId)) return { ok: false };
  if (raw.copyFromSeasonId === undefined) return { ok: true, body: { seasonId: raw.seasonId } };
  if (!isMongoId(raw.copyFromSeasonId) || raw.copyFromSeasonId === raw.seasonId) return { ok: false };
  return { ok: true, body: { seasonId: raw.seasonId, copyFromSeasonId: raw.copyFromSeasonId } };
};

/** `PATCH /api/admin/age-category-sets/:id`: the whole draft. The reference
 *  date is required under `AgeAtDate`, optional under `BirthDateRange`. */
export const readPatchAgeCategorySet = (value: unknown): Parsed<Row> => {
  const raw = object(value);
  if (!raw || !Object.keys(raw).every((key) => ["basis", "referenceDate", "categories"].includes(key))) return { ok: false };
  if (!(AGE_BASES as readonly unknown[]).includes(raw.basis)) return { ok: false };

  const reference = raw.referenceDate ?? null;
  if (reference !== null && !isDay(reference)) return { ok: false };
  if (raw.basis === "AgeAtDate" && reference === null) return { ok: false };

  if (!Array.isArray(raw.categories)) return { ok: false };
  const categories = raw.categories.map(readRow);
  if (categories.some((row) => row === null)) return { ok: false };

  return { ok: true, body: { basis: raw.basis, referenceDate: reference, categories } };
};
