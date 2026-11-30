"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { categoriesForBirthYear, parseBirthYear } from "@uaeaf/content/athletics";
import type { BirthRange } from "@uaeaf/content/athletics";
import { TextField } from "@/components/auth/text-field";
import { SettingsCard } from "@/components/ui/settings-card";
import {
  ageSpanOf,
  birthWindowOf,
  gapsOf,
  openEndsOf,
  ruleRowOf,
  windowLabelOf,
} from "@/lib/admin/athletics/age-category-draft";
import type { AgeCategoryDraft, CategoryDraft, DraftProblems } from "@/lib/admin/athletics/age-category-draft";

/**
 * The three cards under the categories (dash-04): what the automatic checks
 * found, how the site's calculator answers, and what uses these categories.
 *
 * All three read the draft as it is on screen, not the saved set: the editor
 * is deciding whether to save it, so the checks have to describe what a save
 * would send.
 */

/** Tinted note tones, from the readiness panel's own map (About Federation).
 *  Colour is never the only signal: each note carries its tone in words. */
const NOTE_TONES = {
  ok: "bg-[color-mix(in_srgb,var(--color-semantic-success)_10%,transparent)] text-[color:var(--color-semantic-success-text)]",
  warning: "bg-[color-mix(in_srgb,var(--color-semantic-warning)_10%,transparent)] text-[color:var(--color-semantic-warning-text)]",
  error: "bg-[color-mix(in_srgb,var(--color-semantic-error)_10%,transparent)] text-[color:var(--color-semantic-error-text)]",
  neutral: "bg-[color:var(--color-surface-sunken)] text-[color:var(--color-text-secondary)]",
} as const;

type NoteTone = keyof typeof NOTE_TONES;

const GLYPH: Record<NoteTone, string> = { ok: "✓", warning: "!", error: "×", neutral: "·" };

const Note = ({ tone, children }: { tone: NoteTone; children: ReactNode }) => {
  const t = useTranslations("AgeCategories");
  return (
    <li className={`flex gap-2.5 rounded-[var(--radius-md)] px-3.5 py-3 text-label leading-relaxed ${NOTE_TONES[tone]}`}>
      <span aria-hidden="true" className="font-bold">
        {GLYPH[tone]}
      </span>
      <span>
        <span className="sr-only">{t(`tone_${tone}`)} </span>
        {children}
      </span>
    </li>
  );
};

/** The row's name in the reader's language, falling back to its code. */
export const rowName = (row: CategoryDraft, locale: "ar" | "en"): string =>
  (locale === "ar" ? row.nameAr || row.nameEn : row.nameEn || row.nameAr).trim() || row.code.trim() || "—";

/**
 * "Means born …": the birth window a row stands for, from `birthRangeOf`.
 * Years read left to right in both languages, as the design draws them.
 */
export const WindowChip = ({ range, id }: { range: BirthRange | null; id?: string }) => {
  const t = useTranslations("AgeCategories");
  if (!range) {
    return (
      <span id={id} className={`inline-flex min-h-7 items-center rounded-[var(--radius-full)] px-2.5 text-caption font-bold ${NOTE_TONES.neutral}`}>
        {t("windowUnknown")}
      </span>
    );
  }
  const label = windowLabelOf(range);
  const words =
    label.kind === "years" || label.kind === "dates"
      ? t("windowBetween", { from: label.from, to: label.to })
      : label.kind === "year"
        ? t("windowYear", { year: label.year })
        : label.kind === "until"
          ? t("windowUntil", { to: label.to })
          : label.kind === "since"
            ? t("windowSince", { from: label.from })
            : t("windowAll");
  return (
    <span
      id={id}
      dir={label.kind === "years" || label.kind === "dates" ? "ltr" : undefined}
      className={`inline-flex min-h-7 items-center whitespace-nowrap rounded-[var(--radius-full)] px-2.5 text-caption font-bold tabular-nums ${NOTE_TONES.ok}`}
    >
      {words}
    </span>
  );
};

/** What the automatic checks found. Overlaps refuse the save; gaps and open
 *  ends are warnings only (the design's own footnote). */
