import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buildMetadata } from "@/lib/seo/metadata";
import type { AppLocale } from "@/i18n/routing";

/**
 * `/disciplines` → `/athletics#disciplines` (plan Task 10).
 *
 * The disciplines are a section of the athletics hub now, each with its own
 * page under `/athletics/disciplines/<slug>`. A permanent redirect (308) keeps
 * every link and bookmark to the old address working and tells a crawler the
 * address moved, so the old URL leaves the index for the new one rather than
 * sitting beside it. The fragment lands the reader on the section.
 */

const TARGET = "/athletics";

type Params = Promise<{ locale: AppLocale }>;

/**
 * Normally never sent: the redirect answers before any HTML. It exists for the
 * one case where it is (a redirect after streaming has begun degrades to a
 * meta refresh): the head then names the hub as canonical and keeps this
 * address out of the index. Built through `buildMetadata`, as every route's is.
 */
export const generateMetadata = async ({ params }: { params: Params }): Promise<Metadata> => {
  const { locale } = await params;
  const [nav, site] = await Promise.all([
    getTranslations({ locale, namespace: "Nav" }),
    getTranslations({ locale, namespace: "Metadata" }),
  ]);
  return buildMetadata({
    locale,
    route: TARGET,
    title: `${nav("athletics")} | ${site("title")}`,
    description: site("description"),
    indexable: false,
  });
};

const DisciplinesPage = async ({ params }: { params: Params }) => {
  const { locale } = await params;
  permanentRedirect(`/${locale}${TARGET}#disciplines`);
};

export default DisciplinesPage;
