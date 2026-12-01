"use client";

import { useState } from "react";
import type { InputHTMLAttributes } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FIELD_INPUT, FIELD_SHELL } from "@/components/ui/interactive";
import { UiIcon } from "@/lib/icons/ui-icons";
import { birthWindowOf, emptyCategory } from "@/lib/admin/athletics/age-category-draft";
import type { AgeCategoryDraft, CategoryDraft, DraftProblems } from "@/lib/admin/athletics/age-category-draft";
import { WindowChip, rowName } from "./age-category-cards";

/**
 * The categories, one row each, in printed order (dash-04 section 2).
 *
 * -- Order -------------------------------------------------------------------
 *
 * The order is the order on the site and in its filters, so it is edited
 * here: by dragging a row's handle, and — because a drag is a pointer-only
 * gesture — by a "move up" and "move down" button on every row, each named for
 * its row. Focus stays on the pressed button as its row moves, and the new
 * position is announced.
 *
 * -- Width -------------------------------------------------------------------
 *
 * From `xl` the rows are the design's table: one line per category, column
 * headings above. Below it each row is a small card with its fields labelled
 * in place — eight columns of inputs do not fit a tablet, and a table that
 * scrolls sideways hides the fields being typed into (PENDING FIGMA BACK-SYNC:
 * the design draws 1440 only).
 */

const AGE_COLUMNS =
  "xl:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1.1fr)_auto]";
const DATE_COLUMNS =
  "xl:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_auto]";

/** One compact input with its own label: visible as a caption on the small
 *  card, kept for assistive technology only in the table, where the column
 *  heading says it. */
const Cell = ({
  label,
  error,
  ...input
}: { label: string; error?: boolean } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="flex min-w-0 flex-col gap-1">
    <span className="text-caption font-medium text-[color:var(--color-text-secondary)] xl:sr-only">{label}</span>
    <span className={FIELD_SHELL}>
      <input {...input} aria-invalid={error ? true : undefined} className={`${FIELD_INPUT} w-full`} />
    </span>
  </label>
);

