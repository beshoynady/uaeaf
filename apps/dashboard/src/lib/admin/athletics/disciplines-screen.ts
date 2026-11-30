import { hasPermission } from "@/lib/auth/permissions";
import { fetchAsUser, readGrants } from "@/lib/auth/session";
import { isMongoId } from "@/lib/admin/request-shapes";
import { toMediaOptions } from "@/lib/admin/media-options";
import type { MediaAssetOption } from "@/components/admin/pages/media-picker";
import type { EditorialState } from "@/lib/admin/editorial-state";
import type { PermissionGrant } from "@/lib/auth/permissions";
import type { LocalizedText } from "@/lib/api/types";
import type { AppLocale } from "@/i18n/routing";
import { readSeasons } from "./age-categories-screen";
import { toAgeCategorySets } from "./age-category-draft";
import { toAdminDiscipline, toAdminDisciplines } from "./discipline-draft";
import type { AdminCompetition, AdminDiscipline } from "./discipline-draft";

/**
 * What the disciplines screens read before they draw (dash-01, dash-02,
 * dash-03).
 *
 * Decided on the server, as every administration screen decides it: a reader
 * without `disciplines:Read` never receives a discipline, and each control is
 * offered from the grants the API will check. Hiding a control is
 * presentation; the refusal itself is upstream.
 *
 * Four outcomes are kept apart — refused, unreachable, gone, and the screen —
 * because a 404 and a 403 send a reader to two different places.
 * `GET /disciplines/:id` answers 200 with an empty body for an id that names
 * nothing (api-contracts §2, gap 1); `fetchAsUser` reads that, like a 403, as
 * `null`, and since the grant was checked first it is the missing record
 * here, never a refusal.
 */

export interface DisciplinePermissions {
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
  /** The operational switches and the public order (owner Decision 1). */
  canPublish: boolean;
}

export const disciplinePermissions = (grants: readonly PermissionGrant[]): DisciplinePermissions => ({
  canCreate: hasPermission(grants, "disciplines", "Create"),
  canUpdate: hasPermission(grants, "disciplines", "Update"),
  canArchive: hasPermission(grants, "disciplines", "Archive"),
  canPublish: hasPermission(grants, "disciplines", "Publish"),
});

type Outcome<T> = { status: "denied" } | { status: "unavailable" } | { status: "notFound" } | { status: "ready"; data: T };

const readIf = async (allowed: boolean, path: string, locale: AppLocale): Promise<unknown> =>
  allowed ? fetchAsUser<unknown>(path, locale).catch(() => null) : null;

// ── The list (dash-01) ───────────────────────────────────────────────────────

export type DisciplinesListScreen = Outcome<{ disciplines: AdminDiscipline[]; permissions: DisciplinePermissions }>;

export const loadDisciplinesList = async (locale: AppLocale): Promise<DisciplinesListScreen> => {
  const grants = await readGrants(locale);
  if (!hasPermission(grants, "disciplines", "Read")) return { status: "denied" };

  let raw: unknown;
  try {
    raw = await fetchAsUser<unknown>("/disciplines", locale);
  } catch {
    // The API is down or restarting. Telling the reader they lack a
    // permission would send them to an administrator to fix a network.
    return { status: "unavailable" };
  }
  // The list always answers an array: `null` here is a 403.
  if (raw === null) return { status: "denied" };

  return { status: "ready", data: { disciplines: toAdminDisciplines(raw), permissions: disciplinePermissions(grants) } };
};

// ── One discipline (dash-02) ─────────────────────────────────────────────────

export interface DisciplineEditorData {
  record: AdminDiscipline | null;
  /** Its place in the public order and the list's length, or `null` for a
   *  new discipline or a failed read. */
  position: { at: number; of: number } | null;
  images: MediaAssetOption[];
  canReadMedia: boolean;
  /** `GET /disciplines/:id/editorial-state`, or `null` (new, or a failed read). */
  editorial: EditorialState | null;
  permissions: DisciplinePermissions;
}

/** The record, or the outcome that stands in for it. */
const readDiscipline = async (
  locale: AppLocale,
  id: string,
): Promise<{ status: "ready"; record: AdminDiscipline } | { status: "unavailable" } | { status: "notFound" }> => {
  // A malformed id is an address that names nothing. Sent upstream it is a
  // cast failure, which would read as the service being down.
  if (!isMongoId(id)) return { status: "notFound" };
  let raw: unknown;
  try {
    raw = await fetchAsUser<unknown>(`/disciplines/${id}`, locale);
  } catch {
    return { status: "unavailable" };
  }
  const record = raw === null ? null : toAdminDiscipline(raw);
  // An archived discipline is not editable here: the list does not show it
  // and nothing on these screens restores it.
  if (!record || (raw as { archivedAt?: unknown }).archivedAt) return { status: "notFound" };
  return { status: "ready", record };
};

