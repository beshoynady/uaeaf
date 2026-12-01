import Image from "next/image";
import { useTranslations } from "next-intl";
import { BrandAccentBar, BrandStreaks, Surface } from "@uaeaf/brand-ui";
import { HeroTitle } from "@/components/pages/albums/hero-title";
import { isCloudinaryUrl } from "@/lib/api/cloudinary-loader";
import { cloudinarySrcSet } from "@/lib/api/cloudinary-srcset";
import { isExternalMedia } from "@/lib/api/media";
import type { PublicImage } from "@/lib/api/types";
import { SECTION_ANCHOR, type AthleticsSectionKey } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";

/**
 * The `/athletics` hero (site-01).
 *
 * ── Why this is not `<PageHero>` ─────────────────────────────────────────
 *
 * Owner decision 10 keeps the design's running-track drawing in this hero, in
 * a neutral colour from the tokens and with no red (ADR-0065 D1 R2, ADR-0098
 * D1 R3). `PageHero` has no layer for a page's own drawing, and the kit may
 * not be edited in this task, so the hero is `PageHero`'s own markup — the
 * same `Surface kind="ink"` with its mesh, the same `brand-page-hero*`
 * classes (and so the same type, measure, entrance and photo scrim), the same
 * corner `BrandStreaks` and the same tricolour foot — with the track drawn as
 * one more layer behind the body. Recorded for the Lead as a kit gap.
 *
 * ── The identity, not the design's blue ─────────────────────────────────
 *
 * Plan §2 item 10: the blue ground becomes the black identity band, and the
 * design's green and red discs are not drawn (the mesh is the kit's own
 * green/red tint). With a hero image the picture becomes the ground under the
 * kit's measured scrim (ADR-0100), and the track still runs across its foot.
 *
 * The track is lines and one low fill in `--surface-text` — white on ink and
 * on the photograph — at the two mesh opacities. It sits behind the text
 * (`z-index: -1`, as `__track` does, and after the picture so it is drawn
 * over it) and is `aria-hidden`. It is a physical
 * drawing of a bend and does not mirror; nor do the streaks.
 *
 * Under the description: a row of links to the sections that are drawn, in
 * the order they print. The clubs link goes with the clubs section (decision
 * 9) and the ages link with the ages section (Review Focus 2).
 *
 * Each link wears the kit FilterChip's own classes (`brand-filter-chip
 * brand-ring`, label in `brand-filter-chip__label`), per the owner decision
 * of 2026-11-30, "chips in /athletics" (same basis as conflict 10: ADR-0065
 * D1 R2, ADR-0098 D1 R3, neutral register): every hero chip is identical and
 * neutral — the `--surface-border` ring at rest — and hover, focus and the
 * focus-visible ring are the kit's own states from `controls.css`, with no
 * colour written here. They are links, never selected, so no `aria-pressed`
 * and never the chip's green selected state.
 */

const TrackArt = () => (
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 1440 600"
    preserveAspectRatio="xMidYMax slice"
    className="pointer-events-none absolute inset-0 -z-1 size-full text-[color:var(--surface-text)]"
  >
    <path d="M-40 600 Q520 250 1480 430 L1480 600 Z" fill="currentColor" className="opacity-[var(--opacity-mesh-subtle)]" />
    <g fill="none" stroke="currentColor" strokeWidth="2" className="opacity-[var(--opacity-mesh-strong)]">
      <path d="M-40 640 Q520 290 1480 470" />
      <path d="M-40 690 Q520 340 1480 520" />
      <path d="M-40 740 Q520 390 1480 570" />
    </g>
  </svg>
);

/** The hero picture, as `hero-photo.tsx` draws one; the largest contentful
 *  paint, so neither lazy nor async. */
const HeroPicture = ({ image, locale }: { image: PublicImage; locale: AppLocale }) =>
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

export const AthleticsHero = ({
  title,
  description,
  image,
  sections,
  locale,
}: {
  title: string;
  description: string | undefined;
  image: PublicImage | null;
  /** The sections that are drawn, in print order. */
  sections: readonly AthleticsSectionKey[];
  locale: AppLocale;
}) => {
  const tNav = useTranslations("Nav");
  const tPages = useTranslations("Pages");
  const t = useTranslations("Athletics.hub");

  return (
    <Surface
      kind="ink"
      mesh
      className={["brand-page-hero", image ? "brand-page-hero--photo" : null].filter(Boolean).join(" ")}
    >
      {image ? (
        <div className="brand-page-hero__media" aria-hidden="true">
          <HeroPicture image={image} locale={locale} />
          <span className="brand-page-hero__expose" />
        </div>
      ) : (
        <div className="brand-page-hero__track" aria-hidden="true" />
      )}
      <TrackArt />
      <BrandStreaks placement="corner" />

      <div className="brand-page-hero__body brand-container">
        <nav aria-label={tPages("breadcrumbLabel")} className="brand-page-hero__breadcrumb brand-page-hero__line">
          <ol>
            <li>
              <a href={`/${locale}`}>{tNav("home")}</a>
            </li>
            <li>
              <span aria-current="page">{tNav("athletics")}</span>
            </li>
          </ol>
        </nav>

        {/* Display XL: the design's 64px title (Learn.dc.html:79) is that token.
            The kit's title rule sets a colour only. */}
        <h1 className="brand-page-hero__title brand-page-hero__reveal text-display-xl">
          <span className="brand-page-hero__line">
            <HeroTitle>{title}</HeroTitle>
          </span>
        </h1>
        {description ? (
          <p className="brand-page-hero__description brand-page-hero__reveal">
            <span className="brand-page-hero__line">{description}</span>
          </p>
        ) : null}

        {sections.length > 1 ? (
          <nav aria-label={t("sectionsNav")} className="brand-page-hero__slot">
            <ul className="flex list-none flex-wrap gap-2 p-0">
              {sections.map((key) => (
                <li key={key}>
                  <a href={`#${SECTION_ANCHOR[key]}`} className="brand-filter-chip brand-ring">
                    <span className="brand-filter-chip__label">{t(`anchors.${key}`)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <BrandAccentBar className="brand-page-hero__edge" />
    </Surface>
  );
};
