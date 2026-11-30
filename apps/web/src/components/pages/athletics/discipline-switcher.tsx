import { useTranslations } from "next-intl";
import { Surface } from "@uaeaf/brand-ui";
import { CARD_LINK, FOCUS } from "@/components/ui/interactive";
import { CONTAINER } from "@/components/ui/section";
import { BADGE, CARD_INTERACTIVE } from "@/components/ui/surface";
import { Link } from "@/i18n/navigation";
import {
  disciplineRoute,
  type DisciplineListItem,
  type DisciplineNeighbour,
} from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";

/**
 * The row of disciplines under the hero (site-02/03), and the previous/next
 * pair at the foot of the page.
 *
 * ── The row ──────────────────────────────────────────────────────────────
 *
 * Links, not `FilterChip`s: each chip is another page, so it is a `nav` of
 * links with `aria-current` on this one, as `topic-filter.tsx` does. The chip
 * shell is copied from topic-filter.tsx, plus `shrink-0 whitespace-nowrap`
 * for the scrolling row. On a phone the row scrolls sideways, as the design draws it and
 * as the committee page's section nav already does; each chip keeps a 44px
 * target.
 *
 * Drawn only with two disciplines or more: a row holding just this page is a
 * control that goes nowhere.
 */

const CHIP = `${BADGE} min-h-11 shrink-0 whitespace-nowrap px-4 transition-colors duration-[var(--motion-duration-instant)]`;

/**
 * Each state names its border width beside its colour (`surface-standard.spec.ts`).
 * The current page is ink, not green: this row is navigation (plan §2 Decisions 13, 10a).
 * The ink edge keeps it visible on the dark page (ADR-0098 §8.4; Figma back-sync pending).
 */
const CHIP_CURRENT =
  "border border-[color:var(--color-brand-surface-ink-border)] bg-[color:var(--color-brand-surface-ink-surface)] text-[color:var(--color-brand-surface-ink-text)]";

const CHIP_QUIET =
  "border border-[color:var(--color-border-strong)] text-[color:var(--color-text-secondary)] hover:border-[color:var(--color-action-default)] hover:text-[color:var(--color-text-primary)] active:border-[color:var(--color-action-default)] active:text-[color:var(--color-text-primary)]";

export const DisciplineSwitcher = ({
  disciplines,
  currentSlug,
  locale,
}: {
  disciplines: readonly DisciplineListItem[];
  currentSlug: string;
  locale: AppLocale;
}) => {
  const t = useTranslations("Athletics.discipline");
  if (disciplines.length < 2) return null;

  return (
    <nav aria-label={t("switcherLabel")}>
      <Surface kind="canvas" as="div" className="border-b border-[color:var(--surface-divider)]">
        <div className={`${CONTAINER} flex items-center gap-3 py-4`}>
          <span aria-hidden="true" className="hidden shrink-0 text-label text-[color:var(--surface-text-muted)] md:inline">
            {t("switcherLabel")}
          </span>
          {/* `p-1` (cancelled by `-m-1`) leaves room for the focus ring, which
              the scroll box would otherwise clip. */}
          <ul className="-m-1 flex min-w-0 list-none gap-2 overflow-x-auto p-1">
            {disciplines.map((discipline) => {
              const current = discipline.slug === currentSlug;
              return (
                <li key={discipline.id} className="shrink-0">
                  {/* `aria-current` as well as the fill, so the open page
                      reaches a reader who cannot see which chip is filled. */}
                  <Link
                    href={disciplineRoute(discipline.slug)}
                    aria-current={current ? "page" : undefined}
                    className={`${CHIP} ${current ? CHIP_CURRENT : CHIP_QUIET} ${FOCUS}`}
                  >
                    {discipline.name[locale]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </Surface>
    </nav>
  );
};

/**
 * The disciplines either side of this one in the list order. A side with no
 * discipline is left empty rather than drawn disabled — the season pager's
 * rule (`season-nav.tsx`), whose card this reuses.
 */
export const DisciplinePager = ({
  previous,
  next,
  locale,
}: {
  previous: DisciplineNeighbour;
  next: DisciplineNeighbour;
  locale: AppLocale;
}) => {
  const t = useTranslations("Athletics.discipline");
  if (!previous && !next) return null;

  return (
    <nav aria-label={t("pagerLabel")} className="grid gap-4 md:grid-cols-2">
      <NeighbourCard discipline={previous} label={t("previous")} direction="previous" locale={locale} />
      <NeighbourCard discipline={next} label={t("next")} direction="next" locale={locale} />
    </nav>
  );
};

const NeighbourCard = ({
  discipline,
  label,
  direction,
  locale,
}: {
  discipline: DisciplineNeighbour;
  label: string;
  direction: "previous" | "next";
  locale: AppLocale;
}) => {
  if (!discipline) return <div aria-hidden="true" />;

  return (
    <div className={`${CARD_INTERACTIVE} relative flex items-center gap-4 p-5 ${direction === "next" ? "flex-row-reverse text-end" : ""}`}>
      {/* The arrow points the way the reader moves through the list, which
          reverses with the reading direction. */}
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        className={`size-5 shrink-0 ${direction === "previous" ? "rotate-180 rtl:rotate-0" : "rtl:rotate-180"}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 5l7 7-7 7" />
      </svg>
      <span className="flex min-w-0 flex-col">
        <span className="text-caption text-[color:var(--color-text-secondary)]">{label}</span>
        <Link href={disciplineRoute(discipline.slug)} className={`text-title font-bold ${CARD_LINK}`}>
          {discipline.name[locale]}
        </Link>
      </span>
    </div>
  );
};
