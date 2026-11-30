import type { ReactNode } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render";
import { toAdminDisciplines } from "@/lib/admin/athletics/discipline-draft";
import type { DisciplinePermissions } from "@/lib/admin/athletics/disciplines-screen";

/**
 * The disciplines list (Task 6, dash-01): the operational switches and the
 * public order, all `disciplines:Publish`, each sent to its own route.
 */
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ show: vi.fn(), dismiss: vi.fn() }) }));

const { DisciplinesBoard } = await import("./disciplines-board");

const SPRINTS = "6aa5001000000000000000d1";
const JUMPS = "6aa5001000000000000000d2";
const HUNDRED = "6aa5001000000000000000c1";

const DISCIPLINES = toAdminDisciplines([
  {
    _id: SPRINTS,
    slug: "sprints",
    name: { ar: "السرعة", en: "Sprints" },
    competitions: [{ _id: HUNDRED, slug: "100m", name: { ar: "100 متر", en: "100m" }, measurement: "Time", genders: ["Men"] }],
    // Hidden on the site, but still listed here with its switch off.
    hiddenCompetitionIds: [HUNDRED],
  },
  { _id: JUMPS, slug: "jumps", name: { ar: "الوثب", en: "Jumps" }, competitions: [], isAvailableInClubs: false },
]);

const ALL: DisciplinePermissions = { canCreate: true, canUpdate: true, canArchive: true, canPublish: true };

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(new Response("{}", { status: 200 })));
  vi.stubGlobal("fetch", fetchMock);
});

const mount = (permissions: DisciplinePermissions = ALL) =>
  renderWithIntl(<DisciplinesBoard disciplines={DISCIPLINES} permissions={permissions} locale="ar" />);

const sent = () => fetchMock.mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))]);

describe("DisciplinesBoard — operational writes", () => {
  it.each([
    ["يظهر على الموقع: السرعة", SPRINTS, { isVisible: false }],
    ["متاح في أندية الدولة: الوثب", JUMPS, { isAvailableInClubs: true }],
  ])("sends «%s» alone to its discipline's visibility route", async (name, id, body) => {
    mount();

    await userEvent.click(screen.getByRole("switch", { name }));

    await waitFor(() => expect(sent()).toEqual([[`/api/admin/disciplines/${id}/visibility`, "PATCH", body]]));
  });

  it("lists a hidden competition with its switch off, and shows it through its own route", async () => {
    mount();

    // The first row's "competitions" toggle: السرعة.
    await userEvent.click(screen.getAllByRole("button", { name: "المسابقات" })[0]);
    const competition = screen.getByRole("switch", { name: "يظهر على الموقع: 100 متر" });
    expect(competition).not.toBeChecked();

    await userEvent.click(competition);
    await waitFor(() =>
      expect(sent()).toEqual([
        [`/api/admin/disciplines/${SPRINTS}/competitions/${HUNDRED}/visibility`, "PATCH", { isVisible: true }],
      ]),
    );
  });

  it("writes the public order the moment a row moves", async () => {
    mount();

    await userEvent.click(screen.getByRole("button", { name: "حرّك الوثب لفوق" }));

    await waitFor(() => expect(sent()).toEqual([["/api/admin/disciplines/order", "PUT", { ids: [JUMPS, SPRINTS] }]]));
  });

  it("disables every switch and move without disciplines:Publish, naming the reason", () => {
    mount({ ...ALL, canPublish: false });

    for (const control of screen.getAllByRole("switch")) expect(control).toBeDisabled();
    expect(screen.getByRole("switch", { name: "يظهر على الموقع: السرعة (يحتاج صلاحية النشر)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "حرّك الوثب لفوق" })).toBeDisabled();
  });
});
