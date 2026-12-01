import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SectionHeading } from "@uaeaf/brand-ui";
import { disciplineIconPath } from "@uaeaf/content/athletics";
import { AgeSection } from "@/components/pages/athletics/age-section";
import { AthleticsFaq } from "@/components/pages/athletics/athletics-faq";
import { AthleticsHero } from "@/components/pages/athletics/athletics-hero";
import { ANCHOR_OFFSET, SECTION_TITLE } from "@/components/pages/athletics/competition-card";
import { DisciplineExplorer, type ExplorerDiscipline } from "@/components/pages/athletics/discipline-explorer";
import { NearestClubs, type NearestClubCard } from "@/components/pages/athletics/nearest-clubs";
import { StartSteps } from "@/components/pages/athletics/start-steps";
import { WhatIs } from "@/components/pages/athletics/what-is";
import { PageInactiveScreen } from "@/components/pages/page-inactive-screen";
import { Section } from "@/components/ui/section";
import {
  fetchAthleticsPage,
  fetchCurrentAgeSet,
  fetchCurrentSeason,
  fetchDisciplineDetails,
  fetchDisciplines,
  isAthleticsPageLive,
  SECTION_ANCHOR,
  type AthleticsSectionKey,
} from "@/lib/athletics/athletics-data";
import { isIndexable } from "@/lib/pages/indexability";
import { findPublicPage } from "@/lib/pages/public-pages";
import { BreadcrumbJsonLd } from "@/lib/seo/json-ld";
import { buildMetadata } from "@/lib/seo/metadata";
import type { AppLocale } from "@/i18n/routing";

/**
 * `/athletics` — «تعرّف على ألعاب القوى» (plan Task 10, design site-01).
 *
 * Three states, from `GET /athletics-page/public` (contract §5):
 *
 * - `{ isActive: false }` — switched off: the in-preparation screen every
 *   switchable page draws (ADR-0102 §D2), `noindex`, out of the sitemap.
 * - `null` — switched on with nothing Live (or no answer from the API): the
 *   same screen and the same `noindex`. There is no page to show yet, and a
 *   404 would break the header's links to it.
 * - Live — the hub.
 *
 * The hub prints the hero, then the sections in the federation's
 * `sectionOrder`, less `hiddenSections`, less every section that has nothing
 * to say: `whatIs` without its record, `disciplines` with none visible,
 * `ages` with no published set for the current season (Review Focus 2 — its
 * hero link goes with it), `start` with no steps, `clubs` until phase 2
 * (decision 11 — every link to `#clubs` goes with it, decision 9) and `faq`
 * with no questions. The hero's section links are built from the same list,
 * so none points at nothing.
 *
 * Headings are messages and content is the API's (decision 7). Every stat is
 * computed except the founding year (decision 5).
 *
 * Rendered per request, as the season and discipline pages are; the reads
 * underneath stay cached for `PUBLIC_REVALIDATE_SECONDS`.
 */

export const dynamic = "force-dynamic";
export const fetchCache = "default-cache";

const PAGE = findPublicPage("athletics")!;

type Params = Promise<{ locale: AppLocale }>;

/** Until phase 2 has a clubs read with a location and an emirate (plan
 *  Task 10, "أقرب نادي"), the page passes no clubs and the section is not drawn. */
const CLUBS: readonly NearestClubCard[] = [];

export const generateMetadata = async ({ params }: { params: Params }): Promise<Metadata> => {
  const { locale } = await params;
  const [record, site, pages, hub] = await Promise.all([
    fetchAthleticsPage(),
    getTranslations({ locale, namespace: "Metadata" }),
    getTranslations({ locale, namespace: "Pages" }),
    getTranslations({ locale, namespace: "Athletics.hub" }),
  ]);
  const live = isAthleticsPageLive(record) ? record : null;

  const title = live?.seo.metaTitle?.[locale]?.trim() || live?.hero?.title[locale]?.trim() || pages("athletics");
  const description =
    live?.seo.metaDescription?.[locale]?.trim() || live?.hero?.description[locale]?.trim() || hub("seoDescription");

  const metadata = buildMetadata({
    locale,
    route: PAGE.route,
    title: `${title} | ${site("title")}`,
    description,
    // Not Live is a title and a status line, below Chapter 14 §11's threshold;
    // `isIndexable` reads the same record, so the sitemap agrees.
    indexable: live !== null && (await isIndexable(PAGE)),
  });

  const image = live ? (live.seo.ogImage ?? live.hero?.image ?? null) : null;
  if (!image) return metadata;
  const images = [{ url: image.url, width: image.width, height: image.height, alt: image.altText[locale] }];
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images },
    twitter: { ...metadata.twitter, images },
  };
};

