"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { UiIcon } from "@/lib/icons/ui-icons";
import type { CompetitionGender } from "@/lib/admin/athletics/discipline-draft";
import type { CompetitionMeasurement } from "@uaeaf/content/athletics";
import type { ReactNode } from "react";

/**
 * Small parts the three disciplines screens share, so a word or a chip drawn
 * on the list, the discipline form and the competition form cannot drift.
 */

/** The measurement as the list and the competitions section draw it: a dark
 *  chip (dash-01). One label for `DistanceHeight` — the API keeps distance
 *  and height as one measurement, so the design's two chips are one here. */
export const MeasurementChip = ({ measurement }: { measurement: CompetitionMeasurement }) => {
  const t = useTranslations("Disciplines");
  return (
    <span className="inline-flex min-h-6 items-center rounded-[var(--radius-full)] bg-[color:var(--color-text-primary)] px-2.5 text-caption font-bold text-[color:var(--color-text-inverse)]">
      {t(`measurementChip.${measurement}`)}
    </span>
  );
};

/** "N competitions" (dash-01): a neutral count chip. */
export const CountChip = ({ label }: { label: string }) => (
  <span className="inline-flex min-h-6 items-center rounded-[var(--radius-full)] bg-[color:var(--color-surface-sunken)] px-2.5 text-caption font-medium text-[color:var(--color-text-primary)]">
    {label}
  </span>
);

/** "رجال · سيدات": the genders in a fixed order, whatever order they were stored in. */
export const useGendersText = () => {
  const t = useTranslations("Disciplines");
  return (genders: readonly CompetitionGender[]): string =>
    (["Men", "Women", "Mixed"] as const)
      .filter((gender) => genders.includes(gender))
      .map((gender) => t(`gender.${gender}`))
      .join(t("dotSeparator"));
};

/**
 * Move up and move down, named for the row they move.
 *
 * A drag is a pointer-only gesture, so every reorderable row has these too
 * (Task 4's precedent, unchanged): the same action for a keyboard and a
 * screen reader.
 */
export const MoveButtons = ({
  name,
  at,
  count,
  disabled,
  onMove,
}: {
  name: string;
  at: number;
  count: number;
  disabled: boolean;
  onMove: (target: number) => void;
}) => {
  const t = useTranslations("Disciplines");
  return (
    <span className="flex gap-0.5">
      <Button
        variant="icon"
        aria-label={t("moveUp", { name })}
        title={t("moveUp", { name })}
        disabled={disabled || at === 0}
        onClick={() => onMove(at - 1)}
      >
        <UiIcon name="arrow-up" className="size-[var(--icon-size-sm)]" />
      </Button>
      <Button
        variant="icon"
        aria-label={t("moveDown", { name })}
        title={t("moveDown", { name })}
        disabled={disabled || at === count - 1}
        onClick={() => onMove(at + 1)}
      >
        <UiIcon name="arrow-down" className="size-[var(--icon-size-sm)]" />
      </Button>
    </span>
  );
};

/** The drag handle: pointer only, hidden from assistive technology — the
 *  move buttons are the same action for everyone else. */
export const DragGrip = ({
  disabled,
  onStart,
  onEnd,
}: {
  disabled: boolean;
  onStart: () => void;
  onEnd: () => void;
}) => (
  <span
    aria-hidden="true"
    draggable={!disabled}
    onDragStart={(event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", "row");
      onStart();
    }}
    onDragEnd={onEnd}
    className={`inline-flex w-6 justify-center text-[color:var(--color-text-muted)] ${disabled ? "" : "cursor-grab active:cursor-grabbing"}`}
  >
    <UiIcon name="grip-vertical" className="size-[var(--icon-size-sm)]" />
  </span>
);

/** A note in the warning tone — the age-category screen's, unchanged. */
export const WarningNote = ({ children, id }: { children: ReactNode; id?: string }) => (
  <p
    id={id}
    className="rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-semantic-warning)_10%,transparent)] px-4 py-3 text-label text-[color:var(--color-semantic-warning-text)]"
  >
    {children}
  </p>
);

/** Moves one entry of a list to a position; the list unchanged when either
 *  end is out of range. */
export const moved = <T,>(list: readonly T[], from: number, target: number): T[] | null => {
  if (from < 0 || target < 0 || target >= list.length || from === target) return null;
  const next = [...list];
  const [entry] = next.splice(from, 1);
  next.splice(target, 0, entry);
  return next;
};
