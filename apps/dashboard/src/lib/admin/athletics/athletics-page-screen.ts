import { hasPermission } from "@/lib/auth/permissions";
import { fetchAsUser, readGrants } from "@/lib/auth/session";
import { toMediaOptions } from "@/lib/admin/media-options";
import type { MediaAssetOption } from "@/components/admin/pages/media-picker";
import type { EditorialState } from "@/lib/admin/editorial-state";
import type { AppLocale } from "@/i18n/routing";
import { toAthleticsPage } from "./athletics-page-draft";
import type { AthleticsPageAdmin } from "./athletics-page-draft";

/**
 * What the athletics page editor reads before it draws (dash-06).
 *
 * `GET /athletics-page/draft` answers `null` until the first save.
 * `fetchAsUser` reads a 403 as `null` too, but the grant is checked first, so
 * here `null` is the empty singleton: the form opens empty, and the first
 * save creates the row. It is never a not-found page.
 */

export interface AthleticsPagePermissions {
  canUpdate: boolean;
  /** The activation switch (§5: `athleticsPage:Publish`). */
  canPublish: boolean;
  /** Each quick link is offered only where it would open. */
  canReadDisciplines: boolean;
  canReadAgeCategories: boolean;
}

export type AthleticsPageScreen =
  | { status: "denied" }
  | { status: "unavailable" }
  | {
      status: "ready";
      data: {
        /** `null` before the first save. */
        record: AthleticsPageAdmin | null;
        images: MediaAssetOption[];
        canReadMedia: boolean;
        /** `null` before the first save or after a failed read. */
        editorial: EditorialState | null;
        permissions: AthleticsPagePermissions;
      };
    };

export const loadAthleticsPageScreen = async (locale: AppLocale): Promise<AthleticsPageScreen> => {
  const grants = await readGrants(locale);
  if (!hasPermission(grants, "athleticsPage", "Read")) return { status: "denied" };

  let raw: unknown;
  try {
    raw = await fetchAsUser<unknown>("/athletics-page/draft", locale);
  } catch {
    // The API is down or restarting: not a missing permission.
    return { status: "unavailable" };
  }
  const record = toAthleticsPage(raw);

  const canReadMedia = hasPermission(grants, "mediaAssets", "Read");
  const [media, editorial] = await Promise.all([
    canReadMedia ? fetchAsUser<unknown>("/media-assets", locale).catch(() => null) : null,
    record
      ? fetchAsUser<EditorialState>(`/athletics-page/${record.id}/editorial-state`, locale).catch(() => null)
      : null,
  ]);

  return {
    status: "ready",
    data: {
      record,
      images: toMediaOptions(Array.isArray(media) ? media : null),
      canReadMedia: canReadMedia && media !== null,
      editorial: (editorial as EditorialState | null) ?? null,
      permissions: {
        canUpdate: hasPermission(grants, "athleticsPage", "Update"),
        canPublish: hasPermission(grants, "athleticsPage", "Publish"),
        canReadDisciplines: hasPermission(grants, "disciplines", "Read"),
        canReadAgeCategories: hasPermission(grants, "ageCategorySets", "Read"),
      },
    },
  };
};
