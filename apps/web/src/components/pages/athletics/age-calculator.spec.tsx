import { describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";
import { AgeCalculator, type CalculatorCategory } from "./age-calculator";

/** «اعرف فئتك» (plan Review Focus 1, 3): Arabic-Indic digits, a year split by the reference date,
 *  and a sentence instead of `NaN` for empty, future or unreadable input. */

// Completed age on 1 September 2026: U16 is 14–15, U18 is 16–17, so 2010
// falls on both sides of the reference date.
const CATEGORIES: CalculatorCategory[] = [
  { code: "U16", minAge: 14, maxAge: 15, bornFrom: null, bornTo: null, name: "تحت 16", born: { kind: "any" } },
  { code: "U18", minAge: 16, maxAge: 17, bornFrom: null, bornTo: null, name: "تحت 18", born: { kind: "any" } },
];

const renderCalculator = () =>
  renderWithIntl(
    <AgeCalculator
      basis="AgeAtDate"
      referenceDate="2026-09-01"
      categories={CATEGORIES}
      seasonName={null}
      currentYear={2026}
      clubsAnchor={null}
    />,
  );

const type = (value: string) => fireEvent.change(screen.getByLabelText("سنة الميلاد"), { target: { value } });

/** The live result box the input describes. */
const result = () => document.querySelector<HTMLElement>('[aria-live="polite"]')!;

describe("AgeCalculator", () => {
  it("reads Arabic-Indic digits and shows both categories a year straddles", () => {
    renderCalculator();
    type("٢٠١٠");
    expect(result()).toHaveTextContent("تقع سنة ميلادك في فئتين");
    expect(result()).toHaveTextContent("تحت 16");
    expect(result()).toHaveTextContent("تحت 18");
  });

  it("shows one category for a year inside it", () => {
    renderCalculator();
    type("2011");
    expect(result()).toHaveTextContent("تحت 16");
    expect(result()).not.toHaveTextContent("تحت 18");
    expect(result()).not.toHaveTextContent("فئتين");
  });

  it.each([
    ["empty", "", "اكتب سنة ميلادك لنعرّفك بفئتك."],
    ["a future year", "2099", "اكتب سنة ميلاد من أربعة أرقام بين 1900 و2026."],
    ["letters", "abcd", "اكتب سنة ميلاد من أربعة أرقام بين 1900 و2026."],
    ["a year in no category", "1950", "هذه السنة لا تدخل في فئات الموسم الحالي."],
  ])("answers %s input with a sentence, never NaN", (_case, value, sentence) => {
    renderCalculator();
    type("2011");
    type(value);
    expect(result()).toHaveTextContent(sentence);
    expect(result()).not.toHaveTextContent("NaN");
  });

  it("links to no clubs section while there is none (decision 9)", () => {
    renderCalculator();
    type("2011");
    expect(screen.queryByRole("link")).toBeNull();
  });
});
