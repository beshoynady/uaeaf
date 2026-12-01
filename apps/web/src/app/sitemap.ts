import type { MetadataRoute } from "next";
import { disciplineRoute, fetchDisciplines } from "@/lib/athletics/athletics-data";
import { PUBLIC_PAGES } from "@/lib/pages/public-pages";
import { isIndexable } from "@/lib/pages/indexability";
import { absoluteUrl } from "@/lib/seo/metadata";
import { routing } from "@/i18n/routing";

/**
 * Chapter 14 §13 — XML Sitemap Contract.
 *
 * Two of its rules do the work here:
 *
 *  - "Content in any state other than `Published` MUST NOT appear in any
 *    Sitemap." A page that carries `noindex` because Chapter 14 §11's
 *    content threshold is unmet is exactly that case, so the sitemap and the
 *    robots directive read from the same function. Listing a `noindex` URL
 *    in a sitemap is a contradiction served to crawlers.
 *  - "Separate sitemaps by entity/content type rather than one massive
 *    sitemap." Today the platform has one public content type on this
 *    surface — the twelve singleton pages — so one sitemap *is* the split.
 *    When a second public read appears (articles, clubs, results), it gets
 *    its own file via `generateSitemaps` rather than being appended here.
 *
 * The discipline pages are the one exception so far, and a small one: at
 * most seven, each a part of `/athletics`. `GET /disciplines/public` answers
 * only visible disciplines with something Live, which is exactly the set of
 * slugs whose page answers (a hidden or unpublished one is a 404) and whose
 * head says `index`, so no listed address is withheld.
 *
 * Each entry carries its language alternates, which is §10's requirement
 * expressed in the sitemap as well as in the page head — Google reads both,
 * and a disagreement between them is worse than either alone.
 */
export const revalidate = 3600;

/** One route in every locale, each entry naming the others. */
const entriesFor = (route: string): MetadataRoute.Sitemap =>
  routing.locales.map((locale) => ({
    url: absoluteUrl(locale, route),
    alternates: {
      languages: Object.fromEntries(routing.locales.map((other) => [other, absoluteUrl(other, route)])),
    },
  }));

const sitemap = async (): Promise<MetadataRoute.Sitemap> => {
  const entries: MetadataRoute.Sitemap = [];

  for (const page of PUBLIC_PAGES) {
    if (!(await isIndexable(page))) continue;
    entries.push(...entriesFor(page.route));
  }

  // Every discipline page the API serves: each is `index` in its own head
  // whenever it answers at all, so the two agree.
  const disciplines = (await fetchDisciplines()) ?? [];
  for (const discipline of disciplines) entries.push(...entriesFor(disciplineRoute(discipline.slug)));

  return entries;
};

export default sitemap;
