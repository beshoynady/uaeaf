import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/interactive";
import { DisciplinesBoard } from "@/components/admin/athletics/disciplines-board";
import { loadDisciplinesList, publicSiteUrl } from "@/lib/admin/athletics/disciplines-screen";
import { UiIcon } from "@/lib/icons/ui-icons";
import { resolveLocale } from "@/i18n/params";

/**
 * The disciplines and their competitions (dash-01).
 *
 * Read on the server so a reader without `disciplines:Read` never receives a
 * discipline, and so each control is offered from the grants the API will
 * check.
 */
const DisciplinesPage = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("Disciplines");
  const common = await getTranslations("Common");
  // The sidebar group's own name, so the trail and the menu cannot disagree.
  const nav = await getTranslations("Nav");
  const screen = await loadDisciplinesList(locale);
  const breadcrumb = [{ label: nav("athletics") }, { label: t("title") }];

  if (screen.status !== "ready") {
    return (
      <>
        <PageHeader title={t("title")} breadcrumb={breadcrumb} />
        <AccessDenied
          title={common("accessDeniedTitle")}
          message={screen.status === "unavailable" ? t("unavailable") : t("accessDenied")}
        />
      </>
    );
  }

  const site = publicSiteUrl();
  const { disciplines, permissions } = screen.data;
  return (
    <>
      <PageHeader
        title={t("title")}
        breadcrumb={breadcrumb}
        actions={
          <div className="flex flex-wrap gap-2">
            {site ? (
              <a href={`${site}/${locale}/athletics`} target="_blank" rel="noreferrer" className={BUTTON_SECONDARY}>
                {t("previewPage")}
              </a>
            ) : null}
            {permissions.canCreate ? (
              <Link href="/athletics/disciplines/new" className={`${BUTTON_PRIMARY} gap-2`}>
                <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
                {t("addDiscipline")}
              </Link>
            ) : null}
          </div>
        }
      />
      <DisciplinesBoard disciplines={disciplines} permissions={permissions} locale={locale} />
    </>
  );
};

export default DisciplinesPage;
