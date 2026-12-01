"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, FilterChip, Surface, Tabs } from "@uaeaf/brand-ui";
import { MEASUREMENT_ICON_PATHS, type CompetitionMeasurement } from "@uaeaf/content/athletics";
import { FOCUS, TOUCH_TARGET } from "@/components/ui/interactive";
import { BADGE, BADGE_NEUTRAL, RECESS } from "@/components/ui/surface";
import { Link } from "@/i18n/navigation";
import { isCloudinaryUrl } from "@/lib/api/cloudinary-loader";
import { cloudinarySrcSet } from "@/lib/api/cloudinary-srcset";
import { AthleticsIcon } from "./athletics-icon";
import { PILL } from "./availability-badge";

/**
 * «اختر تخصصًا واكتشف مسابقاته» — the disciplines explorer (site-01).
 *
 * ── The tabs ─────────────────────────────────────────────────────────────
 *
 * The kit's `Tabs`, which is the WAI-ARIA Tabs pattern already built: roving
 * `tabindex`, arrows that follow the reading direction, Home and End, focus
 * following selection. The panel is `role="tabpanel"`, named by its tab. The
 * design draws the seven tabs as cards; the kit's tab row is used instead of a
 * second tab component (Chapter 8 governance: existing component first), with
 * each tab carrying the discipline's icon, its name and its competition count.
 *
 * ── The panel ────────────────────────────────────────────────────────────
 *
 * - The discipline on the black identity ground (P6: the design's
 *   per-discipline gradients are off-identity), its cover above the words when
 *   it has one — above rather than behind, so the text is always on a measured
 *   ground — «غير متاح حاليًا» when no club offers it (decision 2), and the
 *   link to its full page.
 * - Its competitions as pressed/unpressed chips (the kit's `FilterChip`), and
 *   the chosen one's measurement, description and first rule. The design's
 *   «يظهر الرقم القياسي الوطني هنا…» line is removed (decision 3).
 *
 * Every string of content arrives already in the reader's language from the
 * server, so nothing but the selection is held here.
 */

export type ExplorerCompetition = {
  slug: string;
  name: string;
  measurement: CompetitionMeasurement;
  description: string | null;
  /** The first rule, the one the design prints after «القانون باختصار:». */
  rule: string | null;
};

export type ExplorerDiscipline = {
  slug: string;
  name: string;
  description: string;
  iconPath: string | null;
  isAvailableInClubs: boolean;
  cover: { url: string; alt: string; width: number; height: number } | null;
  competitions: ExplorerCompetition[];
};

const PREFIX = "discipline-explorer";

export const DisciplineExplorer = ({ disciplines }: { disciplines: readonly ExplorerDiscipline[] }) => {
  const t = useTranslations("Athletics");
  const [activeSlug, setActiveSlug] = useState(disciplines[0]?.slug ?? "");
  const [competitionSlug, setCompetitionSlug] = useState<string | null>(null);

  const active = disciplines.find((discipline) => discipline.slug === activeSlug) ?? disciplines[0];
  if (!active) return null;

  // A new tab starts on its first competition; the choice is read against the
  // tab that is open now, never one chosen under another tab.
  const competition =
    active.competitions.find((item) => item.slug === competitionSlug) ?? active.competitions[0] ?? null;

  const selectDiscipline = (slug: string) => {
    setActiveSlug(slug);
    setCompetitionSlug(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        idPrefix={PREFIX}
        label={t("hub.disciplines.tabsLabel")}
        activeId={active.slug}
        onSelect={selectDiscipline}
        items={disciplines.map((discipline) => ({
          id: discipline.slug,
          label: (
            <span className="inline-flex items-center gap-2">
              <AthleticsIcon path={discipline.iconPath} className="size-5" />
              {discipline.name}
            </span>
          ),
          count: discipline.competitions.length,
        }))}
      />

      <div
        role="tabpanel"
        id={`${PREFIX}-panel-${active.slug}`}
        aria-labelledby={`${PREFIX}-tab-${active.slug}`}
        tabIndex={0}
        className={`grid gap-6 rounded-[var(--radius-lg)] lg:grid-cols-12 xl:gap-8 ${FOCUS}`}
      >
        <Surface
          kind="ink"
          mesh
          as="div"
          className="relative flex flex-col gap-4 overflow-hidden rounded-[var(--radius-lg)] p-6 md:p-8 lg:col-span-5"
        >
          {active.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={active.cover.url}
              src={active.cover.url}
              srcSet={isCloudinaryUrl(active.cover.url) ? cloudinarySrcSet(active.cover.url, active.cover.width) : undefined}
              sizes="(min-width: 1024px) 35vw, 100vw"
              alt={active.cover.alt}
              width={active.cover.width}
              height={active.cover.height}
              loading="lazy"
              decoding="async"
              className="block aspect-[4/3] h-auto w-full rounded-[var(--radius-md)] object-cover"
            />
          ) : null}
          <h3 className="text-h3 text-[color:var(--surface-text)]">{active.name}</h3>
          {active.isAvailableInClubs ? null : (
            <span data-testid="availability-badge" className={`${PILL} self-start`}>
              {t("availability.unavailable")}
            </span>
          )}
          <p className="whitespace-pre-line text-body text-[color:var(--surface-text-muted)]">{active.description}</p>
          <div className="mt-auto pt-2">
            <Button variant="secondary" href={`/athletics/disciplines/${active.slug}`} linkComponent={Link}>
              {t("hub.disciplines.fullPage", { name: active.name })}
            </Button>
          </div>
        </Surface>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          {active.competitions.length > 0 ? (
            <>
              <h4 id={`${PREFIX}-competitions`} className="text-label text-[color:var(--color-text-secondary)]">
                {t("hub.disciplines.competitionsOf", { name: active.name })}
              </h4>
              <div role="group" aria-labelledby={`${PREFIX}-competitions`} className="flex flex-wrap gap-2">
                {active.competitions.map((item) => (
                  <FilterChip
                    key={item.slug}
                    label={item.name}
                    selected={competition?.slug === item.slug}
                    onSelect={() => setCompetitionSlug(item.slug)}
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="text-body text-[color:var(--color-text-secondary)]">{t("hub.disciplines.noCompetitions")}</p>
          )}

          {competition ? (
            <div aria-live="polite" className={`${RECESS} mt-auto flex flex-col gap-3 p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-h4 font-bold">{competition.name}</p>
                <span className={`${BADGE} ${BADGE_NEUTRAL} gap-2`}>
                  <AthleticsIcon path={MEASUREMENT_ICON_PATHS[competition.measurement] ?? null} className="size-4" />
                  {t(`measurement.${competition.measurement}`)}
                </span>
              </div>
              {competition.description ? (
                <p className="whitespace-pre-line text-body">{competition.description}</p>
              ) : null}
              {competition.rule ? (
                <p className="text-body">
                  <strong>{t("hub.disciplines.rulesLead")}</strong> {competition.rule}
                </p>
              ) : null}
              <Link
                href={`/athletics/disciplines/${active.slug}#${competition.slug}`}
                className={`inline-flex ${TOUCH_TARGET} items-center self-start text-body-sm font-semibold text-[color:var(--color-text-link)] underline underline-offset-2 ${FOCUS}`}
              >
                {t("hub.disciplines.competitionDetails", { name: competition.name })}
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
