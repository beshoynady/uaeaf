import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";
import type { CompetitionPublic, DisciplineDetail } from "@/lib/athletics/athletics-data";

/** plan Task 7: an unserved slug is a 404 reading only public endpoints; a served one draws
 *  the switcher (decision 13), the badge (decision 2) and the records (decision 3). */

const fetchPublic = vi.fn();
vi.mock("@/lib/api/public-client", () => ({
  fetchPublic: (path: string) => fetchPublic(path) as unknown,
}));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const { loadMessages } = await import("@/i18n/messages");
  return {
    setRequestLocale: () => undefined,
    getTranslations: async ({ locale, namespace }: { locale: "ar" | "en"; namespace?: string }) =>
      createTranslator({ locale, messages: loadMessages(locale), namespace: namespace as never }),
  };
});

const { default: DisciplinePage, generateMetadata } = await import("./page");

const text = (ar: string, en: string) => ({ ar, en });

const record = (scope: "World" | "National", gender: "Men" | "Women", mark: string) => ({
  scope,
  gender,
  mark,
  athleteName: text(`بطل ${mark}`, `Athlete ${mark}`),
  place: null,
  date: null,
  sourceUrl: null,
});

const SPRINT: CompetitionPublic = {
  id: "c1",
  slug: "100m",
  name: text("100 متر", "100m"),
  measurement: "Time",
  genders: ["Men", "Women"],
  minAgeCategoryCode: "U16",
  description: null,
  rules: [],
  image: null,
  records: [
    record("National", "Women", "11.20"),
    record("World", "Men", "9.58"),
    record("National", "Men", "10.08"),
    record("World", "Women", "10.49"),
  ],
};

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
  competitions: [SPRINT],
  publishedAt: "2026-11-30T00:00:00.000Z",
});

const SPRINTS = discipline("sprints", "السرعة");
const LIST = [SPRINTS, discipline("throws", "الرمي")];

const serve = (detail: DisciplineDetail | null) =>
  fetchPublic.mockImplementation(async (path: string) => {
    if (path === "/disciplines/public") return LIST;
    if (path.startsWith("/disciplines/public/")) return detail;
    return null;
  });

const paramsFor = (slug: string) => Promise.resolve({ locale: "ar" as const, slug });

const digestOf = async (render: () => Promise<unknown>): Promise<string> => {
  try {
    await render();
  } catch (error) {
    const { digest, message } = error as { digest?: string; message?: string };
    return digest ?? `not a Next control-flow error: ${message}`;
  }
  throw new Error("expected the route to throw a Next control-flow error");
};

afterEach(() => fetchPublic.mockReset());

describe("a slug the public read does not serve", () => {
  it("answers 404 and reads only the public endpoints, never a draft", async () => {
    serve(null);
    const params = paramsFor("hidden-one");
    await expect(digestOf(() => DisciplinePage({ params }))).resolves.toBe("NEXT_HTTP_ERROR_FALLBACK;404");
    for (const [path] of fetchPublic.mock.calls) expect(path).toMatch(/^\/disciplines\/public(\/|$)/);
  });

  it("stays out of the index", async () => {
    serve(null);
    await expect(generateMetadata({ params: paramsFor("hidden-one") })).resolves.toEqual({
      robots: { index: false, follow: true },
    });
  });
});

describe("a served discipline", () => {
  const renderPage = async (detail = SPRINTS) => {
    serve(detail);
    return renderWithIntl(await DisciplinePage({ params: paramsFor(detail.slug) }));
  };

  it("marks the current switcher chip with aria-current and the ink tokens (decision 13)", async () => {
    await renderPage();
    const row = screen.getByRole("navigation", { name: "التخصصات" });
    const current = within(row).getByRole("link", { name: "السرعة" });
    const other = within(row).getByRole("link", { name: "الرمي" });

    expect(current).toHaveAttribute("aria-current", "page");
    // White text is `text-on-brand`: ADR-0063 forbids `--color-brand-*` as a text colour.
    for (const token of ["--color-brand-surface-ink-surface", "--color-brand-surface-ink-border", "--color-text-on-brand"]) {
      expect(current.className).toContain(token);
      expect(other.className).not.toContain(token);
    }
    expect(current.className).not.toContain("--color-brand-primary");
    expect(other).not.toHaveAttribute("aria-current");
  });

  it("shows «غير متاح حاليًا» only when no club offers the discipline", async () => {
    const { unmount } = await renderPage();
    expect(screen.queryByTestId("availability-badge")).toBeNull();
    unmount();

    await renderPage({ ...SPRINTS, isAvailableInClubs: false });
    expect(screen.getByTestId("availability-badge")).toHaveTextContent("غير متاح حاليًا");
  });

  it("anchors each competition on its slug", async () => {
    const { container } = await renderPage();
    expect(container.querySelector("article#\\31 00m")).toHaveAccessibleName("100 متر");
  });

  it("shows the World and the Emirati records, men then women, each mark LTR", async () => {
    await renderPage();
    const box = screen.getByTestId("record-box");
    const scopes = within(box).getAllByRole("heading", { level: 4 }).map((heading) => heading.textContent);
    expect(scopes).toEqual(["الرقم القياسي العالمي", "الرقم القياسي الإماراتي"]);

    const marks = [...box.querySelectorAll('span[dir="ltr"]')].map((mark) => mark.textContent);
    expect(marks).toEqual(["9.58", "10.49", "10.08", "11.20"]);
    const rows = within(box).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows[0]).toContain("رجال");
    expect(rows[1]).toContain("سيدات");
  });

  it("draws no record box for a competition without records", async () => {
    await renderPage({ ...SPRINTS, competitions: [{ ...SPRINT, records: [] }] });
    expect(screen.queryByTestId("record-box")).toBeNull();
  });

  it("draws no clubs section and no link to it until phase 2 (decisions 9, 11)", async () => {
    const { container } = await renderPage();
    expect(screen.queryByTestId("nearest-clubs")).toBeNull();
    expect(container.querySelector('a[href*="#clubs"]')).toBeNull();
  });
});