export const AgeCategoryRows = ({
  draft,
  problems,
  showErrors,
  disabled,
  lockedCount,
  locale,
  onChange,
}: {
  draft: AgeCategoryDraft;
  problems: DraftProblems;
  showErrors: boolean;
  disabled: boolean;
  /** How many competitions use the row's stored code; 0 or absent when free. */
  lockedCount: (row: CategoryDraft) => number;
  locale: "ar" | "en";
  onChange: (rows: CategoryDraft[]) => void;
}) => {
  const t = useTranslations("AgeCategories");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const rows = draft.categories;
  const ages = draft.basis === "AgeAtDate";

  const update = (key: string, patch: Partial<CategoryDraft>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const moveTo = (key: string, target: number) => {
    const from = rows.findIndex((row) => row.key === key);
    if (from < 0 || target < 0 || target >= rows.length || from === target) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(target, 0, moved);
    onChange(next);
    setAnnouncement(t("movedTo", { name: rowName(moved, locale), position: target + 1 }));
  };

  const headings = [
    t("colNameAr"),
    t("colNameEn"),
    t("colCode"),
    ages ? t("colMinAge") : t("colBornFrom"),
    ages ? t("colMaxAge") : t("colBornTo"),
    t("colMeans"),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--color-border-default)]">
        {/* Column headings for sighted readers of the table; every input
            carries its own label, so these are not announced twice. */}
        <div
          aria-hidden="true"
          className={`hidden gap-3 border-b border-[color:var(--color-border-default)] bg-[color:var(--color-surface-sunken)] px-3 py-2.5 text-caption font-bold text-[color:var(--color-text-secondary)] xl:grid ${ages ? AGE_COLUMNS : DATE_COLUMNS}`}
        >
          <span className="w-6" />
          {headings.map((heading) => (
            <span key={heading}>{heading}</span>
          ))}
          {/* The three row buttons' own width (`BUTTON_ICON` is `w-11`), so
              the auto column measures the same here as in every row. */}
          <span className="flex gap-0.5">
            <span className="w-11" />
            <span className="w-11" />
            <span className="w-11" />
          </span>
        </div>

        {rows.length === 0 ? (
          <p className="px-4 py-5 text-body-sm text-[color:var(--color-text-secondary)]">{t("rowsEmpty")}</p>
        ) : null}

        {/* Divs, not <ol>/<li>: a list item can't also be a named group (WCAG 1.3.1). */}
        <div>
          {rows.map((row, at) => {
            const position = at + 1;
            const used = lockedCount(row);
            const problem = showErrors ? problems.rows.get(row.key) : undefined;
            const duplicate = showErrors && problems.duplicateCodes.some((code) => code.toLowerCase() === row.code.trim().toLowerCase());
            const name = rowName(row, locale);
            const noteId = `${row.key}-note`;
            return (
              <div
                key={row.key}
                role="group"
                aria-label={t("rowLabel", { position, name })}
                aria-describedby={problem || used > 0 ? noteId : undefined}
                onDragOver={(event) => {
                  if (dragKey) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragKey) moveTo(dragKey, at);
                  setDragKey(null);
                }}
                className={`grid gap-3 border-b border-[color:var(--color-border-default)] p-3 last:border-b-0 sm:grid-cols-2 xl:items-center ${ages ? AGE_COLUMNS : DATE_COLUMNS} ${dragKey === row.key ? "bg-[color:var(--color-surface-sunken)]" : ""}`}
              >
                <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-1">
                  {/* Pointer only, and hidden from assistive technology: the
                      move buttons are the same action for everyone else. */}
                  <span
                    aria-hidden="true"
                    draggable={!disabled}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", row.key);
                      setDragKey(row.key);
                    }}
                    onDragEnd={() => setDragKey(null)}
                    className={`inline-flex w-6 justify-center text-[color:var(--color-text-muted)] ${disabled ? "" : "cursor-grab active:cursor-grabbing"}`}
                  >
                    <UiIcon name="grip-vertical" className="size-[var(--icon-size-sm)]" />
                  </span>
                  <span aria-hidden="true" className="text-label font-bold text-[color:var(--color-text-primary)] xl:hidden">
                    {t("rowTitle", { position })}
                  </span>
                </div>

                <Cell
                  label={t("colNameAr")}
                  dir="rtl"
                  value={row.nameAr}
                  disabled={disabled}
                  error={problem === "nameRequired" && !row.nameAr.trim()}
                  onChange={(event) => update(row.key, { nameAr: event.target.value })}
                />
                <Cell
                  label={t("colNameEn")}
                  dir="ltr"
                  value={row.nameEn}
                  disabled={disabled}
                  error={problem === "nameRequired" && !row.nameEn.trim()}
                  onChange={(event) => update(row.key, { nameEn: event.target.value })}
                />
                <Cell
                  label={t("colCode")}
                  dir="ltr"
                  autoComplete="off"
                  value={row.code}
                  disabled={disabled}
                  // A code a competition uses cannot change: the API refuses
                  // it, so the field says so before the save does.
                  readOnly={used > 0}
                  error={problem === "codeRequired" || duplicate}
                  onChange={(event) => update(row.key, { code: event.target.value })}
                />
                {ages ? (
                  <>
                    <Cell
                      label={t("colMinAge")}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      dir="ltr"
                      value={row.minAge}
                      disabled={disabled}
                      error={problem === "boundsRequired" || problem === "boundsInvalid" || problem === "boundsInverted"}
                      onChange={(event) => update(row.key, { minAge: event.target.value })}
                    />
                    <Cell
                      label={t("colMaxAge")}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      dir="ltr"
                      placeholder="—"
                      value={row.maxAge}
                      disabled={disabled}
                      error={problem === "boundsRequired" || problem === "boundsInvalid" || problem === "boundsInverted"}
                      onChange={(event) => update(row.key, { maxAge: event.target.value })}
                    />
                  </>
                ) : (
                  <>
                    <Cell
                      label={t("colBornFrom")}
                      type="date"
                      dir="ltr"
                      value={row.bornFrom}
                      disabled={disabled}
                      error={problem === "boundsRequired" || problem === "boundsInvalid" || problem === "boundsInverted"}
                      onChange={(event) => update(row.key, { bornFrom: event.target.value })}
                    />
                    <Cell
                      label={t("colBornTo")}
                      type="date"
                      dir="ltr"
                      value={row.bornTo}
                      disabled={disabled}
                      error={problem === "boundsRequired" || problem === "boundsInvalid" || problem === "boundsInverted"}
                      onChange={(event) => update(row.key, { bornTo: event.target.value })}
                    />
                  </>
                )}

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-caption font-medium text-[color:var(--color-text-secondary)] xl:sr-only">
                    {t("colMeans")}
                  </span>
                  <span>
                    <WindowChip range={birthWindowOf(draft, row)} />
                  </span>
                </div>

                <div className="flex items-center justify-end gap-0.5 sm:col-span-2 xl:col-span-1">
                  <Button
                    variant="icon"
                    aria-label={t("moveUp", { name })}
                    title={t("moveUp", { name })}
                    disabled={disabled || at === 0}
                    onClick={() => moveTo(row.key, at - 1)}
                  >
                    <UiIcon name="arrow-up" className="size-[var(--icon-size-sm)]" />
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={t("moveDown", { name })}
                    title={t("moveDown", { name })}
                    disabled={disabled || at === rows.length - 1}
                    onClick={() => moveTo(row.key, at + 1)}
                  >
                    <UiIcon name="arrow-down" className="size-[var(--icon-size-sm)]" />
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={t("removeRow", { name })}
                    title={used > 0 ? t("lockedRemove") : t("removeRow", { name })}
                    disabled={disabled || used > 0}
                    onClick={() => onChange(rows.filter((entry) => entry.key !== row.key))}
                  >
                    <UiIcon name="x" className="size-[var(--icon-size-sm)]" />
                  </Button>
                </div>

                {problem || used > 0 ? (
                  <p
                    id={noteId}
                    className="text-caption font-medium text-[color:var(--color-text-primary)] sm:col-span-2 xl:col-span-full"
                  >
                    {problem ? t(`rowProblem_${problem}`) : null}
                    {problem && used > 0 ? " " : null}
                    {used > 0 ? t("lockedNote", { count: used }) : null}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="border-t border-[color:var(--color-border-default)] p-3">
          <Button variant="secondary" disabled={disabled} onClick={() => onChange([...rows, emptyCategory()])}>
            <span className="inline-flex items-center gap-1.5">
              <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
              {t("addRow")}
            </span>
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
};
