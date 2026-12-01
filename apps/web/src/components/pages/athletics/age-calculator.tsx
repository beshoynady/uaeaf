"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Surface } from "@uaeaf/brand-ui";
import { categoriesForBirthYear, parseBirthYear, type AgeBasis, type AgeCategoryRow } from "@uaeaf/content/athletics";
import { FOCUS } from "@/components/ui/interactive";
import { FIELD_EDGE } from "@/components/ui/surface";
import { BornRange, type BornText } from "./born-range";

/**
 * «اعرف فئتك» — the age calculator.
 *
 * On the device only: the year typed is held in this component's state and
 * nowhere else — no storage, no request, no analytics event — which the panel
 * says in so many words.
 *
 * The rules are the shared ones (`@uaeaf/content/athletics`), the same code
 * the dashboard previews with:
 *
 * - `parseBirthYear` reads Latin, Arabic-Indic (`٢٠١٠`) and Eastern digits and
 *   refuses anything before 1900 or after this year. A text field with
 *   `inputMode="numeric"`, not `type="number"`, because a number field throws
 *   Arabic digits away before this code can read them.
 * - `categoriesForBirthYear` returns every category whose birth window touches
 *   the year. With a reference date other than 31 December a year straddles
 *   two categories, and both are shown with their own birth windows (P5's
 *   default — PENDING FIGMA BACK-SYNC), because the year alone cannot say which.
 *
 * Empty, unreadable and future input each give a sentence, never `NaN`.
 */

export type CalculatorCategory = AgeCategoryRow & { name: string; born: BornText };

export const AgeCalculator = ({
  basis,
  referenceDate,
  categories,
  seasonName,
  currentYear,
  clubsAnchor,
}: {
  basis: AgeBasis;
  referenceDate: string | null;
  categories: readonly CalculatorCategory[];
  seasonName: string | null;
  /** From the server, so the first render and the hydrated one agree. */
  currentYear: number;
  /** The clubs section's anchor while it is drawn; `null` hides the link
   *  (decision 9). */
  clubsAnchor: string | null;
}) => {
  const t = useTranslations("Athletics.hub.ages.calculator");
  const id = useId();
  const [input, setInput] = useState("");

  const typed = input.trim();
  const year = typed === "" ? null : parseBirthYear(typed, currentYear);
  const codes = year === null ? [] : categoriesForBirthYear(basis, [...categories], referenceDate, year);
  const matches = categories.filter((category) => codes.includes(category.code));

  const result = (() => {
    if (typed === "") return <p className="text-body">{t("hint")}</p>;
    if (year === null) return <p className="text-body">{t("invalid", { year: currentYear })}</p>;
    if (matches.length === 0) return <p className="text-body">{t("none")}</p>;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-body-sm text-[color:var(--surface-text-muted)]">
          {seasonName ? t("resultIn", { season: seasonName }) : t("resultCurrent")}
        </p>
        {matches.length > 1 ? <p className="text-body-sm">{t("straddles")}</p> : null}
        <ul className="flex list-none flex-col gap-3 p-0">
          {matches.map((category) => (
            <li key={category.code} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-3">
                <span className="text-h3">{category.name}</span>
                <bdi
                  dir="ltr"
                  className="rounded-[var(--radius-sm)] border border-[color:var(--surface-border)] px-2 py-0.5 text-label font-bold"
                >
                  {category.code}
                </bdi>
              </span>
              {matches.length > 1 ? (
                <span className="text-body-sm text-[color:var(--surface-text-muted)]">
                  <BornRange born={category.born} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {clubsAnchor ? (
          <a href={`#${clubsAnchor}`} className={`self-start text-body-sm font-bold text-[color:var(--surface-link)] underline underline-offset-2 ${FOCUS}`}>
            {t("findClub")}
          </a>
        ) : null}
      </div>
    );
  })();

  return (
    <Surface kind="ink" mesh as="div" className="flex flex-col gap-5 rounded-[var(--radius-lg)] p-6 md:p-8">
      <h3 className="text-h3 text-[color:var(--surface-text)]">{t("heading")}</h3>
      {/* `field` supplies `--field-surface` (forms.css); without it the typed
          year was black on the ink panel (WCAG 1.4.3). */}
      <div className="field flex flex-col gap-2">
        <label htmlFor={`${id}-year`} className="text-body-sm font-semibold text-[color:var(--surface-text-muted)]">
          {t("label")}
        </label>
        <input
          id={`${id}-year`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          dir="ltr"
          placeholder={t("placeholder")}
          aria-describedby={`${id}-result ${id}-privacy`}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className={`field-control pe-3 text-center text-h4 ${FIELD_EDGE} ${FOCUS}`}
        />
      </div>
      <div
        id={`${id}-result`}
        aria-live="polite"
        className="rounded-[var(--radius-md)] border border-[color:var(--surface-border)] bg-[color:var(--surface-raised)] p-5 text-[color:var(--surface-text)]"
      >
        {result}
      </div>
      <p id={`${id}-privacy`} className="text-caption text-[color:var(--surface-text-muted)]">
        {t("privacy")}
      </p>
    </Surface>
  );
};
