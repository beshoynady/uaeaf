import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { AthleticsPageEditor } from "@/components/admin/athletics/page-editor";
import { loadAthleticsPageScreen } from "@/lib/admin/athletics/athletics-page-screen";
import { publicSiteUrl } from "@/lib/admin/athletics/disciplines-screen";
import { resolveLocale } from "@/i18n/params";

/**
 * The «تعرّف على ألعاب القوى» page (dash-06).
 *
 * Read on the server so a reader without `athleticsPage:Read` never receives
 * the draft, and so each control is offered from the grants the API will
 * check. Before the first save there is no row: the editor opens empty, and
 * the first save creates it, switched off.
 */
const AthleticsContentPage = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("AthleticsPage");
  const common = await getTranslations("Common");
  // The sidebar group's own name, so the trail and the menu cannot disagree.
  const nav = await getTranslations("Nav");
  const screen = await loadAthleticsPageScreen(locale);
  const header = <PageHeader title={t("title")} breadcrumb={[{ label: nav("athletics") }, { label: t("title") }]} />;

  if (screen.status !== "ready") {
    return (
      <>
        {header}
        <AccessDenied
          title={common("accessDeniedTitle")}
          message={screen.status === "unavailable" ? t("unavailable") : t("accessDenied")}
        />
      </>
    );
  }

  const site = publicSiteUrl();
  const { data } = screen;
  return (
    <>
      {header}
      <AthleticsPageEditor
        record={data.record}
        images={data.images}
        canReadMedia={data.canReadMedia}
        editorial={data.editorial}
        permissions={data.permissions}
        previewHref={site ? `${site}/${locale}/athletics` : null}
        locale={locale}
      />
    </>
  );
};

export default AthleticsContentPage;
