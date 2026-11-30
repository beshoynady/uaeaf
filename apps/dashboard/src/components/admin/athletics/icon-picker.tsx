"use client";

import { useTranslations } from "next-intl";
import { DISCIPLINE_ICON_KEYS, disciplineIconPath } from "@uaeaf/content/athletics";
import { FOCUS_RING, TRANSITION } from "@/components/ui/interactive";

/**
 * One discipline icon, drawn from the shared path set (owner Decision 12)
 * at the approved form's 1.8 stroke (DashDisciplineForm.dc.html):
 * a 24×24 box, a stroke in the colour of the text around it, round caps and
 * joins. Hidden from assistive technology — its control carries the name.
 * An `iconKey` the set does not know draws nothing rather than a wrong mark.
 */
export const DisciplineIcon = ({ iconKey, className }: { iconKey: string; className?: string }) => {
  const path = disciplineIconPath(iconKey);
  if (!path) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={path} />
    </svg>
  );
};

/**
 * Choosing a discipline's icon (dash-02, section 1): a radio group of icon
 * tiles, one per key of `DISCIPLINE_ICON_KEYS`.
 *
 * Native radios, so arrow keys move the choice and the group is announced as
 * one question. Each tile is named for the discipline its mark was drawn
 * for, which is the only meaning a stroke drawing carries.
 */
export const IconPicker = ({
  value,
  disabled,
  error,
  onChange,
}: {
  value: string;
  disabled: boolean;
  error: string | null;
  onChange: (key: string) => void;
}) => {
  const t = useTranslations("Disciplines");

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? "discipline-icon-error" : undefined}>
      <legend className="mb-2 text-label font-medium text-[color:var(--color-text-secondary)]">{t("iconLabel")}</legend>
      <div className="flex flex-wrap gap-2">
        {DISCIPLINE_ICON_KEYS.map((key) => (
          <label
            key={key}
            title={t(`icons.${key}`)}
            className={`flex size-13 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] bg-[color:var(--color-surface-raised)] text-[color:var(--color-text-secondary)] ${TRANSITION} hover:border-[color:var(--color-border-strong)] has-[:enabled]:active:bg-[color:var(--color-surface-skeleton)] has-[:checked]:border-2 has-[:checked]:border-[color:var(--color-brand-primary)] has-[:checked]:text-[color:var(--color-brand-primary)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-[var(--opacity-disabled)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--a11y-focus-ring)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[color:var(--a11y-focus-offset)]`}
          >
            <input
              type="radio"
              name="discipline-icon"
              value={key}
              checked={value === key}
              disabled={disabled}
              onChange={() => onChange(key)}
              className={`sr-only ${FOCUS_RING}`}
            />
            <span className="sr-only">{t(`icons.${key}`)}</span>
            <DisciplineIcon iconKey={key} className="size-[var(--icon-size-md)]" />
          </label>
        ))}
      </div>
      {error ? (
        <p id="discipline-icon-error" role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
};
