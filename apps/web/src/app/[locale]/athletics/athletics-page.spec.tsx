import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";
import { PageInactiveScreen } from "@/components/pages/page-inactive-screen";
import type {
  AgeCategorySetPublic,
  AthleticsPageLive,
  DisciplineDetail,
} from "@/lib/athletics/athletics-data";

/** `/athletics` (plan Task 10): in preparation unless Live; otherwise `sectionOrder` less hidden or empty
 *  sections, each taking its hero chip and links along (decision 9, Review Focus 2). */

const fetchPublic = vi.fn();
vi.mock("@/lib/api/public-client", () => ({
  fetchPublic: (path: string) => fetchPublic(path) as unknown,
}));
// The real messages, so a missing key fails instead of printing itself.
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const { loadMessages } = await import("@/i18n/messages");
  return {
    setRequestLocale: () => undefined,
    getTranslations: async ({ locale, namespace }: { locale: "ar" | "en"; namespace?: string }) =>
      createTranslator({ locale, messages: loadMessages(locale), namespace: namespace as never }),
  };
});

const { default: AthleticsPage, generateMetadata } = await import("./page");

const text = (ar: string, en: string) => ({ ar, en });

const discipline = (slug: string, name: string): DisciplineDetail => ({
  id: slug,
  slug,
  name: text(name, name),
  description: text("وصف", "About"),
  iconKey: "sprints",
  isInternationallyCertified: true,
  isAvailableInClubs: true,
  coverImage: null,
  about: null,
  seo: { metaTitle: null, metaDescription: null, ogImage: null },
  competitions: [],
  publishedAt: "2026-11-30T00:00:00.000Z",
});

const SPRINTS = discipline("sprints", "السرعة");
const THROWS = discipline("throws", "الرمي");

const PAGE: AthleticsPageLive = {
  isActive: true,
  publishedAt: "2026-11-30T00:00:00.000Z",
  sectionOrder: ["faq", "whatIs", "disciplines", "ages", "start", "clubs"],
  hiddenSections: [],
  hero: { title: text("تعرّف على ألعاب القوى", "Discover Athletics"), description: text("مقدمة", "Intro"), image: null },
  whatIs: { title: text("ما هي ألعاب القوى", "What is athletics"), body: text("نص", "Body"), image: null, foundingYear: 1974 },
  startSteps: [
    { title: text("احسب فئتك", "Find your category"), body: text("أ", "a") },
    { title: text("اختر ناديًا", "Pick a club"), body: text("ب", "b") },
    { title: text("ابدأ التدريب", "Start training"), body: text("ج", "c") },
  ],
  faq: [{ id: "q1", question: text("من يمكنه المشاركة؟", "Who can join?"), answer: text("الجميع", "Everyone") }],
  seo: { metaTitle: null, metaDescription: null, ogImage: null },
};

const AGES: AgeCategorySetPublic = {
  seasonId: "s1",
  basis: "BirthDateRange",
  referenceDate: null,
  categories: [
    { id: "c1", name: text("تحت 16", "Under 16"), code: "U16", minAge: null, maxAge: null, bornFrom: "2011-01-01", bornTo: "2012-12-31" },
  ],
  publishedAt: "2026-11-30T00:00:00.000Z",
};

/** Answers each public read the page makes; anything else is `null`. */
const serve = ({
  page = PAGE,
  ages = AGES,
  details = [SPRINTS, THROWS],
  list,
}: {
  page?: unknown;
  ages?: AgeCategorySetPublic | null;
  details?: DisciplineDetail[];
  /** The slugs the list read answers; `details`' own by default. */
  list?: string[];
} = {}) =>
  fetchPublic.mockImplementation(async (path: string) => {
    if (path === "/athletics-page/public") return page;
    if (path === "/age-category-sets/public/current") return ages;
    if (path === "/disciplines/public") {
      return (list ?? details.map((item) => item.slug)).map((slug) => ({ slug, name: text(slug, slug), competitionCount: 0 }));
    }
    const slug = path.replace("/disciplines/public/", "");
    return details.find((item) => item.slug === slug) ?? null;
  });

