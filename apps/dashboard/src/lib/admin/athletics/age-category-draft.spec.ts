import { describe, expect, it } from "vitest";
import {
  competitionUsageOf,
  draftCopiedFrom,
  draftFromSet,
  draftProblems,
  toAgeCategorySet,
  toPatchBody,
} from "./age-category-draft";
import type { AdminAgeCategorySet } from "./age-category-draft";

/**
 * The age-category set as the editor holds it (Task 4). The rules that
 * protect data: a set is never read as published when it is not, a copy
 * never touches its source's rows, and a save sends only the chosen basis.
 */

const ROW_ID = "6aa50010000000000000c016";

const SET: AdminAgeCategorySet = {
  id: "6aa5001000000000000000e1",
  seasonId: "6aa5001000000000000000b1",
  basis: "AgeAtDate",
  referenceDate: "2026-12-31",
  categories: [
    { id: ROW_ID, name: { ar: "تحت 16", en: "Under 16" }, code: "U16", minAge: 14, maxAge: 15, bornFrom: null, bornTo: null },
  ],
  publicationState: "Live",
  updatedAt: null,
};

describe("toAgeCategorySet", () => {
  it("reads a set with no publication state as a draft, never as published", () => {
    expect(toAgeCategorySet({ _id: "x", seasonId: "y" })?.publicationState).toBe("Draft");
  });

  it("reads a set without a season as nothing", () => {
    expect(toAgeCategorySet({ _id: "x" })).toBeNull();
  });
});

describe("draftCopiedFrom", () => {
  it("copies the rows without their ids, so saving the copy changes nothing in the source", () => {
    const copy = draftCopiedFrom(SET);
    expect(copy.categories.map((row) => [row.id, row.code])).toEqual([[null, "U16"]]);
    expect(toPatchBody(copy).categories[0]).not.toHaveProperty("_id");
  });
});

describe("draftProblems", () => {
  it("finds an overlap between two rows", () => {
    const draft = draftFromSet(SET);
    draft.categories.push({ ...draft.categories[0], key: "b", id: null, code: "U18", minAge: "15", maxAge: "17" });
    expect(draftProblems(draft).overlaps).toEqual([["U16", "U18"]]);
  });

  it("finds a code repeated in another case", () => {
    const draft = draftFromSet(SET);
    draft.categories.push({ ...draft.categories[0], key: "b", id: null, code: "u16", minAge: "16", maxAge: "17" });
    expect(draftProblems(draft).duplicateCodes).toEqual(["U16"]);
  });

  it("requires a reference date under AgeAtDate", () => {
    expect(draftProblems({ ...draftFromSet(SET), referenceDate: "" }).referenceRequired).toBe(true);
  });
});

describe("toPatchBody", () => {
  it("keeps the stored row's id and sends the other basis's bounds as null", () => {
    const draft = { ...draftFromSet(SET), basis: "BirthDateRange" as const, referenceDate: "" };
    draft.categories = [{ ...draft.categories[0], bornFrom: "2011-01-01", bornTo: "2012-12-31" }];

    expect(toPatchBody(draft)).toEqual({
      basis: "BirthDateRange",
      referenceDate: null,
      categories: [
        {
          _id: ROW_ID,
          name: { ar: "تحت 16", en: "Under 16" },
          code: "U16",
          minAge: null,
          maxAge: null,
          bornFrom: "2011-01-01",
          bornTo: "2012-12-31",
        },
      ],
    });
  });
});

describe("competitionUsageOf", () => {
  it("counts the codes live disciplines' competitions use, and skips archived ones", () => {
    const usage = competitionUsageOf([
      { competitions: [{ minAgeCategoryCode: "U16" }, { minAgeCategoryCode: "U16" }, { minAgeCategoryCode: null }] },
      { archivedAt: "2026-11-30", competitions: [{ minAgeCategoryCode: "U18" }] },
    ]);
    expect(Object.fromEntries(usage)).toEqual({ U16: 2 });
  });
});
