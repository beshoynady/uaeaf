import { useTranslations } from "next-intl";
import { MEASUREMENT_ICON_PATHS } from "@uaeaf/content/athletics";
import { isCloudinaryUrl } from "@/lib/api/cloudinary-loader";
import { cloudinarySrcSet } from "@/lib/api/cloudinary-srcset";
import { FOCUS } from "@/components/ui/interactive";
import { BADGE, BADGE_NEUTRAL, CARD } from "@/components/ui/surface";
import type { CompetitionPublic } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";
import { AthleticsIcon } from "./athletics-icon";
import { RecordBox } from "./record-box";

/**
 * One competition (site-02 desktop, site-03 mobile).
 *
 * - The article carries `id={slug}`, so `/athletics/disciplines/jumps#long-jump`
 *   opens on it; the scroll margin clears the sticky site header (the
 *   committee page's `ANCHOR_OFFSET`).
 * - From `lg`, seven of the card's twelve columns hold the words and five the
 *   picture with the record box under it (Chapter 5 ADR-0008, the 12-column grid; 12 effective columns from §5.2's `lg` row).
 *   Below `lg` it is one column: the picture first, as the phone design draws
 *   it, then the words, then the records.
 * - The rules are open from `lg` and folded below it into a native
 *   `<details>`, as the phone design draws them. The list is written twice
 *   and each copy is `display: none` at the other size, so neither a reader
 *   nor a screen reader meets it twice; native `<details>` keeps it working
 *   without JavaScript.
 * - The picture is cropped to 4:3, Chapter 8 L6 §M.2's ratio for general
 *   images, so its box is reserved before it loads.
 * - No picture and no records: no placeholder is drawn and the words take the
 *   whole card.
 */

/** The committee page's anchor offset: clears the sticky header with room. */
export const ANCHOR_OFFSET = "scroll-mt-[calc(var(--header-height)+var(--space-16))]";

/** Section title at the H2 role (Chapter 4 §Type scale); the kit's
 *  `SectionHeading` sets a colour only. */
export const SECTION_TITLE = "block text-h2";

const RULES_LIST =
  "flex list-disc flex-col gap-2 text-body marker:text-[color:var(--color-text-secondary)]";

export const CompetitionCard = ({
  competition,
  locale,
}: {
  competition: CompetitionPublic;
  locale: AppLocale;
}) => {
  const t = useTranslations("Athletics");
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const name = competition.name[locale];
  const titleId = `${competition.slug}-title`;
  const description = competition.description?.[locale]?.trim();
  const rules = competition.rules.map((rule) => rule[locale]?.trim()).filter((rule): rule is string => Boolean(rule));
  const genders = competition.genders.map((gender) => t(`gender.${gender}`));
  const hasRecords = competition.records.some((record) => record.mark.trim() !== "");
  const image = competition.image;
  const hasAside = image !== null || hasRecords;

  return (
    <article
      id={competition.slug}
      aria-labelledby={titleId}
      className={`${CARD} ${ANCHOR_OFFSET} grid gap-6 p-6 md:p-8 ${hasAside ? "lg:grid-cols-12 xl:gap-8" : ""}`}
    >
      <div className={`flex min-w-0 flex-col gap-4 ${hasAside ? "lg:col-span-7 lg:row-span-2" : ""}`}>
        <h3 id={titleId} className="text-h3">
          {name}
        </h3>

        <ul className="flex list-none flex-wrap items-center gap-2 p-0">
          <li className={`${BADGE} ${BADGE_NEUTRAL} gap-2`}>
            <AthleticsIcon path={MEASUREMENT_ICON_PATHS[competition.measurement] ?? null} className="size-4" />
            {t(`measurement.${competition.measurement}`)}
          </li>
          {genders.length > 0 ? <li className={`${BADGE} ${BADGE_NEUTRAL}`}>{list.format(genders)}</li> : null}
          {competition.minAgeCategoryCode ? (
            <li className={`${BADGE} ${BADGE_NEUTRAL}`}>
              {t.rich("competition.ageFrom", {
                code: competition.minAgeCategoryCode,
                // A code such as `U16` keeps its Latin order inside Arabic.
                ltr: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
              })}
            </li>
          ) : null}
        </ul>

        {description ? <p className="whitespace-pre-line text-body-lg">{description}</p> : null}

        {rules.length > 0 ? (
          <>
            <div className="hidden flex-col gap-3 lg:flex">
              <h4 className="text-label text-[color:var(--color-text-secondary)]">{t("competition.rulesHeading")}</h4>
              <ul className={`${RULES_LIST} ps-5`}>
                {rules.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ul>
            </div>
            <details className="group rounded-[var(--radius-md)] border border-[color:var(--color-border-strong)] lg:hidden">
              <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-body-sm font-bold [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                {t("competition.rulesHeading")}
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                  className="size-5 shrink-0 transition-transform duration-[var(--motion-duration-fast)] group-open:rotate-45"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </summary>
              <ul className={`${RULES_LIST} pe-4 pb-4 ps-9`}>
                {rules.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ul>
            </details>
          </>
        ) : null}
      </div>

      {image ? (
        <div className="order-first overflow-hidden rounded-[var(--radius-md)] lg:order-none lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.url}
            srcSet={isCloudinaryUrl(image.url) ? cloudinarySrcSet(image.url, image.width) : undefined}
            sizes="(min-width: 1024px) 30vw, 100vw"
            alt={image.altText[locale] ?? ""}
            width={image.width}
            height={image.height}
            loading="lazy"
            decoding="async"
            className="block aspect-[4/3] h-auto w-full object-cover"
          />
        </div>
      ) : null}

      {hasRecords ? (
        <RecordBox
          records={competition.records}
          competitionName={name}
          locale={locale}
          className={`self-start ${image ? "lg:col-span-5 lg:col-start-8" : "lg:col-span-5 lg:col-start-8 lg:row-start-1"}`}
        />
      ) : null}
    </article>
  );
};
