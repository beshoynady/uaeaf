import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACTIVATABLE_PAGES } from "@/lib/admin/activatable-pages";

/**
 * The activation route after Task 9: the athletics page is switched by id,
 * and the retired disciplines hero page (plan P11) is no longer a page the
 * route may reach.
 */
const forwardWrite = vi.fn();

vi.mock("@/lib/api/admin-write", () => ({
  forwardWrite: (path: string, init: unknown) => forwardWrite(path, init) as unknown,
}));

const { PATCH } = await import("./[entity]/route");

const ID = "6aa5001000000000000000a1";

const request = (body: unknown) =>
  new Request("http://localhost/api/admin/page-activation/x", { method: "PATCH", body: JSON.stringify(body) });

const params = (entity: string) => ({ params: Promise.resolve({ entity }) });

beforeEach(() => {
  forwardWrite.mockReset();
  forwardWrite.mockReturnValue(new Response(null, { status: 200 }));
});

describe("PATCH /api/admin/page-activation/:entity", () => {
  it("lists the athletics page once, by id, and the disciplines page not at all", () => {
    expect(ACTIVATABLE_PAGES.filter((page) => page.entity === "athleticsPage")).toEqual([
      { entity: "athleticsPage", apiPath: "/athletics-page", shape: "byId" },
    ]);
    expect(ACTIVATABLE_PAGES.some((page) => page.entity === "disciplinesPage")).toBe(false);
    expect(ACTIVATABLE_PAGES.filter((page) => page.shape === "singleton")).toHaveLength(11);
  });

  it("switches the athletics page on its own row", async () => {
    await PATCH(request({ recordId: ID, isActive: true }), params("athleticsPage"));

    expect(forwardWrite).toHaveBeenCalledWith(`/athletics-page/${ID}/active`, {
      method: "PATCH",
      body: { isActive: true },
    });
  });

  it("refuses the athletics page without a record id, since it is not a singleton", async () => {
    const response = await PATCH(request({ isActive: true }), params("athleticsPage"));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });

  it("answers 404 for the retired disciplines page", async () => {
    const response = await PATCH(request({ isActive: true }), params("disciplinesPage"));

    expect(response.status).toBe(404);
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});