const params = Promise.resolve({ locale: "ar" as const });

const renderHub = async () => renderWithIntl(await AthleticsPage({ params }));

/** The ids of the page's sections, in print order. */
const sectionIds = (container: HTMLElement) =>
  [...container.querySelectorAll("section[id]")].map((section) => section.id);

const heroChips = () =>
  within(screen.getByRole("navigation", { name: "أقسام الصفحة" }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

afterEach(() => fetchPublic.mockReset());

describe("/athletics while it is not Live", () => {
  const notLive = [
    ["switched off", { isActive: false }],
    ["on with nothing Live", null],
  ] as const;

  it.each(notLive)("draws the in-preparation screen when %s", async (_state, page) => {
    serve({ page });
    const tree = await AthleticsPage({ params });
    expect(tree.type).toBe(PageInactiveScreen);

    render(await PageInactiveScreen(tree.props));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("تعرّف على ألعاب القوى");
    expect(screen.getByText("هذه الصفحة قيد الإعداد.")).toBeInTheDocument();
  });

  it.each(notLive)("is noindex when %s", async (_state, page) => {
    serve({ page });
    const metadata = await generateMetadata({ params });
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("is indexable once Live", async () => {
    serve();
    const metadata = await generateMetadata({ params });
    expect(metadata.robots).toMatchObject({ index: true });
  });
});

describe("/athletics sections", () => {
  it("prints the sections in sectionOrder, under their fixed ids", async () => {
    serve();
    const { container } = await renderHub();
    expect(sectionIds(container)).toEqual(["faq", "what-is", "disciplines", "ages", "start"]);
    expect(heroChips()).toEqual(["#faq", "#what-is", "#disciplines", "#ages", "#start"]);
  });

  it("leaves a hidden section and its hero chip out", async () => {
    serve({ page: { ...PAGE, hiddenSections: ["faq", "start"] } });
    const { container } = await renderHub();
    expect(sectionIds(container)).toEqual(["what-is", "disciplines", "ages"]);
    expect(heroChips()).toEqual(["#what-is", "#disciplines", "#ages"]);
  });

  it("draws no clubs section and no link to #clubs with zero clubs, even when not hidden (decisions 9, 11)", async () => {
    serve();
    const { container } = await renderHub();
    expect(container.querySelector("#clubs")).toBeNull();
    expect(container.querySelector('a[href*="#clubs"]')).toBeNull();
  });

  it("shows no clubs count among the what-is figures (decision 11)", async () => {
    serve();
    const { container } = await renderHub();
    const figures = within(container.querySelector<HTMLElement>("#what-is")!).getAllByRole("listitem");
    expect(figures.map((figure) => figure.textContent)).toEqual(["2تخصصان رئيسيان", "1974سنة تأسيس الاتحاد"]);
  });

  const noAges: [string, AgeCategorySetPublic | null][] = [
    ["no current season or set", null],
    ["a set with no categories", { ...AGES, categories: [] }],
  ];
  it.each(noAges)("drops #ages, its chip, its step link and the calculator with %s", async (_state, ages) => {
    serve({ ages });
    const { container } = await renderHub();
    expect(container.querySelector("#ages")).toBeNull();
    expect(container.querySelector('a[href="#ages"]')).toBeNull();
    expect(screen.queryByLabelText("سنة الميلاد")).toBeNull();
    expect(sectionIds(container)).toEqual(["faq", "what-is", "disciplines", "start"]);
  });

  it("shows the calculator inside #ages when the season has categories", async () => {
    serve();
    const { container } = await renderHub();
    const ages = container.querySelector<HTMLElement>("#ages")!;
    expect(within(ages).getByLabelText("سنة الميلاد")).toBeInTheDocument();
  });

  it("leaves a discipline the API does not serve out of the explorer", async () => {
    // Listed, but its own read answers null (hidden or unpublished since).
    serve({ details: [SPRINTS], list: ["sprints", "hurdles"] });
    await renderHub();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["السرعة0"]);
  });
});
