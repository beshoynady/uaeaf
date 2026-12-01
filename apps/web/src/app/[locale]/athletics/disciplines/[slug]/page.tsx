import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState, SectionHeading } from "@uaeaf/brand-ui";
import { ANCHOR_OFFSET, CompetitionCard, SECTION_TITLE } from "@/components/pages/athletics/competition-card";
import { DisciplineHero } from "@/components/pages/athletics/discipline-hero";
import { DisciplinePager, DisciplineSwitcher } from "@/components/pages/athletics/discipline-switcher";
import { NearestClubs } from "@/components/pages/athletics/nearest-clubs";
import { FOCUS } from "@/components/ui/interactive";
import { Section } from "@/components/ui/section";
import { PANEL } from "@/components/ui/surface";
import {
  disciplineRoute,
  fetchDiscipline,
  fetchDisciplines,
  neighboursOf,
} from "@/lib/athletics/athletics-data";
import { BreadcrumbJsonLd } from "@/lib/seo/json-ld";
import { buildMetadata } from "@/lib/seo/metadata";
import type { AppLocale } from "@/i18n/routing";

/**
 * One discipline, at `/athletics/disciplines/<slug>` (plan Task 7, design
 * site-02 desktop and site-03 mobile).
 *
 * A slug that names no visible, published discipline is a 404: the API answers
 * `null` for a hidden, unpublished or unknown slug alike, and `fetchPublic`
 * answers `null` when the API is down, so none of them discloses which.
 *
 * In the order drawn, with the owner's rulings on the design (plan §2):
 * the hero (identity ground, not the design's blue — item 10 and P6), the
 * discipline row, then the page body — the in-page navigation beside it from
 * `lg` — holding `about` above the competitions (decision 5), the competitions,
 * the nearest clubs (empty until phase 2, so not drawn — decision 11), and the
 * previous/next pair. Every heading is from messages and every piece of content
 * from the API (decision 7).
 *
 * Rendered per request, as the season page is: a build that cannot reach the
 * API would otherwise bake the 404 in. The reads underneath stay cached for
 * `PUBLIC_REVALIDATE_SECONDS`.
 */

export const dynamic = "force-dynamic";
export const fetchCache = "default-cache";

type Params = Promise<{ locale: AppLocale; slug: string }>;

const ABOUT_ID = "discipline-about";

export const generateMetadata = async ({ params }: { params: Params }): Promise<Metadata> => {
  const { locale, slug } = await params;
  const discipline = await fetchDiscipline(slug);
  if (!discipline) return { robots: { index: false, follow: true } };

  const site = await getTranslations({ locale, namespace: "Metadata" });
  const name = discipline.name[locale];
  const title = discipline.seo.metaTitle?.[locale]?.trim() || name;
  const description = discipline.seo.metaDescription?.[locale]?.trim() || discipline.description[locale];

  const metadata = buildMetadata({
    locale,
    route: disciplineRoute(discipline.slug),
    title: `${title} | ${site("title")}`,
    description,
    indexable: true,
  });

  // The share image is `seo.ogImage` and nothing else (owner decision 4); with
  // none the page keeps the layout's default card. Added after the builder as
  // the institutional pages add theirs.
  const image = discipline.seo.ogImage;
  if (!image) return metadata;
  const images = [{ url: image.url, width: image.width, height: image.height, alt: image.altText[locale] }];
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images },
    twitter: { ...metadata.twitter, images },
  };
};

const DisciplinePage = async ({ params }: { params: Params }) => {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const [discipline, list, t, tNav] = await Promise.all([
    fetchDiscipline(slug),
    fetchDisciplines(),
    getTranslations({ locale, namespace: "Athletics.discipline" }),
    getTranslations({ locale, namespace: "Nav" }),
  ]);
  if (!discipline) notFound();

  const disciplines = list ?? [];
  const { previous, next } = neighboursOf(disciplines, discipline.slug);
  const name = discipline.name[locale];
  const about = discipline.about?.[locale]?.trim();
  const competitions = discipline.competitions;

  // The page's own navigation lists only what is drawn, so no entry points at
  // nothing. The clubs entry the design draws goes with the clubs section.
  const toc = [
    ...(about ? [{ id: ABOUT_ID, label: t("aboutHeading", { name }) }] : []),
    ...competitions.map((competition) => ({ id: competition.slug, label: competition.name[locale] })),
  ];

  return (
    <>
      {/* The trail the hero draws, less «التخصصات»: it is a part of
          `/athletics` rather than a page, and an item's URL must be one. */}
      <BreadcrumbJsonLd
        locale={locale}
        trail={[
          { name: tNav("home"), route: "/" },
          { name: tNav("athletics"), route: "/athletics" },
          { name, route: disciplineRoute(discipline.slug) },
        ]}
      />

      <DisciplineHero discipline={discipline} locale={locale} />

      <DisciplineSwitcher disciplines={disciplines} currentSlug={discipline.slug} locale={locale} />

      <Section className="py-12 md:py-16">
        <div className="grid gap-6 lg:grid-cols-12 xl:gap-8">
          {toc.length > 1 ? (
            <nav
              aria-label={t("onThisPage")}
              className={`${PANEL} hidden flex-col gap-1 self-start p-4 lg:sticky lg:top-[calc(var(--header-height)+var(--space-8))] lg:col-span-3 lg:flex`}
            >
              <p aria-hidden="true" className="px-3 pb-2 text-label text-[color:var(--color-text-secondary)]">
                {t("onThisPage")}
              </p>
              <ul className="flex list-none flex-col gap-1 p-0">
                {toc.map((entry) => (
                  <li key={entry.id}>
                    <a
                      href={`#${entry.id}`}
                      className={`flex min-h-11 items-center rounded-[var(--radius-md)] px-3 text-body-sm font-semibold hover:bg-[color:var(--color-surface-sunken)] hover:text-[color:var(--color-text-link)] active:text-[color:var(--color-text-link)] ${FOCUS}`}
                    >
                      {entry.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className={`flex min-w-0 flex-col gap-14 ${toc.length > 1 ? "lg:col-span-9" : "lg:col-span-12"}`}>
            {about ? (
              <section id={ABOUT_ID} aria-labelledby={`${ABOUT_ID}-heading`} className={`flex max-w-[68ch] flex-col gap-6 ${ANCHOR_OFFSET}`}>
                <SectionHeading title={<span id={`${ABOUT_ID}-heading`} className={SECTION_TITLE}>{t("aboutHeading", { name })}</span>} />
                <p className="whitespace-pre-line text-body-lg">{about}</p>
              </section>
            ) : null}

            <section aria-labelledby="competitions-heading" className="flex flex-col gap-6">
              <SectionHeading
                title={
                  <span id="competitions-heading" className={SECTION_TITLE}>
                    {t("competitionsHeading", { count: competitions.length, name })}
                  </span>
                }
              />
              {competitions.length === 0 ? (
                <EmptyState title={t("competitionsEmptyTitle")} description={t("competitionsEmptyDescription")} />
              ) : (
                <div className="flex flex-col gap-6">
                  {competitions.map((competition) => (
                    <CompetitionCard key={competition.id} competition={competition} locale={locale} />
                  ))}
                </div>
              )}
            </section>

            {/* Fed by the clubs work in phase 2 (Task 10 adds its filters);
                an empty list draws nothing. */}
            <NearestClubs clubs={[]} />

            <DisciplinePager previous={previous} next={next} locale={locale} />
          </div>
        </div>
      </Section>
    </>
  );
};

export default DisciplinePage;
