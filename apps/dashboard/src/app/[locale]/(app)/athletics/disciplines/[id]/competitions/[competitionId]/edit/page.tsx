import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { CompetitionForm } from "@/components/admin/athletics/competition-form";
import { loadCompetitionEditor, publicSiteUrl } from "@/lib/admin/athletics/disciplines-screen";
import { localized } from "@/lib/api/types";
import { resolveLocale } from "@/i18n/params";

/**
 * Changing one competition (dash-03). Gone when the discipline or the
 * competition no longer exists; a not-found page, never a refusal.
 */
const EditCompetitionPage = async ({
  params,
}: {
  params: Promise<{ locale: string; id: string; competitionId: string }>;
}) => {
  const { id, competitionId } = await params;
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("Disciplines");
  const common = await getTranslations("Common");
  const nav = await getTranslations("Nav");
  const screen = await loadCompetitionEditor(locale, id, competitionId);

  const discipline = screen.status === "ready" ? screen.data.discipline : null;
  const competition = screen.status === "ready" ? screen.data.competition : null;
  const breadcrumb = [
    { label: nav("athletics") },
    { label: t("title"), href: `/${locale}/athletics/disciplines` },
    ...(discipline
      ? [{ label: localized(discipline.name, locale), href: `/${locale}/athletics/disciplines/${discipline.id}/edit` }]
      : []),
  ];
  const header = (
    <PageHeader
      title={
        competition
          ? t("editCompetitionTitle", { name: localized(competition.name, locale) })
          : t("editCompetitionFallbackTitle")
      }
      breadcrumb={breadcrumb}
    />
  );

  if (screen.status === "notFound") {
    return (
      <>
        {header}
        <EmptyState icon="inbox" title={t("competitionNotFoundTitle")} body={t("notFoundBody")} />
      </>
    );
  }

  if (screen.status !== "ready" || discipline === null || competition === null) {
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
      <CompetitionForm
        key={competition.id}
        discipline={discipline}
        competition={competition}
        position={data.position}
        ageCategories={data.ageCategories}
        images={data.images}
        canReadMedia={data.canReadMedia}
        permissions={data.permissions}
        previewHref={site ? `${site}/${locale}/athletics/disciplines/${discipline.slug}#${competition.slug}` : null}
        locale={locale}
      />
    </>
  );
};

export default EditCompetitionPage;
