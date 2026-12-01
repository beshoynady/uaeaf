import type { ReactNode } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render";
import { toAdminDiscipline } from "@/lib/admin/athletics/discipline-draft";
import type { AdminDiscipline } from "@/lib/admin/athletics/discipline-draft";
import type { DisciplinePermissions } from "@/lib/admin/athletics/disciplines-screen";

/**
 * The discipline form (Task 6, dash-02), with the real Arabic catalogue.
 * `fetch` is stubbed: under test is where each write goes, and that a
 * refusal is put on screen in words without touching what was typed.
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

const { DisciplineForm } = await import("./discipline-form");

vi.setConfig({ testTimeout: 15_000 });

const ID = "6aa5001000000000000000d1";

const RECORD = toAdminDiscipline({
  _id: ID,
  slug: "sprints",
  name: { ar: "السرعة", en: "Sprints" },
  description: { ar: "وصف قصير", en: "Short description" },
  iconKey: "sprint",
  competitions: [],
  publicationState: "Live",
  updatedAt: "2026-11-30T10:00:00.000Z",
}) as AdminDiscipline;

const ALL: DisciplinePermissions = { canCreate: true, canUpdate: true, canArchive: true, canPublish: true };

const fetchMock = vi.fn();

const answer = (status: number, body: unknown) => Promise.resolve(Response.json(body, { status }));
const nameAr = () => document.getElementById("discipline-name-ar") as HTMLInputElement;

beforeEach(() => {
  push.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    init?.method ? answer(200, { _id: ID, isVisible: false, isAvailableInClubs: true }) : answer(503, {}),
  );
  vi.stubGlobal("fetch", fetchMock);
});

const mount = (permissions: DisciplinePermissions = ALL) =>
  renderWithIntl(
    <DisciplineForm
      record={RECORD}
      position={null}
      images={[]}
      canReadMedia={false}
      editorial={null}
      permissions={permissions}
      previewHref={null}
      locale="ar"
    />,
  );

const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method);
const alerts = () => screen.getAllByRole("alert").map((alert) => alert.textContent);

describe("DisciplineForm — the two switches (plan decision 1)", () => {
  it("sends a switch to the visibility route alone, never with the content", async () => {
    mount();

    fireEvent.change(nameAr(), { target: { value: "السرعة جديدة" } });
    await userEvent.click(screen.getByRole("switch", { name: "يظهر على الموقع" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    const [url, init] = writes()[0];
    expect(url).toBe(`/api/admin/disciplines/${ID}/visibility`);
    expect(JSON.parse(String(init.body))).toEqual({ isVisible: false });
  });

  it("disables both switches without disciplines:Publish, and says why", () => {
    mount({ ...ALL, canPublish: false });

    expect(screen.getByRole("switch", { name: "يظهر على الموقع" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "متاح في أندية الدولة" })).toBeDisabled();
    expect(
      screen.getByText(
        "الظهور على الموقع والإتاحة في الأندية والترتيب بيحتاجوا صلاحية نشر التخصصات، وإنت ماعندكش الصلاحية دي. اطلبها من مدير الموقع.",
      ),
    ).toBeInTheDocument();
  });
});

describe("DisciplineForm — refusals", () => {
  it("keeps what was typed when the save is refused", async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      init?.method === "PATCH" ? answer(403, { code: "forbidden" }) : answer(503, {}),
    );
    mount();

    fireEvent.change(nameAr(), { target: { value: "السرعة جديدة" } });
    await userEvent.click(screen.getByRole("button", { name: "حفظ التغييرات" }));

    await waitFor(() => expect(alerts()).toContain("لا تملك الصلاحية اللازمة لهذا التغيير."));
    expect(nameAr()).toHaveValue("السرعة جديدة");
    expect(screen.getByText("فيه تغييرات مش محفوظة")).toBeInTheDocument();
  });

  it("names what still uses a discipline when archiving is refused (disciplineInUse)", async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      init?.method === "DELETE"
        ? answer(409, { code: "disciplineInUse", competitions: 3, referrers: ["athletes", "coaches"] })
        : answer(503, {}),
    );
    mount();

    await userEvent.click(screen.getByRole("button", { name: "حذف التخصص" }));
    await userEvent.click(screen.getByRole("button", { name: "احذف" }));

    await waitFor(() =>
      expect(alerts()).toContain(
        "التخصص ده مربوط، فمايتحذفش. أخفيه بدل الحذف، أو شيل اللي مربوط بيه الأول. (3 مسابقات، رياضيين، مدربين)",
      ),
    );
    expect(push).not.toHaveBeenCalled();
  });
});