const AthleticsPage = async ({ params }: { params: Params }) => {
  const { locale } = await params;
  setRequestLocale(locale);

  const record = await fetchAthleticsPage();
  if (!isAthleticsPageLive(record) || !record.hero) {
    return <PageInactiveScreen page={PAGE} locale={locale} />;
  }

  const [list, ageSet, season, tNav, t] = await Promise.all([
    fetchDisciplines(),
    fetchCurrentAgeSet(),
    fetchCurrentSeason(),
    getTranslations({ locale, namespace: "Nav" }),
    getTranslations({ locale, namespace: "Athletics.hub" }),
  ]);
  const disciplines = list ?? [];
  const details = await fetchDisciplineDetails(disciplines);

  const hidden = new Set(record.hiddenSections);
  const whatIs = record.whatIs ?? null;
  const startSteps = record.startSteps ?? [];
  const faq = record.faq ?? [];
  const ages = ageSet && ageSet.categories.length > 0 ? ageSet : null;

  const hasContent: Record<AthleticsSectionKey, boolean> = {
    whatIs: whatIs !== null,
    disciplines: details.length > 0,
    ages: ages !== null,
    start: startSteps.length > 0,
    clubs: CLUBS.length > 0,
    faq: faq.length > 0,
  };
  const sections = record.sectionOrder.filter((key) => !hidden.has(key) && hasContent[key]);
  const drawn = new Set(sections);
  const anchorIf = (key: AthleticsSectionKey) => (drawn.has(key) ? SECTION_ANCHOR[key] : null);

  // The heading names the season the set belongs to; another season's name
  // would be wrong, so anything else falls back to the generic wording.
  const seasonName = ages && season && season.id === ages.seasonId ? season.name[locale] : null;
  const competitionCount = details.reduce((sum, discipline) => sum + discipline.competitions.length, 0);

  const explorer: ExplorerDiscipline[] = details.map((discipline) => ({
    slug: discipline.slug,
    name: discipline.name[locale],
    description: discipline.description[locale],
    iconPath: disciplineIconPath(discipline.iconKey),
    isAvailableInClubs: discipline.isAvailableInClubs,
    cover: discipline.coverImage
      ? {
          url: discipline.coverImage.url,
          alt: discipline.coverImage.altText[locale],
          width: discipline.coverImage.width,
          height: discipline.coverImage.height,
        }
      : null,
    competitions: discipline.competitions.map((competition) => ({
      slug: competition.slug,
      name: competition.name[locale],
      measurement: competition.measurement,
      description: competition.description?.[locale]?.trim() || null,
      rule: competition.rules[0]?.[locale]?.trim() || null,
    })),
  }));

  // The neutral register alternates its two grounds band by band (ADR-0072
  // D5), starting on `base` under the ink hero.
  const groundOf = (index: number): "base" | "sunken" => (index % 2 === 0 ? "base" : "sunken");

  const render = (key: AthleticsSectionKey, index: number) => {
    const ground = groundOf(index);
    switch (key) {
      case "whatIs":
        return whatIs ? (
          <WhatIs
            key={key}
            whatIs={whatIs}
            disciplineCount={disciplines.length}
            competitionCount={competitionCount}
            locale={locale}
            ground={ground}
          />
        ) : null;
      case "disciplines":
        return (
          <Section
            key={key}
            id="disciplines"
            labelledBy="disciplines-heading"
            ground={ground}
            className={`py-16 md:py-20 ${ANCHOR_OFFSET}`}
          >
            <div className="flex flex-col gap-8">
              <SectionHeading
                title={<span id="disciplines-heading" className={SECTION_TITLE}>{t("disciplines.heading")}</span>}
                description={t("disciplines.description")}
              />
              <DisciplineExplorer disciplines={explorer} />
            </div>
          </Section>
        );
      case "ages":
        return ages ? (
          <AgeSection
            key={key}
            set={ages}
            seasonName={seasonName}
            currentYear={new Date().getFullYear()}
            clubsAnchor={anchorIf("clubs")}
            locale={locale}
            ground={ground}
          />
        ) : null;
      case "start":
        return (
          <StartSteps
            key={key}
            steps={startSteps}
            agesAnchor={anchorIf("ages")}
            clubsAnchor={anchorIf("clubs")}
            locale={locale}
            ground={ground}
          />
        );
      case "clubs":
        return (
          <Section key={key} ground={ground} className="py-16 md:py-20">
            <NearestClubs clubs={CLUBS} id="clubs" title={t("clubs.heading")} />
          </Section>
        );
      case "faq":
        return <AthleticsFaq key={key} faq={faq} locale={locale} ground={ground} />;
      default:
        return null;
    }
  };

  return (
    <>
      <BreadcrumbJsonLd
        locale={locale}
        trail={[
          { name: tNav("home"), route: "/" },
          { name: tNav("athletics"), route: PAGE.route },
        ]}
      />
      <AthleticsHero
        title={record.hero.title[locale]}
        description={record.hero.description[locale]?.trim() || undefined}
        image={record.hero.image}
        sections={sections}
        locale={locale}
      />
      {sections.map(render)}
    </>
  );
};

export default AthleticsPage;
