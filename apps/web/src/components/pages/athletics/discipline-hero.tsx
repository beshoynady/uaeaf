import Image from "next/image";
import { useTranslations } from "next-intl";
import { PageHero } from "@uaeaf/brand-ui";
import { HeroTitle } from "@/components/pages/albums/hero-title";
import { isCloudinaryUrl } from "@/lib/api/cloudinary-loader";
import { cloudinarySrcSet } from "@/lib/api/cloudinary-srcset";
import { isExternalMedia } from "@/lib/api/media";
import type { PublicImage } from "@/lib/api/types";
import { gendersOf, measurementsOf, type DisciplineDetail } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";
import { AvailabilityBadge, PILL } from "./availability-badge";

/**
 * A discipline's hero.
 *
 * The kit's `PageHero`, as the season page opens: with a cover image the hero
 * is the photograph under the kit's measured scrim; without one it is the
 * black identity band (ink, mesh, tricolour edge). That is plan §2 item 10 and
 * P6's default — the design's blue gradient and its per-discipline purple,
 * brown and olive grounds are off-identity and are not drawn. `BrandStreaks`
 * comes from `PageHero` itself, in its corner placement, which never mirrors
 * and never runs under the text.
 *
 * The design's cover "card" beside the text becomes the hero's ground: the
 * kit has one photographic composition (ADR-0100, the hero follows the
 * picture), and a second one for this page would be a new variant.
 *
 * Below the description: the number of competitions, the measurement(s), the
 * genders, and «غير متاح حاليًا» when no club offers the discipline yet.
 */

/** `heroPhotoSlot` for a `PublicImage` — the same two branches
 *  (`components/ui/hero-photo.tsx`): a Cloudinary file as a plain `<img>` with
 *  the CDN's `srcSet`, anything else through `next/image`. It is the largest
 *  contentful paint, so it is neither lazy nor async. */
const CoverPhoto = ({ image, locale }: { image: PublicImage; locale: AppLocale }) =>
  isCloudinaryUrl(image.url) ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      srcSet={cloudinarySrcSet(image.url, image.width)}
      sizes="100vw"
      alt={image.altText[locale] ?? ""}
      fetchPriority="high"
    />
  ) : (
    <Image
      src={image.url}
      alt={image.altText[locale] ?? ""}
      fill
      priority
      unoptimized={isExternalMedia(image.url)}
      sizes="100vw"
    />
  );

export const DisciplineHero = ({
  discipline,
  locale,
}: {
  discipline: DisciplineDetail;
  locale: AppLocale;
}) => {
  const tNav = useTranslations("Nav");
  const tPages = useTranslations("Pages");
  const t = useTranslations("Athletics");
  const name = discipline.name[locale];
  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  const count = discipline.competitions.length;
  const measurements = measurementsOf(discipline.competitions).map((measurement) => t(`measurement.${measurement}`));
  const genders = gendersOf(discipline.competitions).map((gender) => t(`gender.${gender}`));

  return (
    <PageHero
      // Display XL, the same title role as /athletics: the kit's title rule sets
      // a colour only. The design's 72/44px have no token (Discipline.dc.html:94).
      title={
        <span className="block text-display-xl">
          <HeroTitle>{name}</HeroTitle>
        </span>
      }
      description={discipline.description[locale]?.trim() || undefined}
      media={discipline.coverImage ? <CoverPhoto image={discipline.coverImage} locale={locale} /> : undefined}
      breadcrumb={[
        { label: tNav("home"), href: `/${locale}` },
        { label: tNav("athletics"), href: `/${locale}/athletics` },
        { label: tPages("disciplines"), href: `/${locale}/athletics#disciplines` },
        { label: name },
      ]}
      breadcrumbLabel={tPages("breadcrumbLabel")}
      slot={
        // No competitions means no measurement or gender either, so an
        // available discipline without competitions has nothing to list.
        count === 0 && discipline.isAvailableInClubs ? undefined : (
          <ul className="flex flex-wrap items-center gap-2" data-testid="discipline-hero-facts">
            {count > 0 ? <li className={PILL}>{t("discipline.competitionCount", { count })}</li> : null}
            {measurements.length > 0 ? (
              <li className={PILL}>{t("discipline.measurementSummary", { value: list.format(measurements) })}</li>
            ) : null}
            {genders.length > 0 ? <li className={PILL}>{list.format(genders)}</li> : null}
            <AvailabilityBadge isAvailableInClubs={discipline.isAvailableInClubs} as="li" />
          </ul>
        )
      }
    />
  );
};