export const loadDisciplineEditor = async (
  locale: AppLocale,
  id: string | null,
): Promise<Outcome<DisciplineEditorData>> => {
  const grants = await readGrants(locale);
  // Adding needs Create; opening an existing one needs Read.
  if (!hasPermission(grants, "disciplines", id === null ? "Create" : "Read")) return { status: "denied" };

  let record: AdminDiscipline | null = null;
  if (id !== null) {
    const read = await readDiscipline(locale, id);
    if (read.status !== "ready") return read;
    record = read.record;
  }

  const canReadMedia = hasPermission(grants, "mediaAssets", "Read");
  const [media, list, editorial] = await Promise.all([
    readIf(canReadMedia, "/media-assets", locale),
    readIf(record !== null, "/disciplines", locale),
    record ? fetchAsUser<EditorialState>(`/disciplines/${record.id}/editorial-state`, locale).catch(() => null) : null,
  ]);

  const ids = toAdminDisciplines(list).map((entry) => entry.id);
  const at = record ? ids.indexOf(record.id) : -1;
  const base = disciplinePermissions(grants);

  return {
    status: "ready",
    data: {
      record,
      position: at >= 0 ? { at: at + 1, of: ids.length } : null,
      images: toMediaOptions(Array.isArray(media) ? media : null),
      canReadMedia: canReadMedia && media !== null,
      editorial: (editorial as EditorialState | null) ?? null,
      // A new discipline is saved by `Create`, an existing one by `Update`.
      permissions: { ...base, canUpdate: id === null ? base.canCreate : base.canUpdate },
    },
  };
};

// ── One competition (dash-03) ────────────────────────────────────────────────

export interface AgeCategoryOption {
  code: string;
  name: LocalizedText;
}

/**
 * The youngest-category picker's choices: the current season's stored set,
 * which is what the API checks the code against.
 *
 * - `ready`: the set's codes, in its print order.
 * - `noSet`: there is no current season, or it has no set yet — only "none"
 *   can be saved (`ageCategoryUnknown` otherwise).
 * - `hidden`: the reader may not read the sets; the stored code is still
 *   shown and sent back.
 */
export type AgeCategoryChoices =
  | { status: "ready"; seasonName: LocalizedText; options: AgeCategoryOption[] }
  | { status: "noSet" }
  | { status: "hidden" };

const readAgeCategoryChoices = async (
  grants: readonly PermissionGrant[],
  locale: AppLocale,
): Promise<AgeCategoryChoices> => {
  if (!hasPermission(grants, "ageCategorySets", "Read")) return { status: "hidden" };
  const seasons = await readSeasons(grants, locale);
  const current = seasons.find((season) => season.isCurrent);
  if (!current) return { status: "noSet" };
  const raw = await fetchAsUser<unknown>(`/age-category-sets?seasonId=${current.id}`, locale).catch(() => undefined);
  if (raw === undefined || raw === null) return { status: "hidden" };
  const set = toAgeCategorySets(raw).find((entry) => entry.seasonId === current.id);
  if (!set) return { status: "noSet" };
  return {
    status: "ready",
    seasonName: current.name,
    options: set.categories.map((category) => ({ code: category.code, name: category.name })),
  };
};

export interface CompetitionEditorData {
  discipline: AdminDiscipline;
  competition: AdminCompetition | null;
  position: { at: number; of: number } | null;
  ageCategories: AgeCategoryChoices;
  images: MediaAssetOption[];
  canReadMedia: boolean;
  permissions: DisciplinePermissions;
}

export const loadCompetitionEditor = async (
  locale: AppLocale,
  disciplineId: string,
  competitionId: string | null,
): Promise<Outcome<CompetitionEditorData>> => {
  const grants = await readGrants(locale);
  // Adding a competition is an update of its discipline upstream.
  if (!hasPermission(grants, "disciplines", competitionId === null ? "Update" : "Read")) return { status: "denied" };

  const read = await readDiscipline(locale, disciplineId);
  if (read.status !== "ready") return read;
  const discipline = read.record;

  let competition: AdminCompetition | null = null;
  if (competitionId !== null) {
    competition = discipline.competitions.find((entry) => entry.id === competitionId) ?? null;
    if (!competition) return { status: "notFound" };
  }

  const canReadMedia = hasPermission(grants, "mediaAssets", "Read");
  const [media, ageCategories] = await Promise.all([
    readIf(canReadMedia, "/media-assets", locale),
    readAgeCategoryChoices(grants, locale),
  ]);
  const at = competition ? discipline.competitions.findIndex((entry) => entry.id === competition.id) : -1;

  return {
    status: "ready",
    data: {
      discipline,
      competition,
      position: at >= 0 ? { at: at + 1, of: discipline.competitions.length } : null,
      ageCategories,
      images: toMediaOptions(Array.isArray(media) ? media : null),
      canReadMedia: canReadMedia && media !== null,
      permissions: disciplinePermissions(grants),
    },
  };
};

/** Where the public site lives, for the preview links (P12: «معاينة» opens
 *  the published page). Outside production the local site is the honest
 *  default; in production an unset address hides the link (the age
 *  categories' and homepage hero's rule). */
export const publicSiteUrl = (): string | null =>
  process.env.UAEAF_SITE_URL || (process.env.NODE_ENV === "production" ? null : "http://localhost:3001");
