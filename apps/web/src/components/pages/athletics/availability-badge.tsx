import { useTranslations } from "next-intl";

/**
 * The surface-aware pill the season hero draws its badges with
 * (`season-badges.tsx`): it reads `--surface-*`, so the same badge is correct
 * on the hero's ink band and on a card in a neutral section.
 */
export const PILL =
  "inline-flex items-center gap-2 rounded-[var(--radius-full)] border border-[color:var(--surface-border)] bg-[color:var(--surface-raised)] px-3 py-1 text-body-sm font-bold text-[color:var(--surface-text)]";

/**
 * «غير متاح حاليًا» — the discipline is introduced on the site but no club in
 * the country trains it yet (owner decisions 1–2). Drawn when
 * `isAvailableInClubs` is `false` and only then; `true` draws nothing.
 *
 * Text, not a colour: the state is read, not inferred from a tint.
 */
export const AvailabilityBadge = ({
  isAvailableInClubs,
  as: Element = "span",
}: {
  isAvailableInClubs: boolean;
  /** `li` inside a list of pills, `span` anywhere else. */
  as?: "span" | "li";
}) => {
  const t = useTranslations("Athletics.availability");
  if (isAvailableInClubs) return null;

  return (
    <Element data-testid="availability-badge" className={PILL}>
      {t("unavailable")}
    </Element>
  );
};