export const ChecksCard = ({
  draft,
  problems,
  locale,
}: {
  draft: AgeCategoryDraft;
  problems: DraftProblems;
  locale: "ar" | "en";
}) => {
  const t = useTranslations("AgeCategories");
  const separator = t("listSeparator");
  const gaps = gapsOf(draft);
  const { noUpper, noLower } = openEndsOf(draft);
  const span = ageSpanOf(draft);
  const readable = draft.categories.some((row) => birthWindowOf(draft, row) !== null);

  return (
    <SettingsCard as="h3" title={t("checksTitle")}>
      <ul className="flex flex-col gap-3" aria-live="polite">
        {draft.categories.length === 0 ? <Note tone="warning">{t("checkEmpty")}</Note> : null}

        {problems.overlaps.length > 0 ? (
          problems.overlaps.map(([a, b]) => (
            <Note key={`${a}-${b}`} tone="error">
              {t("checkOverlap", { a, b })}
            </Note>
          ))
        ) : readable ? (
          <Note tone="ok">{t("checkNoOverlap")}</Note>
        ) : null}

        {problems.duplicateCodes.length > 0 ? (
          <Note tone="error">{t("checkDuplicate", { codes: problems.duplicateCodes.join(separator) })}</Note>
        ) : null}

        {gaps.length > 0 ? (
          gaps.map(([a, b]) => (
            <Note key={`gap-${a}-${b}`} tone="warning">
              {t("checkGap", { a, b })}
            </Note>
          ))
        ) : readable && draft.categories.length > 1 ? (
          <Note tone="ok">{span ? t("checkNoGapAges", { from: span.from, to: span.to }) : t("checkNoGap")}</Note>
        ) : null}

        {noUpper.map((row) => (
          <Note key={`upper-${row.key}`} tone="warning">
            {t("checkNoUpper", { name: rowName(row, locale) })}
          </Note>
        ))}
        {noLower.map((row) => (
          <Note key={`lower-${row.key}`} tone="warning">
            {t("checkNoLower", { name: rowName(row, locale) })}
          </Note>
        ))}
      </ul>
      <p className="text-caption text-[color:var(--color-text-muted)]">{t("checksFootnote")}</p>
    </SettingsCard>
  );
};

/**
 * How the site's "find your category" calculator answers, worked out with the
 * calculator's own rules (`categoriesForBirthYear`, `parseBirthYear`).
 *
 * A year two categories share shows both, each with its birth window (P5
 * default, PENDING FIGMA BACK-SYNC). The preview link opens the published page
 * (P12): there is no draft preview of the public site.
 */
export const CalculatorCard = ({
  draft,
  locale,
  currentYear,
  previewHref,
}: {
  draft: AgeCategoryDraft;
  locale: "ar" | "en";
  currentYear: number;
  previewHref: string | null;
}) => {
  const t = useTranslations("AgeCategories");
  const [input, setInput] = useState("2010");

  const answer = (() => {
    const year = parseBirthYear(input, currentYear);
    if (year === null) return <p>{t("calcInvalid", { max: currentYear })}</p>;
    if (draft.basis === "AgeAtDate" && !draft.referenceDate) return <p>{t("calcNeedsReference")}</p>;
    // The row key stands in for the code, so a blank or repeated code still
    // maps back to exactly one row.
    const readable = draft.categories.filter((row) => birthWindowOf(draft, row) !== null);
    const keys = categoriesForBirthYear(
      draft.basis,
      readable.flatMap((row) => {
        const rule = ruleRowOf(draft, row);
        return rule ? [{ ...rule, code: row.key }] : [];
      }),
      draft.referenceDate || null,
      year,
    );
    const matches = readable.filter((row) => keys.includes(row.key));
    if (matches.length === 0) return <p>{t("calcNone", { year })}</p>;
    return (
      <div className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">
          {matches.map((row) => (
            <li key={row.key} className="flex flex-wrap items-center gap-2">
              <strong className="font-bold text-[color:var(--color-text-primary)]">
                {t("calcCategory", { name: rowName(row, locale), code: row.code.trim() || "—" })}
              </strong>
              <WindowChip range={birthWindowOf(draft, row)} />
            </li>
          ))}
        </ul>
        {matches.length > 1 ? <p className="text-caption text-[color:var(--color-text-muted)]">{t("calcTwo")}</p> : null}
      </div>
    );
  })();

  return (
    <SettingsCard as="h3" title={t("calcTitle")}>
      <p className="text-body-sm text-[color:var(--color-text-secondary)]">{t("calcBody")}</p>
      <TextField
        id="age-calc-year"
        label={t("calcYearLabel")}
        inputMode="numeric"
        autoComplete="off"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        hint={t("calcFromDraft")}
      />
      <div aria-live="polite" className="text-body-sm text-[color:var(--color-text-primary)]">
        {answer}
      </div>
      {previewHref ? (
        <a
          href={previewHref}
          target="_blank"
          rel="noopener noreferrer"
          className="-my-1 inline-block self-start rounded-[var(--radius-sm)] py-1 text-label font-bold text-[color:var(--color-text-link)] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--a11y-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--a11y-focus-offset)]"
        >
          {t("calcPreview")}
          <span className="sr-only"> {t("opensPublished")}</span>
        </a>
      ) : null}
    </SettingsCard>
  );
};

/**
 * What still uses these categories. Competitions name their youngest category
 * by code; a code in use cannot be removed or renamed (the API's
 * `ageCategoryInUse`), so the rows lock both for it.
 *
 * The design's second line — clubs that train each category — has no data
 * until the clubs phase, so it is not drawn (reported, not invented).
 */
export const UsageCard = ({ count }: { count: number | null }) => {
  const t = useTranslations("AgeCategories");
  return (
    <SettingsCard as="h3" title={t("usageTitle")}>
      <ul className="flex flex-col gap-3">
        <Note tone="neutral">
          {count === null ? t("usageUnknown") : count === 0 ? t("usageNone") : t("usageCompetitions", { count })}
        </Note>
      </ul>
      <p className="text-caption text-[color:var(--color-text-muted)]">{t("usageFootnote")}</p>
    </SettingsCard>
  );
};
