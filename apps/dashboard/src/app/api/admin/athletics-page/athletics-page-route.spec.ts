import { beforeEach, describe, expect, it, vi } from "vitest";
import { draftFromPage, toAthleticsPageBody } from "@/lib/admin/athletics/athletics-page-draft";

/**
 * `PATCH /api/admin/athletics-page/draft` (Task 9), called the way Next calls
 * it. `forwardWrite` is stubbed: under test is what is refused before it
 * leaves and what body reaches the API.
 */
const forwardWrite = vi.fn();

vi.mock("@/lib/api/admin-write", () => ({
  forwardWrite: (path: string, init: unknown) => forwardWrite(path, init) as unknown,
  forwardRead: vi.fn(),
}));

const { PATCH } = await import("./draft/route");

const pair = { ar: "نص", en: "Text" };
const ORDER = ["whatIs", "disciplines", "ages", "start", "clubs", "faq"];

const request = (body: unknown) =>
  new Request("http://localhost/api/admin/athletics-page/draft", { method: "PATCH", body: JSON.stringify(body) });

beforeEach(() => {
  forwardWrite.mockReset();
  forwardWrite.mockReturnValue(new Response(null, { status: 200 }));
});

describe("PATCH /api/admin/athletics-page/draft", () => {
  it("forwards the body the editor builds for a new page, unchanged", async () => {
    const body = toAthleticsPageBody(draftFromPage(null));
    await PATCH(request(body));

    expect(forwardWrite).toHaveBeenCalledWith("/athletics-page/draft", { method: "PATCH", body });
  });

  it("forwards a whole page with its sections and question ids", async () => {
    const body = {
      hero: { title: pair, description: pair, imageId: null },
      whatIs: { title: pair, body: pair, foundingYear: 1974 },
      startSteps: [1, 2, 3].map(() => ({ title: pair, body: pair })),
      faq: [{ _id: "6aa5001000000000000000f1", question: pair, answer: pair }],
      sectionOrder: ORDER,
      hiddenSections: ["clubs"],
      seo: null,
    };
    const response = await PATCH(request(body));

    expect(response.status).toBe(200);
    expect(forwardWrite).toHaveBeenCalledWith("/athletics-page/draft", { method: "PATCH", body });
  });

  // Each of these would be refused upstream; here it never leaves.
  it.each([
    ["a stray key", { isActive: true }],
    ["an empty body", {}],
    ["a null section", { hero: null }],
    ["a half-written hero", { hero: { title: pair, description: { ar: "نص", en: "" } } }],
    ["a founding year out of range", { whatIs: { title: pair, body: pair, foundingYear: 1800 } }],
    ["two steps instead of three", { startSteps: [{ title: pair, body: pair }, { title: pair, body: pair }] }],
    ["a question id that is not one", { faq: [{ _id: "../users", question: pair, answer: pair }] }],
    ["the hero as a section key", { sectionOrder: ["hero", ...ORDER.slice(1)] }],
    ["a repeated section", { sectionOrder: ["faq", ...ORDER.slice(1)] }],
    ["an unknown hidden section", { hiddenSections: ["hero"] }],
  ])("refuses %s with 400 before it reaches the API", async (_name, body) => {
    const response = await PATCH(request(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "invalidRequest" });
    expect(forwardWrite).not.toHaveBeenCalled();
  });
});
