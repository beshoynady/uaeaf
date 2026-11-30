import { beforeEach, describe, expect, it, vi } from "vitest";

/** `/athletics` is indexable and in the sitemap only while Live (plan Task 10); so is every
 *  discipline the public list serves. */
const fetchPublic = vi.fn();
vi.mock("@/lib/api/public-client", () => ({
  fetchPublic: (path: string) => fetchPublic(path) as unknown,
}));

const { isIndexable } = await import("./indexability");
const { findPublicPage } = await import("./public-pages");
const { default: sitemap } = await import("@/app/sitemap");
const { absoluteUrl } = await import("@/lib/seo/metadata");

const ATHLETICS = findPublicPage("athletics")!;

const LIVE = {
  isActive: true,
  sectionOrder: ["whatIs"],
  hiddenSections: [],
  hero: { title: { ar: "ت", en: "t" }, description: { ar: "", en: "" }, image: null },
};

/** The athletics page answers `page`, the discipline list `[sprints]`, and every
 *  other page is switched off so only these two can reach the sitemap. */
const serve = (page: unknown) =>
  fetchPublic.mockImplementation(async (path: string) => {
    if (path === "/athletics-page/public") return page;
    if (path === "/disciplines/public") return [{ slug: "sprints" }];
    return { isActive: false };
  });

const urls = async () => (await sitemap()).map((entry) => entry.url);

beforeEach(() => fetchPublic.mockReset());

describe("the athletics hub's indexability", () => {
  it.each([
    ["switched off", { isActive: false }],
    ["on with nothing Live", null],
  ])("is held back, and out of the sitemap, when %s", async (_state, page) => {
    serve(page);
    await expect(isIndexable(ATHLETICS)).resolves.toBe(false);
    expect(await urls()).not.toContain(absoluteUrl("ar", "/athletics"));
  });

  it("is indexable, and in the sitemap in both languages, once Live", async () => {
    serve(LIVE);
    await expect(isIndexable(ATHLETICS)).resolves.toBe(true);
    expect(await urls()).toEqual(expect.arrayContaining([absoluteUrl("ar", "/athletics"), absoluteUrl("en", "/athletics")]));
  });

  it("lists exactly the disciplines the public list serves", async () => {
    serve({ isActive: false });
    expect(await urls()).toEqual([
      absoluteUrl("ar", "/athletics/disciplines/sprints"),
      absoluteUrl("en", "/athletics/disciplines/sprints"),
    ]);
  });
});
