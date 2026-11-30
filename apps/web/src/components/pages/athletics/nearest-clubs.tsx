import { useLocale, useTranslations } from "next-intl";
import { SectionHeading } from "@uaeaf/brand-ui";
import { FOCUS } from "@/components/ui/interactive";
import { BADGE, BADGE_NEUTRAL, CARD } from "@/components/ui/surface";
import type { LocalizedText } from "@/lib/api/types";
import type { AppLocale } from "@/i18n/routing";

/**
 * «أقرب نادٍ» — the clubs that train a discipline (plan §2 decision 2, Task 7
 * "Produces").
 *
 * Built now and fed later. Until the clubs work (phase 2) every caller passes
 * `[]` and this renders nothing: no empty section is shown to a visitor
 * (owner decision 11), and with it go the section's anchor and its link in
 * the page's own navigation. Task 10 adds the emirate, discipline and age
 * filters, «استخدم موقعي» and the distance order inside this component.
 *
 * Each card: the club, its emirate, the disciplines and age codes it trains,
 * and the three actions the design draws — call, WhatsApp, directions —
 * each drawn only when the club has the detail it needs.
 */

export type NearestClubCard = {
  name: LocalizedText;
  emirate: LocalizedText;
  /** Discipline names as the club lists them. */
  disciplines: LocalizedText[];
  /** Age category codes, youngest first (`U14`, `U16`). */
  ageCodes: string[];
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
};

/** The design's action buttons, at the 44px target. Each state names its border
 *  width beside its colour (`surface-standard.spec.ts`). */
const ACTION =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-[color:var(--color-border-strong)] px-3 text-body-sm font-semibold hover:border-[color:var(--color-action-default)] active:border-[color:var(--color-action-default)] transition-colors duration-[var(--motion-duration-instant)]";

const digits = (value: string): string => value.replace(/[^\d+]/g, "");

/** A map app's directions to the club, or `null` without coordinates. */
const directionsUrl = (club: NearestClubCard): string | null =>
  club.latitude === null || club.longitude === null
    ? null
    : `https://www.google.com/maps/dir/?api=1&destination=${club.latitude},${club.longitude}`;

/** Only an absolute http(s) address becomes a link. */
const websiteUrl = (value: string | null): string | null => {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export const NearestClubs = ({
  clubs,
  title,
  id = "clubs",
}: {
  clubs: readonly NearestClubCard[];
  /** The section heading; the generic one from messages when omitted. */
  title?: string;
  id?: string;
}) => {
  const t = useTranslations("Athletics.clubs");
  const locale = useLocale() as AppLocale;
  if (clubs.length === 0) return null;

  const headingId = `${id}-heading`;

  return (
    <section id={id} aria-labelledby={headingId} className="flex flex-col gap-6" data-testid="nearest-clubs">
      <SectionHeading title={<span id={headingId}>{title ?? t("heading")}</span>} />
      <ul className="grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
        {clubs.map((club, index) => {
          const name = club.name[locale];
          const directions = directionsUrl(club);
          const website = websiteUrl(club.website);
          return (
            <li key={`${name}-${index}`} className={`${CARD} flex flex-col gap-4 p-5`}>
              <div className="flex flex-col gap-1">
                <h3 className="text-title font-bold">{name}</h3>
                <p className="text-body-sm text-[color:var(--color-text-secondary)]">{club.emirate[locale]}</p>
              </div>
              {club.disciplines.length > 0 || club.ageCodes.length > 0 ? (
                <ul className="flex list-none flex-wrap gap-2 p-0">
                  {club.disciplines.map((discipline) => (
                    <li key={discipline.en || discipline.ar} className={`${BADGE} ${BADGE_NEUTRAL}`}>
                      {discipline[locale]}
                    </li>
                  ))}
                  {club.ageCodes.length > 0 ? (
                    <li className={`${BADGE} ${BADGE_NEUTRAL}`}>
                      {/* The span, youngest to oldest, as the design prints it: `U14–U20`. */}
                      <bdi dir="ltr">
                        {club.ageCodes.length === 1
                          ? club.ageCodes[0]
                          : `${club.ageCodes[0]}–${club.ageCodes[club.ageCodes.length - 1]}`}
                      </bdi>
                    </li>
                  ) : null}
                </ul>
              ) : null}
              <div className="mt-auto flex flex-wrap gap-2">
                {club.phone ? (
                  <a href={`tel:${digits(club.phone)}`} className={`${ACTION} ${FOCUS}`}>
                    {t("call")}
                  </a>
                ) : null}
                {club.whatsapp ? (
                  <a
                    href={`https://wa.me/${digits(club.whatsapp).replace(/^\+/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${ACTION} ${FOCUS}`}
                  >
                    {t("whatsapp")}
                  </a>
                ) : null}
                {website ? (
                  <a href={website} target="_blank" rel="noopener noreferrer" className={`${ACTION} ${FOCUS}`}>
                    {t("website")}
                  </a>
                ) : null}
                {directions ? (
                  <a href={directions} target="_blank" rel="noopener noreferrer" className={`${ACTION} ${FOCUS}`}>
                    {t("directions")}
                  </a>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
