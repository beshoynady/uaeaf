import type { ReactNode } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render";
import { toAthleticsPage } from "@/lib/admin/athletics/athletics-page-draft";
import type { AthleticsPagePermissions } from "@/lib/admin/athletics/athletics-page-screen";
import type { EditorialState } from "@/lib/admin/editorial-state";

/**
 * The athletics page editor (Task 9, dash-06), with the real Arabic catalogue.
 * `fetch` is stubbed: under test is which request each press sends, which
 * presses send nothing, and that unsaved work is judged at the press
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

const { AthleticsPageEditor } = await import("./page-editor");

const ID = "6aa5001000000000000000a1";
const DRAFT_URL = "/api/admin/athletics-page/draft";

const pair = (ar: string, en: string) => ({ ar, en });

const STORED = toAthleticsPage({
  _id: ID,
  isActive: false,
  hero: { title: pair("عنوان", "Title"), description: pair("وصف", "Description"), imageId: null },
  whatIs: null,
  startSteps: [],
  faq: [],
  hiddenSections: ["clubs"],
  updatedAt: "2026-11-30T10:00:00.000Z",
});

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

const ALL: AthleticsPagePermissions = {
  canUpdate: true,
  canPublish: true,
  canReadDisciplines: true,
  canReadAgeCategories: true,
};

const fetchMock = vi.fn();

const answer = (status: number, body: unknown) => Promise.resolve(Response.json(body, { status }));

beforeEach(() => {
  push.mockReset();
  fetchMock.mockReset();
  // Writes succeed; the revisions panel's own read is refused, which costs
  // that panel and not the form.
  fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
    init?.method ? answer(200, { _id: ID }) : answer(503, {}),
  );
  vi.stubGlobal("fetch", fetchMock);
});

const editor = (record: typeof STORED, editorial: EditorialState | null = null, permissions = ALL) => (
  <AthleticsPageEditor
    record={record}
    images={[]}
    canReadMedia={false}
    editorial={editorial}
    permissions={permissions}
    previewHref={null}
    locale="ar"
  />
);

const mount = ({
  record = STORED,
  permissions = ALL,
  editorial = null,
}: {
  record?: typeof STORED;
  permissions?: AthleticsPagePermissions;
  editorial?: EditorialState | null;
} = {}) =>
renderWithIntl(editor(record, editorial, permissions));

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
// One change event per field: no assertion here depends on single keystrokes.
const fill = (id: string, value: string) => fireEvent.change(field(id), { target: { value } });
const saveButton = () => screen.getByRole("button", { name: "حفظ التغييرات" });
const disciplinesLink = () => screen.getByRole("link", { name: "التخصصات والمسابقات" });
const draftCalls = () => fetchMock.mock.calls.filter(([url]) => url === DRAFT_URL);

describe("AthleticsPageEditor — activation needs athleticsPage:Publish", () => {
  it("offers no switch without the grant, and states the reason", () => {
    mount({ permissions: { ...ALL, canPublish: false } });

    expect(screen.queryByRole("button", { name: "تفعيل الصفحة…" })).toBeNull();
    expect(screen.getByText("تغيير الحالة يتطلّب صلاحية النشر")).toBeInTheDocument();
  });

  it("switches the athletics page on its own row, after asking", async () => {
    mount();

    await userEvent.click(screen.getByRole("button", { name: "تفعيل الصفحة…" }));
    expect(fetchMock).not.toHaveBeenCalledWith("/api/admin/page-activation/athleticsPage", expect.anything());

    await userEvent.click(screen.getByRole("button", { name: "تفعيل الصفحة" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/page-activation/athleticsPage",
        expect.objectContaining({ method: "PATCH", body: JSON.stringify({ recordId: ID, isActive: true }) }),
      ),
    );
  });

  it("offers nothing to switch before the first save", () => {
    mount({ record: null });

    expect(screen.queryByRole("button", { name: "تفعيل الصفحة…" })).toBeNull();
    expect(screen.getByText("لم تُحفظ هذه الصفحة بعد، فلا شيء يمكن تفعيله.")).toBeInTheDocument();
  });
});

describe("AthleticsPageEditor — unsaved work, judged at the press (CLAUDE.md §31)", () => {
  it("leaves at once when nothing is unsaved", async () => {
    mount();

    await userEvent.click(disciplinesLink());

    expect(push).toHaveBeenCalledWith("/athletics/disciplines");
  });

  it("asks before leaving when work was typed after the page opened", async () => {
    mount();

    // The edit happens after mount: a guard that read the state once, when
    // the page opened, would let this navigation through.
    fill("athletics-hero-title-ar", "عنوان جديد");
    await userEvent.click(disciplinesLink());

    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("عندك تغييرات مش محفوظة. لو خرجت هتضيع.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "خليني هنا" }));
    expect(push).not.toHaveBeenCalled();
    expect(field("athletics-hero-title-ar")).toHaveValue("عنوان جديد");

    await userEvent.click(disciplinesLink());
    await userEvent.click(screen.getByRole("button", { name: "اخرج من غير حفظ" }));
    expect(push).toHaveBeenCalledWith("/athletics/disciplines");
  });

  it("keeps work typed while a save was in flight unsaved, and still guarded", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === DRAFT_URL && init?.method === "PATCH"
        ? new Promise<Response>((resolve) => {
            finish = resolve;
          })
        : answer(503, {}),
    );
    mount();

    fill("athletics-hero-title-ar", "عنوان أول");
    await userEvent.click(saveButton());
    // Inside the window: the save left with " أول"; this edit did not.
    fill("athletics-hero-title-ar", "عنوان أول وتاني");
    finish(Response.json({ _id: ID, hero: STORED?.hero }));

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(field("athletics-hero-title-ar")).toHaveValue("عنوان أول وتاني");
    expect(screen.getByText("فيه تغييرات مش محفوظة")).toBeInTheDocument();

    await userEvent.click(disciplinesLink());
    expect(push).not.toHaveBeenCalled();
  });

  it("makes the publishing panel inert while there is unsaved work", async () => {
    mount({ editorial: EDITORIAL });
    const panel = screen.getByRole("region", { name: "النشر" });
    expect(panel.querySelector("[inert]")).toBeNull();

    fill("athletics-hero-title-ar", "عنوان جديد");

    expect(panel.querySelector("[inert]")).not.toBeNull();
    expect(screen.getByText("احفظ تغييراتك الأول: النشر بينشر النسخة المحفوظة بس.")).toBeInTheDocument();
  });
});

describe("AthleticsPageEditor — a re-read record", () => {
  // A save, restore or activation re-reads the page with a newer updatedAt or isActive.
  const NEWER = { ...STORED!, hero: { ...STORED!.hero!, title: pair("محدّث", "Updated") }, updatedAt: "2026-11-30T11:00:00.000Z" };

  it("takes a newer record into a clean form", () => {
    const { rerender } = mount();
    rerender(editor(NEWER));

    expect(field("athletics-hero-title-ar")).toHaveValue("محدّث");
  });

  it("keeps unsaved work when a newer record arrives (CLAUDE.md §31)", () => {
    const { rerender } = mount();
    fill("athletics-hero-title-ar", "عنوان جديد");
    rerender(editor(NEWER));

    expect(field("athletics-hero-title-ar")).toHaveValue("عنوان جديد");
    expect(screen.getByText("فيه تغييرات مش محفوظة")).toBeInTheDocument();
  });

  it("takes an activation that changed only isActive", () => {
    const { rerender } = mount();
    rerender(editor({ ...STORED!, isActive: true }));

    expect(screen.getByRole("button", { name: "إيقاف الصفحة…" })).toBeInTheDocument();
  });
});

describe("AthleticsPageEditor — save", () => {
  it("creates the page with the hero typed, the default order and clubs hidden", async () => {
    mount({ record: null });

    fill("athletics-hero-title-ar", "عنوان");
    fill("athletics-hero-title-en", "Title");
    fill("athletics-hero-description-ar", "وصف");
    fill("athletics-hero-description-en", "Description");
    await userEvent.click(saveButton());

    await waitFor(() => expect(draftCalls()).toHaveLength(1));
    const [, init] = draftCalls()[0];
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      hero: { title: pair("عنوان", "Title"), description: pair("وصف", "Description"), imageId: null },
      faq: [],
      sectionOrder: ["whatIs", "disciplines", "ages", "start", "clubs", "faq"],
      hiddenSections: ["clubs"],
      seo: {},
    });
  });

  it("sends nothing for a half-written hero, and names the problem", async () => {
    mount({ record: null });

    fill("athletics-hero-title-ar", "عنوان");
    await userEvent.click(saveButton());

    expect(draftCalls()).toHaveLength(0);
    expect(screen.getByText("ماتحفظش لسه: فيه حقول محتاجة تتصلّح. هتلاقي السبب جنب كل حقل.")).toBeInTheDocument();
    expect(screen.getAllByText("الهيرو محتاج العنوان والوصف باللغتين.").length).toBeGreaterThan(0);
  });

  it.each([
    [403, "forbidden", "لا تملك الصلاحية اللازمة لهذا التغيير."],
    [409, "conflict", "تعارض في البيانات. حدّث الصفحة وحاول مجددًا."],
    // A code the screen has no copy for reads as the service failing, never as the raw code.
    [400, "somethingNew", "تعذّر الوصول إلى الخادم. حاول مرة أخرى."],
  ])("puts a %s refusal on screen in words and keeps what was typed", async (status, code, copy) => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === DRAFT_URL && init?.method === "PATCH" ? answer(status, { code }) : answer(503, {}),
    );
    mount();

    fill("athletics-hero-title-ar", "عنوان جديد");
    await userEvent.click(saveButton());

    // The form's own failure alert; the versions panel prints its refused read too.
    await waitFor(() => expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toContain(copy));
    expect(field("athletics-hero-title-ar")).toHaveValue("عنوان جديد");
    expect(screen.getByText("فيه تغييرات مش محفوظة")).toBeInTheDocument();
  });

  it("offers no save and no edits without athleticsPage:Update", () => {
    mount({ permissions: { ...ALL, canUpdate: false } });

    expect(screen.queryByRole("button", { name: "حفظ التغييرات" })).toBeNull();
    expect(field("athletics-hero-title-ar")).toBeDisabled();
  });
});
