import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { CompetitionForm } from "@/components/admin/athletics/competition-form";
import { loadCompetitionEditor } from "@/lib/admin/athletics/disciplines-screen";
import { localized } from "@/lib/api/types";
import { resolveLocale } from "@/i18n/params";

/** Adding a competition to a discipline (dash-03, empty). An update of the
 *  discipline upstream, so it needs `disciplines:Update`. */
const NewCompetitionPage = async ({ params }: { params: Promise<{ locale: string; id: string }> }) => {
  const { id } = await params;
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("Disciplines");
  const common = await getTranslations("Common");
  const nav = await getTranslations("Nav");
  const screen = await loadCompetitionEditor(locale, id, null);

  const discipline = screen.status === "ready" ? screen.data.discipline : null;
  const breadcrumb = [
    { label: nav("athletics") },
    { label: t("title"), href: `/${locale}/athletics/disciplines` },
    ...(discipline
      ? [{ label: localized(discipline.name, locale), href: `/${locale}/athletics/disciplines/${discipline.id}/edit` }]
      : []),
  ];
  const header = <PageHeader title={t("newCompetitionTitle")} breadcrumb={breadcrumb} />;

  if (screen.status === "notFound") {
    return (
      <>
        {header}
        <EmptyState icon="inbox" title={t("notFoundTitle")} body={t("notFoundBody")} />
      </>
    );
  }

  if (screen.status !== "ready" || discipline === null) {
    return (
      <>
        {header}
        <AccessDenied
          title={common("accessDeniedTitle")}
          message={screen.status === "unavailable" ? t("unavailable") : t("accessDeniedUpdate")}
        />
      </>
    );
  }

  const { data } = screen;
  return (
    <>
      {header}
      <CompetitionForm
        discipline={discipline}
        competition={null}
        position={null}
        ageCategories={data.ageCategories}
        images={data.images}
        canReadMedia={data.canReadMedia}
        permissions={data.permissions}
        previewHref={null}
        locale={locale}
      />
    </>
  );
};

export default NewCompetitionPage;
