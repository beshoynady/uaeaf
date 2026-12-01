import type { ReactNode } from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render";
import type { AdminAgeCategorySet, SeasonOption } from "@/lib/admin/athletics/age-category-draft";
import type { AgeCategoryPermissions } from "@/lib/admin/athletics/age-categories-screen";
import type { EditorialState } from "@/lib/admin/editorial-state";

/**
 * The age categories of one season (Task 4, dash-04), with the real Arabic
 * catalogue. Under test: the birth window each row means, the overlap that
 * blocks a save, and unsaved work judged when the season is switched
 * (CLAUDE.md §31).
 */
const push = vi.fn();
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ show: vi.fn(), dismiss: vi.fn() }) }));

const { AgeCategoryEditor } = await import("./age-category-editor");

vi.setConfig({ testTimeout: 15_000 });

const CURRENT: SeasonOption = { id: "6aa5001000000000000000b1", name: { ar: "موسم 2026", en: "2026" }, isCurrent: true, startDate: "2026-09-01" };
const LAST: SeasonOption = { id: "6aa5001000000000000000b2", name: { ar: "موسم 2025", en: "2025" }, isCurrent: false, startDate: "2025-09-01" };

const category = (id: string, code: string, minAge: number, maxAge: number) => ({
  id,
  name: { ar: `تحت ${maxAge + 1}`, en: code },
  code,
  minAge,
  maxAge,
  bornFrom: null,
  bornTo: null,
});

const SET: AdminAgeCategorySet = {
  id: "6aa5001000000000000000e1",
  seasonId: CURRENT.id,
  basis: "AgeAtDate",
  referenceDate: "2026-12-31",
  categories: [category("6aa50010000000000000c014", "U14", 12, 13), category("6aa50010000000000000c016", "U16", 14, 15)],
  publicationState: "Draft",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const EDITORIAL: EditorialState = {
  publicationState: "Draft",
  mode: "direct",
  blockedReason: null,
  publishedAt: null,
  publishedBy: null,
  workflowInstanceId: null,
  workflowStatus: null,
  currentStepId: null,
  canEdit: true,
  availableActions: ["save", "publish"],
  blockedByReadiness: [],
  updatedAt: "2026-11-30T10:00:00.000Z",
  publishBlockers: [],
  workflow: null,
  history: [],
};

const ALL: AgeCategoryPermissions = { canCreate: true, canUpdate: true, canPublish: true };

const fetchMock = vi.fn();

beforeEach(() => {
  push.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(new Response("{}", { status: 503 })));
  vi.stubGlobal("fetch", fetchMock);
});

const mount = (permissions: AgeCategoryPermissions = ALL) =>
  renderWithIntl(
    <AgeCategoryEditor
      seasons={[CURRENT, LAST]}
      season={CURRENT}
      set={SET}
      copySource={null}
      editorial={EDITORIAL}
      usage={null}
      permissions={permissions}
      trail="ألعاب القوى"
      previewHref={null}
      locale="ar"
      currentYear={2026}
    />,
  );

const row = (position: number, name: string) => screen.getByRole("group", { name: `الفئة ${position}: ${name}` });
const saveButton = () => screen.getByRole("button", { name: "حفظ التغييرات" });

describe("AgeCategoryEditor — what each row means", () => {
  it("prints the birth years each row covers, from birthRangeOf", () => {
    mount();

    // Ages 12–13 on 31 Dec 2026: born 2013–2014; ages 14–15: born 2011–2012.
    expect(within(row(1, "تحت 14")).getByText("2013 – 2014")).toBeInTheDocument();
    expect(within(row(2, "تحت 16")).getByText("2011 – 2012")).toBeInTheDocument();
  });
});

describe("AgeCategoryEditor — an overlap blocks the save", () => {
  it("disables save and names the overlapping pair", async () => {
    mount();
    expect(saveButton()).toBeEnabled();

    const minAge = within(row(2, "تحت 16")).getByLabelText("من عمر");
    await userEvent.clear(minAge);
    await userEvent.type(minAge, "13");

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAccessibleDescription(
      "الحفظ متوقف: فيه تداخل بين U14 وU16. عدّل حدود الفئات دي الأول.",
    );
    await userEvent.click(saveButton());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });
});

describe("AgeCategoryEditor — switching season with unsaved work (CLAUDE.md §31)", () => {
  const pickLastSeason = () => userEvent.selectOptions(screen.getByRole("combobox", { name: "الموسم" }), LAST.id);

  it("opens the other season at once when nothing is unsaved", async () => {
    mount();

    await pickLastSeason();

    expect(push).toHaveBeenCalledWith(`/athletics/age-categories?season=${LAST.id}`);
  });

  it("asks first when work was typed after the page opened, and leaves only on confirm", async () => {
    mount();

    await userEvent.type(within(row(1, "تحت 14")).getByLabelText("الرمز"), "X");
    await pickLastSeason();

    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("عندك تغييرات مش محفوظة. لو فتحت موسم 2025 هتضيع.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "سيب التغييرات وافتح الموسم" }));
    expect(push).toHaveBeenCalledWith(`/athletics/age-categories?season=${LAST.id}`);
  });

  it("makes the publishing panel inert while there is unsaved work", async () => {
    mount();
    const panel = screen.getByRole("region", { name: "النشر" });
    expect(panel.querySelector("[inert]")).toBeNull();

    await userEvent.type(within(row(1, "تحت 14")).getByLabelText("الرمز"), "X");

    expect(panel.querySelector("[inert]")).not.toBeNull();
  });
});

describe("AgeCategoryEditor — without ageCategorySets:Update", () => {
  it("offers no save and says the screen is read-only", () => {
    mount({ ...ALL, canUpdate: false });

    expect(screen.queryByRole("button", { name: "حفظ التغييرات" })).toBeNull();
    expect(screen.getByText("للعرض بس")).toBeInTheDocument();
  });
});
