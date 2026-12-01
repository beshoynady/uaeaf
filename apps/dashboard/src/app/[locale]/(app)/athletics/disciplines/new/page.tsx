import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { DisciplineForm } from "@/components/admin/athletics/discipline-form";
import { loadDisciplineEditor } from "@/lib/admin/athletics/disciplines-screen";
import { resolveLocale } from "@/i18n/params";

/** Adding a discipline (dash-02, empty). Needs `disciplines:Create`. */
const NewDisciplinePage = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const locale = await resolveLocale(params);
  setRequestLocale(locale);

  const t = await getTranslations("Disciplines");
  const common = await getTranslations("Common");
  const nav = await getTranslations("Nav");
  const screen = await loadDisciplineEditor(locale, null);
  const header = (
    <PageHeader
      title={t("newTitle")}
      breadcrumb={[{ label: nav("athletics") }, { label: t("title"), href: `/${locale}/athletics/disciplines` }]}
    />
  );

  if (screen.status !== "ready") {
    return (
      <>
        {header}
        <AccessDenied
          title={common("accessDeniedTitle")}
          message={screen.status === "unavailable" ? t("unavailable") : t("accessDeniedCreate")}
        />
      </>
    );
  }

  const { data } = screen;
  return (
    <>
      {header}
      <DisciplineForm
        record={null}
        position={null}
        images={data.images}
        canReadMedia={data.canReadMedia}
        editorial={null}
        permissions={data.permissions}
        previewHref={null}
        locale={locale}
      />
    </>
  );
};

export default NewDisciplinePage;
