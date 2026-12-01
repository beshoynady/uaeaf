import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { DisciplineForm } from "@/components/admin/athletics/discipline-form";
import { loadDisciplineEditor, publicSiteUrl } from "@/lib/admin/athletics/disciplines-screen";
import { localized } from "@/lib/api/types";
import { resolveLocale } from "@/i18n/params";

/**
 * Changing one discipline (dash-02).
 *
 * Four outcomes, kept apart: refused, unreachable, gone, and the form. An id
 * that names no discipline answers 200 with an empty body upstream
 * (api-contracts §2, gap 1); the loader turns that into "gone", which is
 * drawn as a not-found page rather than a refusal.
 */
const EditDisciplinePage = async ({ params }: { params: Promise<{ locale: string; id: string }> }) => {
  const { id } = await params;
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("Disciplines");
  const common = await getTranslations("Common");
  const nav = await getTranslations("Nav");
  const screen = await loadDisciplineEditor(locale, id);

  const record = screen.status === "ready" ? screen.data.record : null;
  const header = (
    <PageHeader
      title={record ? t("editTitle", { name: localized(record.name, locale) }) : t("editFallbackTitle")}
      breadcrumb={[{ label: nav("athletics") }, { label: t("title"), href: `/${locale}/athletics/disciplines` }]}
    />
  );

  if (screen.status === "notFound") {
    return (
      <>
        {header}
        <EmptyState icon="inbox" title={t("notFoundTitle")} body={t("notFoundBody")} />
      </>
    );
  }

  if (screen.status !== "ready" || record === null) {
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
      <DisciplineForm
        key={record.id}
        record={record}
        position={data.position}
        images={data.images}
        canReadMedia={data.canReadMedia}
        editorial={data.editorial}
        permissions={data.permissions}
        previewHref={site ? `${site}/${locale}/athletics/disciplines/${record.slug}` : null}
        locale={locale}
      />
    </>
  );
};

export default EditDisciplinePage;
