import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The age-category route handlers (Task 4), called the way Next calls them.
 * `forwardWrite` is stubbed: a malformed body is a 400 here and never
 * reaches the API.
 */
const forwardWrite = vi.fn();

vi.mock("@/lib/api/admin-write", () => ({
  forwardWrite: (path: string, init: unknown) => forwardWrite(path, init) as unknown,
}));

const { POST } = await import("./route");
const { PATCH } = await import("./[id]/route");

const SET = "6aa5001000000000000000e1";
const SEASON = "6aa5001000000000000000b1";
const LAST_SEASON = "6aa5001000000000000000b2";

const ROW = { name: { ar: "تحت 16", en: "Under 16" }, code: " U16 ", minAge: 14, maxAge: 15 };

const request = (body: unknown, method = "PATCH") =>
  new Request("http://localhost/api/admin/age-category-sets", { method, body: JSON.stringify(body) });

const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  forwardWrite.mockReset();
  forwardWrite.mockReturnValue(new Response(null, { status: 200 }));
});

describe("POST /api/admin/age-category-sets", () => {
  it("opens a season's set, copied from another season", async () => {
    await POST(request({ seasonId: SEASON, copyFromSeasonId: LAST_SEASON }, "POST"));

    expect(forwardWrite).toHaveBeenCalledWith("/age-category-sets", {
      method: "POST",
      body: { seasonId: SEASON, copyFromSeasonId: LAST_SEASON },
    });
  });

  it.each([
    ["a season that is not an id", { seasonId: "current" }],
    ["a copy from the same season", { seasonId: SEASON, copyFromSeasonId: SEASON }],
    ["a stray key", { seasonId: SEASON, basis: "AgeAtDate" }],
  ])("refuses %s with 400", async (_name, body) => {
    const response = await POST(request(body, "POST"));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/admin/age-category-sets/:id", () => {
  it("forwards the draft with trimmed codes and open bounds as null", async () => {
    await PATCH(request({ basis: "AgeAtDate", referenceDate: "2026-12-31", categories: [ROW] }), params(SET));

    expect(forwardWrite).toHaveBeenCalledWith(`/age-category-sets/${SET}`, {
      method: "PATCH",
      body: {
        basis: "AgeAtDate",
        referenceDate: "2026-12-31",
        categories: [{ name: ROW.name, code: "U16", minAge: 14, maxAge: 15, bornFrom: null, bornTo: null }],
      },
    });
  });

  it.each([
    ["no reference date under AgeAtDate", { basis: "AgeAtDate", referenceDate: null, categories: [] }],
    ["a day that does not exist", { basis: "AgeAtDate", referenceDate: "2027-02-29", categories: [] }],
    ["an unknown basis", { basis: "ByHeight", referenceDate: null, categories: [] }],
    ["a negative age", { basis: "AgeAtDate", referenceDate: "2026-12-31", categories: [{ ...ROW, minAge: -1 }] }],
    ["a row without a code", { basis: "AgeAtDate", referenceDate: "2026-12-31", categories: [{ ...ROW, code: " " }] }],
  ])("refuses %s with 400", async (_name, body) => {
    const response = await PATCH(request(body), params(SET));

    expect(response.status).toBe(400);
    expect(forwardWrite).not.toHaveBeenCalled();
  });

  it("refuses an id that is not one before it reaches the upstream path", async () => {
    const response = await PATCH(request({ basis: "BirthDateRange", categories: [] }), params("../users"));

    expect(response.status).toBe(404);
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});
