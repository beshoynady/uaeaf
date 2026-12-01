import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripComments } from "@uaeaf/design-tokens/testing";
import { PREPARING_PAGES, PUBLIC_PAGES } from "@/lib/pages/public-pages";

/**
 * Chapter 14, enforced mechanically.
 *
 * Chapter 20's Shared Rule is absolute — every public template "MUST fully
 * implement Chapter 14 — SEO", with "no exceptions for any public-facing
 * page". A rule stated that strongly and checked by nobody is a rule that
 * holds until the twelfth page, which is written in a hurry and forgets the
 * canonical.
 *
 * These check the mechanical half. Whether a description is *good* is a
 * judgement; whether one exists at all is not.
 */

const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "app");
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const routeFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return entry === "page.tsx" ? [full] : [];
  });

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx$/.test(entry) && !/\.(spec|test)\.tsx$/.test(entry) ? [full] : [];
  });

/** The catch-all is the absence of a page, not a page: it calls `notFound()`
 *  and renders nothing. Exempted by name rather than by pattern so a real
 *  route can never be excluded by accident. */
const NOT_A_PAGE = ["src/app/[locale]/[...rest]/page.tsx"];

/**
 * Routes that exist but are not public pages, so the registry rule below does
 * not apply to them. Exempted by name, for the same reason `NOT_A_PAGE` is: a
 * pattern would eventually swallow a real page.
 *
 * `brand-kit` is the Brand UI Kit's own reference page (ADR-0098 D7): every
 * component on every surface, in both themes and both directions, used to
 * verify the library visually. It calls `notFound()` outside development, is
 * `noindex`, is linked from nothing, and is deliberately absent from
 * `PUBLIC_PAGES` — which is what keeps it out of the sitemap. It still needs to
 * be a real `page.tsx` rather than a route handler like `/api/colour-review`,
 * because its whole purpose is to render the actual React components, two of
 * which are interactive.
 */
const NOT_A_PUBLIC_PAGE = ["/brand-kit"];

const ROUTES = routeFiles(APP)
  .map((file) => ({
    file: file.replace(APP, "src/app").split("\\").join("/"),
    source: stripComments(readFileSync(file, "utf-8")),
  }))
  .filter(({ file }) => !NOT_A_PAGE.includes(file));

