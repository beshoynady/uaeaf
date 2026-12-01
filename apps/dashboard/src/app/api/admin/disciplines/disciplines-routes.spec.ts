import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The disciplines route handlers (Task 6), called the way Next calls them.
 * `forwardWrite` is stubbed: under test is which upstream path each write
 * reaches, with which body, and what is refused before it leaves.
 */
const forwardWrite = vi.fn();

vi.mock("@/lib/api/admin-write", () => ({
  forwardWrite: (path: string, init: unknown) => forwardWrite(path, init) as unknown,
}));

const { POST } = await import("./route");
const disciplineRoute = await import("./[id]/route");
const visibilityRoute = await import("./[id]/visibility/route");
const competitionVisibilityRoute = await import("./[id]/competitions/[competitionId]/visibility/route");
const orderRoute = await import("./order/route");

const ID = "6aa5001000000000000000d1";
const OTHER = "6aa5001000000000000000d2";
const COMPETITION = "6aa5001000000000000000c1";
const pair = { ar: "نص", en: "Text" };

const request = (body: unknown, method = "PATCH") =>
  new Request("http://localhost/api/admin/disciplines", { method, body: JSON.stringify(body) });

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

const NEW_DISCIPLINE = { name: pair, slug: "sprints", description: pair, iconKey: "sprint" };

beforeEach(() => {
  forwardWrite.mockReset();
  forwardWrite.mockReturnValue(new Response(null, { status: 200 }));
});

describe("the operational switches (plan decision 1)", () => {
  it("forwards one switch to the discipline's visibility route", async () => {
    await visibilityRoute.PATCH(request({ isAvailableInClubs: false }), params({ id: ID }));

    expect(forwardWrite).toHaveBeenCalledWith(`/disciplines/${ID}/visibility`, {
      method: "PATCH",
      body: { isAvailableInClubs: false },
    });
  });

  it("forwards a competition's switch to its own route", async () => {
    await competitionVisibilityRoute.PATCH(request({ isVisible: true }), params({ id: ID, competitionId: COMPETITION }));

    expect(forwardWrite).toHaveBeenCalledWith(`/disciplines/${ID}/competitions/${COMPETITION}/visibility`, {
      method: "PATCH",
      body: { isVisible: true },
    });
  });

  it.each([
    ["neither switch", {}],
    ["a content field", { isVisible: true, name: pair }],
    ["a string for a boolean", { isVisible: "false" }],
  ])("refuses %s on the visibility route", async (_name, body) => {
    const response = await visibilityRoute.PATCH(request(body), params({ id: ID }));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });

  it("refuses an id that is not one before it reaches the upstream path", async () => {
    const response = await visibilityRoute.PATCH(request({ isVisible: true }), params({ id: "../users" }));

    expect(response.status).toBe(404);
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});

describe("the content writes", () => {
  it("creates a discipline with only the declared fields", async () => {
    await POST(request(NEW_DISCIPLINE, "POST"));

    expect(forwardWrite).toHaveBeenCalledWith("/disciplines", { method: "POST", body: NEW_DISCIPLINE });
  });

  it.each([
    ["a missing icon", { ...NEW_DISCIPLINE, iconKey: undefined }],
    ["a description over 180 characters", { ...NEW_DISCIPLINE, description: { ar: "x".repeat(181), en: "x" } }],
    // The switches are not content: they never travel with a save.
    ["a switch inside the content", { ...NEW_DISCIPLINE, isVisible: false }],
  ])("refuses %s", async (_name, body) => {
    const response = await POST(request(body, "POST"));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });

  it("refuses clearing a required field on update", async () => {
    const response = await disciplineRoute.PATCH(request({ name: null }), params({ id: ID }));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });

  it("archives through DELETE on the discipline's own id", async () => {
    await disciplineRoute.DELETE(request(null, "DELETE"), params({ id: ID }));

    expect(forwardWrite).toHaveBeenCalledWith(`/disciplines/${ID}`, { method: "DELETE" });
  });
});

describe("the public order", () => {
  it("forwards the ids in the order given", async () => {
    await orderRoute.PUT(request({ ids: [OTHER, ID] }, "PUT"));

    expect(forwardWrite).toHaveBeenCalledWith("/disciplines/order", { method: "PUT", body: { ids: [OTHER, ID] } });
  });

  it("refuses a repeated id", async () => {
    const response = await orderRoute.PUT(request({ ids: [ID, ID] }, "PUT"));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});
