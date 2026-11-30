import { describe, expect, it } from "vitest";
import { birthRangeOf, categoriesForBirthYear, findGaps, findOverlaps, parseBirthYear } from "./age";
import type { AgeCategoryRow } from "./age";

// Age-category rules shared by the dashboard and the site (plan Task 2 values).
// Ages are completed and inclusive on the reference date: "under 16" is 14..15.

const REFERENCE = "2026-12-31";

const ages = (code: string, minAge: number | null, maxAge: number | null): AgeCategoryRow => ({
  code,
  minAge,
  maxAge,
  bornFrom: null,
  bornTo: null,
});

const coded = (rows: AgeCategoryRow[], referenceDate: string | null = REFERENCE) =>
  rows.map((row) => ({ code: row.code, range: birthRangeOf("AgeAtDate", row, referenceDate) }));

describe("birthRangeOf", () => {
  it("turns completed ages on the reference date into an inclusive birth window", () => {
    expect(birthRangeOf("AgeAtDate", ages("U14", 12, 13), REFERENCE)).toEqual({ from: "2013-01-01", to: "2014-12-31" });
    expect(birthRangeOf("AgeAtDate", ages("U16", 14, 15), REFERENCE)).toEqual({ from: "2011-01-01", to: "2012-12-31" });
  });

  it("leaves the older end open when there is no maximum age", () => {
    expect(birthRangeOf("AgeAtDate", ages("Senior", 20, null), REFERENCE)).toEqual({ from: null, to: "2006-12-31" });
  });

  it("measures from 29 February and falls back to 28 February in a common year", () => {
    expect(birthRangeOf("AgeAtDate", ages("Y1", 1, 1), "2028-02-29")).toEqual({ from: "2026-03-01", to: "2027-02-28" });
  });

  it("reads the stored dates as they are under BirthDateRange", () => {
    const row: AgeCategoryRow = { code: "U18", minAge: 99, maxAge: 99, bornFrom: "2009-01-01", bornTo: "2010-12-31" };
    expect(birthRangeOf("BirthDateRange", row, REFERENCE)).toEqual({ from: "2009-01-01", to: "2010-12-31" });
  });

  it("is open on both ends under AgeAtDate without a reference date", () => {
    expect(birthRangeOf("AgeAtDate", ages("U16", 14, 15), null)).toEqual({ from: null, to: null });
  });
});

describe("categoriesForBirthYear", () => {
  const rows = [ages("U16", 14, 15), ages("U18", 16, 17)];

  it("finds the one category a year falls in when the reference date is 31 December", () => {
    expect(categoriesForBirthYear("AgeAtDate", rows, REFERENCE, 2010)).toEqual(["U18"]);
  });

  it("returns both categories, in row order, for a year split by a mid-year reference date", () => {
    // Born in the first half of 2010: 16 on 30 June 2026 (U18). Second half: 15 (U16).
    expect(categoriesForBirthYear("AgeAtDate", rows, "2026-06-30", 2010)).toEqual(["U16", "U18"]);
  });

  it("returns nothing for a year no category covers", () => {
    expect(categoriesForBirthYear("AgeAtDate", rows, REFERENCE, 2000)).toEqual([]);
  });
});

describe("findOverlaps", () => {
  it("names a pair that shares a birth year, in input order", () => {
    expect(findOverlaps(coded([ages("U16", 14, 15), ages("U18", 15, 17)]))).toEqual([["U16", "U18"]]);
  });

  it("finds none between adjacent categories", () => {
    expect(findOverlaps(coded([ages("U16", 14, 15), ages("U18", 16, 17)]))).toEqual([]);
  });
});

describe("findGaps", () => {
  it("names the pair in birth-date order, older category first, whatever the row order", () => {
    // B (16..17) holds the earlier births, so it comes before the gap.
    expect(findGaps(coded([ages("A", 12, 13), ages("B", 16, 17)]))).toEqual([["B", "A"]]);
    expect(findGaps(coded([ages("B", 16, 17), ages("A", 12, 13)]))).toEqual([["B", "A"]]);
  });

  it("lists several gaps oldest first", () => {
    const rows = [ages("U12", 10, 11), ages("U16", 14, 15), ages("U20", 18, 19)];
    expect(findGaps(coded(rows))).toEqual([
      ["U20", "U16"],
      ["U16", "U12"],
    ]);
  });

  it("finds none between adjacent categories, and none at the open ends", () => {
    expect(findGaps(coded([ages("U16", 14, 15), ages("U18", 16, 17), ages("Senior", 18, null)]))).toEqual([]);
  });
});

describe("parseBirthYear", () => {
  // Latin, Arabic-Indic and Persian digits, surrounding spaces, and both ends of 1900..currentYear.
  it.each([
    ["2010", 2010],
    ["٢٠١٠", 2010],
    ["۲۰۱۰", 2010],
    ["  ٢٠١٠ ", 2010],
    ["1900", 1900],
    ["2026", 2026],
  ])("accepts %j as %i", (input, year) => {
    expect(parseBirthYear(input, 2026)).toBe(year);
  });

  it.each(["", "abc", "2030", "1800", "1899", "2027", "20 10", "2010.5", "-2010"])(
    "refuses %j rather than answering NaN",
    (input) => {
      expect(parseBirthYear(input, 2026)).toBeNull();
    },
  );
});
