import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { AgeCategoryEditor } from "@/components/admin/athletics/age-category-editor";
import { loadAgeCategoriesScreen } from "@/lib/admin/athletics/age-categories-screen";
import { resolveLocale } from "@/i18n/params";

/** Where the public site lives. Outside production the local site is the
 *  honest default; in production an unset address hides the preview link
 *  (the homepage hero screen's rule). */
const siteUrl = (): string | null =>
  process.env.UAEAF_SITE_URL || (process.env.NODE_ENV === "production" ? null : "http://localhost:3001");

/**
 * The age categories of each season (dash-04 / dash-04b).
 *
 * Read on the server so a reader without `ageCategorySets:Read` never
 * receives a set, and so each write is offered from the grants the API will
 * check. The season is in the address (`?season=`); see the loader.
 */
const AgeCategoriesPage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) => {
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("AgeCategories");
  const common = await getTranslations("Common");
  // The sidebar group's own name, so the trail and the menu cannot disagree.
  const nav = await getTranslations("Nav");
  const requested = (await searchParams).season;
  const screen = await loadAgeCategoriesScreen(locale, typeof requested === "string" ? requested : null);

  if (screen.status !== "ready") {
    return (
      <>
        <PageHeader title={t("title")} breadcrumb={[{ label: nav("athletics") }, { label: t("title") }]} />
        <AccessDenied
          title={common("accessDeniedTitle")}
          message={screen.status === "unavailable" ? t("unavailable") : t("accessDenied")}
        />
      </>
    );
  }

  const site = siteUrl();
  const { data } = screen;
  return (
    <AgeCategoryEditor
      // A different season or set is a different form: remounting is what
      // throws the old draft away once the switch has been confirmed.
      key={`${data.season?.id ?? "none"}:${data.set?.id ?? "none"}`}
      seasons={data.seasons}
      season={data.season}
      set={data.set}
      copySource={data.copySource}
      editorial={data.editorial}
      usage={data.usage}
      permissions={data.permissions}
      trail={nav("athletics")}
      previewHref={site ? `${site}/${locale}/athletics#ages` : null}
      locale={locale}
      currentYear={new Date().getFullYear()}
    />
  );
};

export default AgeCategoriesPage;