describe("every public page implements Chapter 14", () => {
  it("finds route files to check, so the rules below cannot pass vacuously", () => {
    // Twelve registered pages plus the homepage.
    expect(ROUTES.length).toBeGreaterThanOrEqual(PUBLIC_PAGES.length);
  });

  it("declares metadata on every route", () => {
    // §3: Meta Title, Meta Description and a Social Sharing Image "MUST exist
    // for every page without exception". A route with no `generateMetadata`
    // and no `metadata` export inherits the layout's, which names the site
    // rather than the page — so every page would share one title. Either form
    // of the export counts: new code prefers arrow functions (CLAUDE.md §30).
    const offenders = ROUTES.filter(
      ({ source }) => !/export (async )?(function generateMetadata|const (generateMetadata|metadata)\b)/.test(source),
    ).map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("routes every page's metadata through the shared builder", () => {
    // §5 canonical and §10 hreflang are emitted by `buildMetadata` and
    // nowhere else. A route that hand-rolls a `Metadata` object gets a title
    // and silently loses both — which is invisible in review and invisible in
    // the browser, and shows up months later as duplicate-content dilution.
    // The two page builders both end in `buildMetadata`.
    const offenders = ROUTES.filter(
      ({ source }) =>
        /generateMetadata/.test(source) &&
        !/buildStaticPageMetadata|buildPreparingPageMetadata|buildMetadata/.test(source),
    ).map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("has a route file for every registered page, and a registry entry for every route", () => {
    // The two drift in opposite directions and both are silent: a registered
    // page with no file is a 404 in the sitemap, and a file with no registry
    // entry has no register, no schema type and no indexability rule. A page
    // in preparation is registered too, under the route its full page takes.
    const pages = [...PUBLIC_PAGES, ...PREPARING_PAGES];
    const missingFiles = pages.filter(
      (page) => !existsSync(join(APP, "[locale]", ...page.route.split("/").filter(Boolean), "page.tsx")),
    ).map((page) => page.route);
    expect(missingFiles).toEqual([]);

    const registered = new Set(pages.map((page) => page.route));
    const unregistered = ROUTES.map(({ file }) => file)
      .map((file) => file.replace("src/app/[locale]", "").replace("/page.tsx", ""))
      // A dynamic route is not a page in the registry's sense: it is one file
      // serving every article, and its register, its structured-data type and
      // its indexability come from the record it renders rather than from a
      // fixed row. Its PARENT is registered, which is what the sitemap and the
      // navigation need — and the entity's own addresses are enumerated by
      // `sitemap-news.ts` from the API, not from this list.
      .filter((route) => !route.includes("["))
      .filter((route) => !NOT_A_PUBLIC_PAGE.includes(route))
      .filter((route) => route !== "" && !registered.has(route));
    expect(unregistered).toEqual([]);
  });
});

describe("document structure", () => {
  const SOURCES = sourceFiles(SRC).map((file) => ({
    file: file.replace(SRC, "src").split("\\").join("/"),
    source: stripComments(readFileSync(file, "utf-8")),
  }));

  it("keeps the page heading in one component", () => {
    // §2: "exactly one `<h1>`". The way that breaks is not a page with two
    // headings — it is a section component that grows one. Keeping every
    // `<h1>` inside the hero makes the count structural rather than a thing
    // to remember.
    // The hero owns the heading for every listing page. The homepage and the
    // 404 each carry their own because neither takes a hero — the homepage is
    // a placeholder pending its approved sections, and a 404 has no record to
    // draw a title from.
    const ALLOWED = [
      "src/components/ui/page-hero.tsx",
      // The contact page opens with a photographic hero of its own rather than
      // the shared one, so it owns its `<h1>` for the same reason `page-hero`
      // does — the heading and the composition it sits in are one thing.
      "src/components/pages/contact/contact-hero.tsx",
      // The identity-lines hero of the President's Message and Vision &
      // Mission owns its `<h1>` for the same reason: heading and composition
      // are one thing.
      "src/components/ui/identity-hero.tsx",
      // The homepage hero owns its `<h1>` for the same reason, with one
      // difference worth stating: its `<h1>` is not any slide's title. The
      // slides rotate and are promotional, so none of them is the page's
      // heading; the `<h1>` is the federation's own name, visually hidden and
      // labelling the section, and it belongs to the composition that carries
      // it rather than to the route above it.
      "src/components/pages/home/hero.tsx",
      // `page.tsx` keeps one for the state where the hero has no slides — the
      // API unreachable, or the page not filled in — which renders the site's
      // name and one sentence instead, and stays `noindex` while it does.
      "src/app/[locale]/page.tsx",
      "src/app/[locale]/not-found.tsx",
      // An article's headline is its `<h1>`, and it belongs to the article's
      // own composition rather than to a shared hero: the story opens with its
      // headline, its standfirst and its byline as one block, which is not the
      // shape `page-hero` draws.
      "src/components/pages/news/article-screen.tsx",
      // A committee opens on its name over a photographic band, with the chair,
      // the body it reports to and four facts read as one object. A person's
      // profile opens on their name alone, over a drawn stadium, revealed a
      // word at a time. Neither is the shape `page-hero` draws, and in both the
      // heading is part of the composition rather than a string handed to a
      // shared band — the same reason the article screen keeps its own.
      "src/components/pages/governance/committee/committee-hero.tsx",
      "src/components/pages/governance/profile/opening-scene.tsx",
      // The athletics hub draws its track artwork (owner decision 10), which page-hero has no layer for.
      "src/components/pages/athletics/athletics-hero.tsx",
    ];
    const offenders = SOURCES.filter(
      ({ file, source }) => /<h1[\s>]/.test(source) && !ALLOWED.includes(file),
    ).map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("gives every image an alt or hides it", () => {
    // §6 consumes Chapter 8 L6 §M.7. An image with neither is announced by
    // its filename, which is the worst of both outcomes.
    const offenders: string[] = [];
    for (const { file, source } of SOURCES) {
      for (const [tag] of source.matchAll(/<(?:Image|img)\s[^>]*\/?>/g)) {
        if (!/\salt=/.test(tag) && !/aria-hidden/.test(tag)) {
          offenders.push(`${file}: ${tag.slice(0, 60)}…`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("never makes a div clickable, unless it is a scrim that duplicates a real control", () => {
    // A `<div onClick>` is not focusable, not keyboard-operable, and not a
    // link to a crawler. Chapter 14 §5's internal-linking requirement and
    // WCAG 2.1.1 both fail on the same element.
    //
    // One shape is exempt, and narrowly: an `aria-hidden` scrim behind an open
    // disclosure. It adds no destination and no capability — every viewer can
    // already close the panel with the toggle button or Escape, both of which
    // are tested. Tapping outside is a pointer convenience layered on top, and
    // giving the scrim a role or a tabstop would ADD an announced control that
    // says nothing, which is the worse outcome for exactly the readers this
    // rule protects. The exemption requires `aria-hidden="true"` in the same
    // tag, so it cannot quietly cover a real control.
    const offenders: string[] = [];
    for (const { file, source } of SOURCES) {
      // `[^>]*` cannot be used to reach the end of the tag: an arrow function
      // in a handler (`onClick={() => …}`) contains a `>`, so the match stops
      // there. The opening `<div … onClick` is enough to identify the element,
      // and the window after it is what the exemption is judged on.
      for (const match of source.matchAll(/<(?:div|span)\s[^>]*onClick/g)) {
        const window = source.slice(match.index, match.index + 400);
        if (/aria-hidden="true"/.test(window) && /nav-scrim/.test(window)) continue;
        offenders.push(`${file}: ${match[0].slice(0, 60)}…`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
