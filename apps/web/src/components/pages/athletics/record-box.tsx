import { useTranslations } from "next-intl";
import { FOCUS, TOUCH_TARGET } from "@/components/ui/interactive";
import { RECESS } from "@/components/ui/surface";
import { groupRecords, type CompetitionRecordPublic } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";

/**
 * A competition's records (owner decision 3): the World record and the
 * Emirati one (scope `National`), for men and for women, on every breakpoint.
 *
 * - Only the records that exist are printed; a competition with none draws no
 *   box at all.
 * - No «يظهر هنا لما نظام الأرقام القياسية يتبني» line and no «بانتظار
 *   التأكيد» marker — the design's placeholder text is retired by the same
 *   decision.
 * - The mark is printed `dir="ltr"`: `9.58`, `2:01:09` and `8.95 m` read left
 *   to right in both languages.
 *
 * The mark takes an existing text style (`text-title`, bold as the season
 * pager's names are), per P10's default while the numeric display role is an
 * open design-system gap (CLAUDE.md §7).
 */

/** Calendar date, Latin digits in both languages (Chapter 19 §5). The stored
 *  value is a day, so it is formatted in UTC and never shifts by a zone. */
const formatRecordDate = (value: string, locale: AppLocale): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(date);
};

/** Only an absolute http(s) address becomes a link. */
const safeSource = (url: string | null): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export const RecordBox = ({
  records,
  competitionName,
  locale,
  className,
}: {
  records: readonly CompetitionRecordPublic[];
  /** Names the box for a screen reader, which meets several of them on a page. */
  competitionName: string;
  locale: AppLocale;
  className?: string;
}) => {
  const t = useTranslations("Athletics");
  const groups = groupRecords(records);
  if (groups.length === 0) return null;

  return (
    <section
      aria-label={t("records.label", { name: competitionName })}
      data-testid="record-box"
      className={`${RECESS} flex flex-col gap-5 p-5${className ? ` ${className}` : ""}`}
    >
      {groups.map((group) => (
        <div key={group.scope} className="flex flex-col gap-3">
          <h4 className="text-label text-[color:var(--color-text-secondary)]">{t(`records.scope.${group.scope}`)}</h4>
          <ul className="flex list-none flex-col gap-3 p-0">
            {group.records.map((record) => {
              const date = record.date ? formatRecordDate(record.date, locale) : null;
              const place = record.place?.[locale]?.trim();
              const source = safeSource(record.sourceUrl);
              return (
                <li key={`${record.scope}-${record.gender}`} className="flex items-start justify-between gap-4">
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-body-sm font-bold">{t(`gender.${record.gender}`)}</span>
                    <span className="text-body-sm">{record.athleteName[locale]}</span>
                    {place || date ? (
                      <span className="text-caption text-[color:var(--color-text-secondary)]">
                        {place}
                        {place && date ? t("records.separator") : null}
                        {date && record.date ? <time dateTime={record.date}>{date}</time> : null}
                      </span>
                    ) : null}
                    {source ? (
                      <a
                        href={source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex ${TOUCH_TARGET} items-center text-caption text-[color:var(--color-text-link)] underline underline-offset-2 ${FOCUS}`}
                      >
                        {t("records.source")}
                        <span className="brand-visually-hidden">
                          {" "}
                          {t("records.sourceContext", {
                            scope: t(`records.scope.${group.scope}`),
                            gender: t(`gender.${record.gender}`),
                          })}
                        </span>
                      </a>
                    ) : null}
                  </span>
                  <span dir="ltr" className="shrink-0 text-title font-bold tabular-nums">
                    {record.mark}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
};
