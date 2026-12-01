import { hasPermission } from "@/lib/auth/permissions";
import { fetchAsUser, readGrants } from "@/lib/auth/session";
import { isMongoId } from "@/lib/admin/request-shapes";
import type { EditorialState } from "@/lib/admin/editorial-state";
import type { PermissionGrant } from "@/lib/auth/permissions";
import type { AppLocale } from "@/i18n/routing";
import {
  byNewestStart,
  competitionUsageOf,
  toAgeCategorySets,
  toSeasonOptions,
} from "./age-category-draft";
import type { AdminAgeCategorySet, SeasonOption } from "./age-category-draft";

/**
 * What the age-categories screen reads before it draws (dash-04 / dash-04b).
 *
 * Decided on the server, as every administration screen decides it: a reader
 * without `ageCategorySets:Read` never receives a set, and each write is
 * offered from the grants the API will check. Hiding a control is
 * presentation; the refusal itself is upstream.
 *
 * -- The season ----------------------------------------------------------------
 *
 * The season is part of the address (`?season=<id>`), so a set can be linked
 * to, and switching season is a navigation the editor guards against unsaved
 * work. With no season in the address, or one that names nothing, the current
 * season opens; with none current, the most recently started.
 *
 * The season list is `GET /seasons` for a reader with `seasons:Read`. The
 * sports-data officer, who keeps these sets, holds no season grant at all, so
 * for that reader the list is the public archive instead — the seasons
 * visitors can see. A season that is not public yet cannot be picked by them;
 * that is reported to the owner rather than worked around.
 *
 * -- Reads that cost a part, not the screen -----------------------------------
 *
 * The editorial state, the competitions that use each code, and the season
 * list are each read only where the reader may read them; a refused or failed
 * read leaves that part empty and says so, never the whole screen.
 */

export interface AgeCategoryPermissions {
  canCreate: boolean;
  canUpdate: boolean;
  canPublish: boolean;
}

export type AgeCategoriesScreen =
  | { status: "denied" }
  | { status: "unavailable" }
  | {
      status: "ready";
      data: {
        seasons: SeasonOption[];
        /** The season on screen, or `null` when there are no seasons at all. */
        season: SeasonOption | null;
        /** The season's set, or `null` while it has none. */
        set: AdminAgeCategorySet | null;
        /** The nearest earlier season that has a set, offered as "copy from". */
        copySource: { season: SeasonOption; set: AdminAgeCategorySet } | null;
        /** `GET /age-category-sets/:id/editorial-state`, or `null`. */
        editorial: EditorialState | null;
        /** Competitions per code, or `null` when disciplines could not be read. */
        usage: Record<string, number> | null;
        permissions: AgeCategoryPermissions;
      };
    };

export const ageCategoryPermissions = (grants: readonly PermissionGrant[]): AgeCategoryPermissions => ({
  canCreate: hasPermission(grants, "ageCategorySets", "Create"),
  canUpdate: hasPermission(grants, "ageCategorySets", "Update"),
  canPublish: hasPermission(grants, "ageCategorySets", "Publish"),
});

export const readSeasons = async (grants: readonly PermissionGrant[], locale: AppLocale): Promise<SeasonOption[]> => {
  const path = hasPermission(grants, "seasons", "Read") ? "/seasons" : "/seasons/public";
  const raw = await fetchAsUser<unknown>(path, locale).catch(() => null);
  return toSeasonOptions(raw).sort(byNewestStart);
};

const pickSeason = (seasons: readonly SeasonOption[], requested: string | null): SeasonOption | null =>
  (requested ? seasons.find((season) => season.id === requested) : undefined) ??
  seasons.find((season) => season.isCurrent) ??
  seasons[0] ??
  null;

/** The season started most recently before this one that has a set. The list
 *  is newest first, so that is the first set-holding season after it. */
const copySourceOf = (
  seasons: readonly SeasonOption[],
  season: SeasonOption,
  sets: readonly AdminAgeCategorySet[],
): { season: SeasonOption; set: AdminAgeCategorySet } | null => {
  const at = seasons.findIndex((entry) => entry.id === season.id);
  for (const candidate of seasons.slice(at + 1)) {
    const set = sets.find((entry) => entry.seasonId === candidate.id);
    if (set) return { season: candidate, set };
  }
  return null;
};

export const loadAgeCategoriesScreen = async (
  locale: AppLocale,
  requestedSeason: string | null,
): Promise<AgeCategoriesScreen> => {
  const grants = await readGrants(locale);
  if (!hasPermission(grants, "ageCategorySets", "Read")) {
    return { status: "denied" };
  }

  let rawSets: unknown;
  let seasons: SeasonOption[];
  let disciplines: unknown;
  try {
    [rawSets, seasons, disciplines] = await Promise.all([
      fetchAsUser<unknown>("/age-category-sets", locale),
      readSeasons(grants, locale),
      hasPermission(grants, "disciplines", "Read")
        ? fetchAsUser<unknown>("/disciplines", locale).catch(() => null)
        : Promise.resolve(null),
    ]);
  } catch {
    // The API is down or restarting. Telling the reader they lack a
    // permission would send them to an administrator to fix a network.
    return { status: "unavailable" };
  }
  // `fetchAsUser` answers null only for a 403: the list always returns an array.
  if (rawSets === null) {
    return { status: "denied" };
  }

  const sets = toAgeCategorySets(rawSets);
  const season = pickSeason(seasons, requestedSeason && isMongoId(requestedSeason) ? requestedSeason : null);
  const set = season ? (sets.find((entry) => entry.seasonId === season.id) ?? null) : null;

  const editorial = set
    ? await fetchAsUser<EditorialState>(`/age-category-sets/${set.id}/editorial-state`, locale).catch(() => null)
    : null;

  return {
    status: "ready",
    data: {
      seasons,
      season,
      set,
      copySource: season ? copySourceOf(seasons, season, sets) : null,
      editorial: editorial ?? null,
      usage: disciplines === null ? null : Object.fromEntries(competitionUsageOf(disciplines)),
      permissions: ageCategoryPermissions(grants),
    },
  };
};
