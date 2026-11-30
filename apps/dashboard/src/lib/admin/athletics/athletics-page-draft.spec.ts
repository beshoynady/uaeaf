import { describe, expect, it } from "vitest";
import {
  athleticsPageProblems,
  draftFromPage,
  toAthleticsPage,
  toAthleticsPageBody,
} from "./athletics-page-draft";
import type { AthleticsPageDraft } from "./athletics-page-draft";

/**
 * The athletics page draft (Task 9, dash-06): how the API row is read, which
 * drafts are refused at the press, and the exact body a save sends.
 */

const pair = (ar: string, en: string) => ({ ar, en });
const FAQ_ID = "6aa5001000000000000000f1";

/** A row as `GET /athletics-page/draft` answers it. */
const storedRow = {
  _id: "6aa5001000000000000000a1",
  isActive: false,
  hero: { title: pair("عنوان", "Title"), description: pair("وصف", "Description"), imageId: null },
  whatIs: { title: pair("ما هي", "What is"), body: pair("نص", "Body"), imageId: null, foundingYear: 1974 },
  startSteps: [1, 2, 3].map((n) => ({ title: pair(`خطوة ${n}`, `Step ${n}`), body: pair("نص", "Body") })),
  faq: [{ _id: FAQ_ID, question: pair("سؤال", "Question"), answer: pair("إجابة", "Answer") }],
  sectionOrder: ["faq", "whatIs", "disciplines", "ages", "start", "clubs"],
  hiddenSections: ["clubs"],
  seo: { metaTitle: null, metaDescription: null, ogImageId: null },
  updatedAt: "2026-11-30T10:00:00.000Z",
};

const emptyDraft = (): AthleticsPageDraft => draftFromPage(null);

describe("toAthleticsPage", () => {
  it("reads nothing as the empty singleton, so the form opens empty rather than failing", () => {
    expect(toAthleticsPage(null)).toBeNull();
    expect(toAthleticsPage({})).toBeNull();
  });

  it("keeps the clubs section hidden when the row carries no hidden list (plan decision 2)", () => {
    const page = toAthleticsPage({ _id: "6aa5001000000000000000a1" });
    expect(page?.hiddenSections).toEqual(["clubs"]);
  });

  it("never reads a missing isActive as switched on", () => {
    expect(toAthleticsPage({ _id: "6aa5001000000000000000a1" })?.isActive).toBe(false);
  });

  it("names all six sections once, appending any the stored order lacks", () => {
    const page = toAthleticsPage({ _id: "x1", sectionOrder: ["faq", "faq", "hero", "nonsense", "start"] });
    expect(page?.sectionOrder).toEqual(["faq", "start", "whatIs", "disciplines", "ages", "clubs"]);
  });
});

describe("draftFromPage", () => {
  it("starts a new page with clubs hidden, three empty steps and the default founding year", () => {
    const draft = emptyDraft();
    expect(draft.hiddenSections).toEqual(["clubs"]);
    expect(draft.steps).toHaveLength(3);
    expect(draft.foundingYear).toBe("1974");
  });
});

describe("athleticsPageProblems", () => {
  it("accepts an untouched new page", () => {
    expect(athleticsPageProblems(emptyDraft(), null).codes).toEqual([]);
  });

  it.each<[string, (draft: AthleticsPageDraft) => AthleticsPageDraft]>([
    ["heroIncomplete", (draft) => ({ ...draft, heroTitle: pair("عنوان", "") })],
    ["whatIsIncomplete", (draft) => ({ ...draft, whatIsBody: pair("نص", "") })],
    ["foundingYearInvalid", (draft) => ({ ...draft, foundingYear: "74" })],
    [
      "stepsIncomplete",
      (draft) => ({ ...draft, steps: [{ title: pair("a", "b"), body: pair("c", "d") }, ...draft.steps.slice(1)] }),
    ],
    ["seoTitlePair", (draft) => ({ ...draft, seo: { ...draft.seo, metaTitle: pair("عنوان", "") } })],
  ])("refuses a half-written section: %s", (code, edit) => {
    expect(athleticsPageProblems(edit(emptyDraft()), null).codes).toEqual([code]);
  });

  it("refuses emptying a stored section, since the API cannot clear it", () => {
    const stored = toAthleticsPage(storedRow);
    const draft = { ...draftFromPage(stored), heroTitle: pair("", ""), heroDescription: pair("", "") };
    expect(athleticsPageProblems(draft, stored).codes).toEqual(["heroIncomplete"]);
  });

  it("names the half-written question by its key", () => {
    const draft = draftFromPage(toAthleticsPage(storedRow));
    draft.faq = [{ ...draft.faq[0], answer: pair("", "Answer") }];
    const problems = athleticsPageProblems(draft, null);
    expect(problems.codes).toEqual(["faqIncomplete"]);
    expect([...problems.faq]).toEqual([`faq-${FAQ_ID}`]);
  });
});

describe("toAthleticsPageBody", () => {
  it("sends a new page's order and hidden list, and leaves the empty sections out", () => {
    expect(toAthleticsPageBody(emptyDraft())).toEqual({
      faq: [],
      sectionOrder: ["whatIs", "disciplines", "ages", "start", "clubs", "faq"],
      hiddenSections: ["clubs"],
      seo: {},
    });
  });

  it("sends a stored page back whole, trimmed, with each question's id kept", () => {
    const draft = draftFromPage(toAthleticsPage(storedRow));
    draft.heroTitle = pair("  عنوان  ", " Title ");
    const body = toAthleticsPageBody(draft);

    expect(body.hero).toEqual({ title: pair("عنوان", "Title"), description: pair("وصف", "Description"), imageId: null });
    expect(body.whatIs).toEqual({ title: pair("ما هي", "What is"), body: pair("نص", "Body"), imageId: null, foundingYear: 1974 });
    expect(body.startSteps).toHaveLength(3);
    expect(body.faq).toEqual([{ _id: FAQ_ID, question: pair("سؤال", "Question"), answer: pair("إجابة", "Answer") }]);
    expect(body.sectionOrder).toEqual(storedRow.sectionOrder);
  });

  it("omits an empty founding year so the stored one is kept", () => {
    const draft = { ...draftFromPage(toAthleticsPage(storedRow)), foundingYear: "" };
    expect(toAthleticsPageBody(draft).whatIs).not.toHaveProperty("foundingYear");
  });

  it("drops a wholly empty question and sends a new one without an id", () => {
    const draft = emptyDraft();
    draft.faq = [
      { key: "faq-new-a", id: null, question: pair("", ""), answer: pair("", "") },
      { key: "faq-new-b", id: null, question: pair("س", "Q"), answer: pair("ج", "A") },
    ];
    expect(toAthleticsPageBody(draft).faq).toEqual([{ question: pair("س", "Q"), answer: pair("ج", "A") }]);
  });

  it("sends the hidden list in print order", () => {
    const draft = { ...emptyDraft(), hiddenSections: ["faq" as const, "whatIs" as const] };
    expect(toAthleticsPageBody(draft).hiddenSections).toEqual(["whatIs", "faq"]);
  });
});
