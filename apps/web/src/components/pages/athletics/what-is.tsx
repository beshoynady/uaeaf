import { useTranslations } from "next-intl";
import { SectionHeading, StatCard } from "@uaeaf/brand-ui";
import { Section } from "@/components/ui/section";
import { isCloudinaryUrl } from "@/lib/api/cloudinary-loader";
import { cloudinarySrcSet } from "@/lib/api/cloudinary-srcset";
import type { AthleticsPageLive } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";
import { ANCHOR_OFFSET, SECTION_TITLE } from "./competition-card";

/**
 * «ما هي ألعاب القوى» (`#what-is`).
 *
 * The title and the text are the federation's (`whatIs`); the picture, when
 * there is one, sits under the text (owner decision 5) at 4:3, Chapter 8 L6
 * §M.2's ratio for general images.
 *
 * The figures beside it are computed, never typed in (plan Task 10): the
 * number of visible disciplines and of their visible competitions, from the
 * same reads the explorer makes. The founding year is the one figure an editor
 * sets (`whatIs.foundingYear`, decision 6). The clubs figure the design draws
 * stays hidden until phase 2 (decision 11). A figure of zero is not shown — it
 * would state that the federation has no disciplines.
 *
 * `StatCard`, the kit's figure, in its neutral tone: the design paints one
 * tile black and one green, and colour that encodes nothing is decoration
 * (ADR-0065 D1 R2).
 */
export const WhatIs = ({
  whatIs,
  disciplineCount,
  competitionCount,
  locale,
  ground,
}: {
  whatIs: NonNullable<AthleticsPageLive["whatIs"]>;
  disciplineCount: number;
  competitionCount: number;
  locale: AppLocale;
  ground: "base" | "sunken";
}) => {
  const t = useTranslations("Athletics.hub.whatIs");
  const number = new Intl.NumberFormat(locale, { numberingSystem: "latn" });
  const body = whatIs.body[locale]?.trim();
  const image = whatIs.image;

  const stats = [
    disciplineCount > 0 ? { value: number.format(disciplineCount), label: t("disciplines", { count: disciplineCount }) } : null,
    competitionCount > 0 ? { value: number.format(competitionCount), label: t("competitions", { count: competitionCount }) } : null,
    // A year, so no grouping separator: 1974, not 1,974.
    { value: String(whatIs.foundingYear), label: t("founded") },
  ].filter((stat): stat is { value: string; label: string } => stat !== null);

  return (
    <Section id="what-is" labelledBy="what-is-heading" ground={ground} className={`py-16 md:py-20 ${ANCHOR_OFFSET}`}>
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <SectionHeading title={<span id="what-is-heading" className={SECTION_TITLE}>{whatIs.title[locale]}</span>} />
          {body ? <p className="max-w-[68ch] whitespace-pre-line text-body-lg">{body}</p> : null}
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.url}
              srcSet={isCloudinaryUrl(image.url) ? cloudinarySrcSet(image.url, image.width) : undefined}
              sizes="(min-width: 1024px) 55vw, 100vw"
              alt={image.altText[locale] ?? ""}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
              className="block aspect-[4/3] h-auto w-full rounded-[var(--radius-lg)] object-cover"
            />
          ) : null}
        </div>
        <ul className="grid list-none grid-cols-2 gap-4 p-0 lg:col-span-5">
          {stats.map((stat) => (
            <li key={stat.label}>
              <StatCard value={stat.value} label={stat.label} className="h-full" />
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
};
