import { describe, expect, it } from "vitest";
import { disciplineProblems, draftFromDiscipline, toAdminDiscipline, toDisciplineBody } from "./discipline-draft";

/**
 * How a discipline is read from the API and written back (Task 6). The rules
 * that protect data: a row is never read as published or hidden when it is
 * not, and a save clears what the editor emptied.
 */

const ID = "6aa5001000000000000000d1";
const HIDDEN = "6aa5001000000000000000c1";
const SHOWN = "6aa5001000000000000000c2";

const competition = (id: string) => ({ _id: id, slug: `c-${id.slice(-2)}`, name: { ar: "م", en: "C" }, measurement: "Time" });

describe("toAdminDiscipline", () => {
  it("reads a row with no publication state as a draft, never as published", () => {
    expect(toAdminDiscipline({ _id: ID })?.publicationState).toBe("Draft");
  });

  it("marks only the competitions in hiddenCompetitionIds as hidden", () => {
    const discipline = toAdminDiscipline({
      _id: ID,
      competitions: [competition(HIDDEN), competition(SHOWN)],
      hiddenCompetitionIds: [HIDDEN],
    });
    expect(discipline?.competitions.map((entry) => [entry.id, entry.isVisible])).toEqual([
      [HIDDEN, false],
      [SHOWN, true],
    ]);
  });

  it("reads the two switches as on unless the API says off, as upstream defaults them", () => {
    expect(toAdminDiscipline({ _id: ID })).toMatchObject({ isVisible: true, isAvailableInClubs: true });
    expect(toAdminDiscipline({ _id: ID, isVisible: false, isAvailableInClubs: false })).toMatchObject({
      isVisible: false,
      isAvailableInClubs: false,
    });
  });

  it("reads something that is not a discipline as nothing", () => {
    expect(toAdminDiscipline(null)).toBeNull();
    expect(toAdminDiscipline({ name: "no id" })).toBeNull();
  });
});

describe("the discipline form's draft", () => {
  const draft = {
    ...draftFromDiscipline(null),
    nameAr: " السرعة ",
    nameEn: "Sprints",
    slug: "sprints",
    iconKey: "sprint",
    descriptionAr: "وصف",
    descriptionEn: "Description",
  };

  it("accepts a complete draft", () => {
    expect(disciplineProblems(draft, null)).toEqual([]);
  });

  it.each([
    ["nameRequired", { nameEn: "" }],
    ["slugInvalid", { slug: "Not A Slug" }],
    ["iconRequired", { iconKey: "" }],
    ["descriptionTooLong", { descriptionAr: "x".repeat(181) }],
    ["aboutPair", { aboutAr: "نبذة" }],
  ])("refuses %s at the press", (code, patch) => {
    expect(disciplineProblems({ ...draft, ...patch }, null)).toEqual([code]);
  });

  it("leaves a stored address that predates the rule alone", () => {
    expect(disciplineProblems({ ...draft, slug: "Old_Slug" }, "Old_Slug")).toEqual([]);
  });

  it("sends every field, trimmed, clearing the emptied optional ones", () => {
    expect(toDisciplineBody(draft)).toEqual({
      name: { ar: "السرعة", en: "Sprints" },
      slug: "sprints",
      iconKey: "sprint",
      description: { ar: "وصف", en: "Description" },
      coverImage: null,
      about: null,
      seo: {},
    });
  });
});
