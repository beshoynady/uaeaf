"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, SectionHeading } from "@uaeaf/brand-ui";
import { FOCUS } from "@/components/ui/interactive";
import { BADGE, BADGE_NEUTRAL, CARD, FIELD_EDGE } from "@/components/ui/surface";
import type { LocalizedText } from "@/lib/api/types";
import type { AppLocale } from "@/i18n/routing";
import { ANCHOR_OFFSET, SECTION_TITLE } from "./competition-card";

/**
 * «أقرب نادٍ» — the clubs that train a discipline (plan §2 decision 2).
 *
 * Built now and fed later. Until the clubs work (phase 2) every caller passes
 * `[]` and this renders nothing: no empty section is shown to a visitor
 * (owner decision 11), and with it go the section's anchor and every link to
 * it (decision 9).
 *
 * Inside: the emirate, discipline and age-category filters, derived from the
 * clubs given (so no option ever leads to nothing), and «استخدم موقعي», which
 * asks the browser for the position once, orders the clubs by straight-line
 * distance and prints it. The position stays in this component's state — not
 * stored, not sent. Refused, failed or unsupported, the list stays as it was
 * with a sentence saying why.
 *
 * Each card: the club, its emirate, the disciplines and age codes it trains,
 * and the actions the design draws — call, WhatsApp, directions — each drawn
 * only when the club has the detail it needs.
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

const SELECT = `field-control min-h-11 w-full ${FIELD_EDGE} ${FOCUS}`;

const ALL = "";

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

/** A localised name's stable key: the English, or the Arabic when there is none. */
const keyOf = (text: LocalizedText): string => text.en || text.ar;

/** Distinct options, by key, in the order the clubs first name them. */
const optionsOf = (texts: readonly LocalizedText[]): LocalizedText[] => {
  const seen = new Map<string, LocalizedText>();
  for (const text of texts) if (!seen.has(keyOf(text))) seen.set(keyOf(text), text);
  return [...seen.values()];
};

/** Great-circle distance in kilometres (haversine). */
const distanceKm = (from: { latitude: number; longitude: number }, club: NearestClubCard): number | null => {
  if (club.latitude === null || club.longitude === null) return null;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(club.latitude - from.latitude);
  const dLon = radians(club.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.latitude)) * Math.cos(radians(club.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

type Position = { latitude: number; longitude: number };
type Locating = "idle" | "locating" | "located" | "denied" | "unavailable";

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
  const fieldId = useId();
  const [emirate, setEmirate] = useState(ALL);
  const [discipline, setDiscipline] = useState(ALL);
  const [ageCode, setAgeCode] = useState(ALL);
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState<Locating>("idle");

  // Hooks above, the early return below: nothing to show is nothing drawn.
  if (clubs.length === 0) return null;

  const headingId = `${id}-heading`;
  const number = new Intl.NumberFormat(locale, { numberingSystem: "latn", maximumFractionDigits: 1 });

  const emirates = optionsOf(clubs.map((club) => club.emirate));
  const disciplines = optionsOf(clubs.flatMap((club) => club.disciplines));
  const ageCodes = [...new Set(clubs.flatMap((club) => club.ageCodes))];

  const shown = clubs
    .filter((club) => emirate === ALL || keyOf(club.emirate) === emirate)
    .filter((club) => discipline === ALL || club.disciplines.some((item) => keyOf(item) === discipline))
    .filter((club) => ageCode === ALL || club.ageCodes.includes(ageCode))
    .map((club) => ({ club, km: position ? distanceKm(position, club) : null }))
    // A club with no coordinates keeps its place after every club with one.
    .sort((a, b) => (a.km ?? Number.POSITIVE_INFINITY) - (b.km ?? Number.POSITIVE_INFINITY));

  const locate = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocating("unavailable");
      return;
    }
    setLocating("locating");
    navigator.geolocation.getCurrentPosition(
      (found) => {
        setPosition({ latitude: found.coords.latitude, longitude: found.coords.longitude });
        setLocating("located");
      },
      (error) => setLocating(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const select = (
    key: "emirate" | "discipline" | "ageCategory",
    value: string,
    onChange: (next: string) => void,
    allLabel: string,
    options: { value: string; label: string }[],
  ) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${fieldId}-${key}`} className="text-body-sm font-semibold">
        {t(key)}
      </label>
      <select id={`${fieldId}-${key}`} value={value} onChange={(event) => onChange(event.target.value)} className={SELECT}>
        <option value={ALL}>{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <section id={id} aria-labelledby={headingId} className={`flex flex-col gap-6 ${ANCHOR_OFFSET}`} data-testid="nearest-clubs">
      <SectionHeading title={<span id={headingId} className={SECTION_TITLE}>{title ?? t("heading")}</span>} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:items-end">
        {select(
          "emirate",
          emirate,
          setEmirate,
          t("allEmirates"),
          emirates.map((item) => ({ value: keyOf(item), label: item[locale] })),
        )}
        {select(
          "discipline",
          discipline,
          setDiscipline,
          t("allDisciplines"),
          disciplines.map((item) => ({ value: keyOf(item), label: item[locale] })),
        )}
        {select(
          "ageCategory",
          ageCode,
          setAgeCode,
          t("allCategories"),
          ageCodes.map((code) => ({ value: code, label: code })),
        )}
        <Button variant="secondary" onClick={locate} disabled={locating === "locating"}>
          {locating === "locating" ? t("locating") : t("useLocation")}
        </Button>
      </div>

      <p aria-live="polite" className="text-body-sm text-[color:var(--color-text-secondary)]">
        {t("count", { count: shown.length })}
        {locating === "located" ? ` ${t("located")}` : null}
        {locating === "denied" ? ` ${t("denied")}` : null}
        {locating === "unavailable" ? ` ${t("unavailable")}` : null}
      </p>

      {shown.length === 0 ? (
        <p className="text-body">{t("noMatch")}</p>
      ) : (
        <ul className="grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ club, km }, index) => {
            const name = club.name[locale];
            const directions = directionsUrl(club);
            const website = websiteUrl(club.website);
            return (
              <li key={`${name}-${index}`} className={`${CARD} flex flex-col gap-4 p-5`}>
                <div className="flex flex-col gap-1">
                  <h3 className="text-title font-bold">{name}</h3>
                  <p className="text-body-sm text-[color:var(--color-text-secondary)]">
                    {club.emirate[locale]}
                    {km !== null ? (
                      <>
                        {t("separator")}
                        <span className="tabular-nums">{t("km", { value: number.format(km) })}</span>
                      </>
                    ) : null}
                  </p>
                </div>
                {club.disciplines.length > 0 || club.ageCodes.length > 0 ? (
                  <ul className="flex list-none flex-wrap gap-2 p-0">
                    {club.disciplines.map((item) => (
                      <li key={keyOf(item)} className={`${BADGE} ${BADGE_NEUTRAL}`}>
                        {item[locale]}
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
      )}

      <p className="text-caption text-[color:var(--color-text-secondary)]">{t("privacy")}</p>
    </section>
  );
};
