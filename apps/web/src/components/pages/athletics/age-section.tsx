import { useTranslations } from "next-intl";
import { SectionHeading, TableHeader } from "@uaeaf/brand-ui";
import { birthRangeOf, type AgeBasis } from "@uaeaf/content/athletics";
import { Section } from "@/components/ui/section";
import { CARD } from "@/components/ui/surface";
import type { AgeCategorySetPublic } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";
import { AgeCalculator, type CalculatorCategory } from "./age-calculator";
import { ANCHOR_OFFSET, SECTION_TITLE } from "./competition-card";
import { BornRange, type BornText } from "./born-range";

/**
 * «الفئات العمرية» (`#ages`): the current season's published categories and
 * the calculator beside them.
 *
 * Drawn only when `GET /age-category-sets/public/current` answers a set with
 * at least one category; with no current season, no set or nothing Live the
 * section — and its link in the hero — is not drawn (Review Focus 2). The page
 * decides that; this component is only ever given a set.
 *
 * Each category's birth window comes from the shared `birthRangeOf`, so the
 * table and the calculator cannot disagree. From `lg`, seven of twelve columns
 * for the table and five for the calculator (Chapter 5 ADR-0008); below it
 * they stack, the table first, as the section reads.
 */

const YEAR_START = /-01-01$/;
const YEAR_END = /-12-31$/;

/** Calendar day, Latin digits (Chapter 19 §5), never shifted by a zone. */
const formatDay = (iso: string, locale: AppLocale): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(Date.UTC(y, m - 1, d)));
};

/** A category's birth window as words: whole years as years, otherwise dates. */
export const bornTextOf = (
  basis: AgeBasis,
  row: CalculatorCategory | AgeCategorySetPublic["categories"][number],
  referenceDate: string | null,
  locale: AppLocale,
): BornText => {
  const { from, to } = birthRangeOf(basis, row, referenceDate);
  if (from !== null && to !== null && YEAR_START.test(from) && YEAR_END.test(to)) {
    const first = from.slice(0, 4);
    const last = to.slice(0, 4);
    return { kind: "years", text: first === last ? first : `${first}–${last}` };
  }
  if (from !== null && to !== null) return { kind: "between", from: formatDay(from, locale), to: formatDay(to, locale) };
  if (from !== null) return { kind: "from", from: formatDay(from, locale) };
  if (to !== null) return { kind: "until", to: formatDay(to, locale) };
  return { kind: "any" };
};

const CELL = "px-5 py-4 text-start";

export const AgeSection = ({
  set,
  seasonName,
  currentYear,
  clubsAnchor,
  locale,
  ground,
}: {
  set: AgeCategorySetPublic;
  seasonName: string | null;
  currentYear: number;
  clubsAnchor: string | null;
  locale: AppLocale;
  ground: "base" | "sunken";
}) => {
  const t = useTranslations("Athletics.hub.ages");

  const categories: CalculatorCategory[] = set.categories.map((category) => ({
    code: category.code,
    minAge: category.minAge,
    maxAge: category.maxAge,
    bornFrom: category.bornFrom,
    bornTo: category.bornTo,
    name: category.name[locale],
    born: bornTextOf(set.basis, category, set.referenceDate, locale),
  }));

  return (
    <Section id="ages" labelledBy="ages-heading" ground={ground} className={`py-16 md:py-20 ${ANCHOR_OFFSET}`}>
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <SectionHeading
            title={<span id="ages-heading" className={SECTION_TITLE}>{seasonName ? t("heading", { season: seasonName }) : t("headingCurrent")}</span>}
            description={t("description")}
          />
          {/* A table: the categories are compared across three columns, and a
              screen reader announces each cell with its column. Scrolls inside
              its own box on the narrowest screens rather than the page. */}
          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full border-collapse text-body">
              <caption className="brand-visually-hidden">
                {seasonName ? t("heading", { season: seasonName }) : t("headingCurrent")}
              </caption>
              <TableHeader>
                <tr>
                  <th scope="col" className={`${CELL} font-bold`}>
                    {t("columns.name")}
                  </th>
                  <th scope="col" className={`${CELL} font-bold`}>
                    {t("columns.code")}
                  </th>
                  <th scope="col" className={`${CELL} font-bold`}>
                    {t("columns.born")}
                  </th>
                </tr>
              </TableHeader>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.code} className="border-t border-[color:var(--color-border-default)]">
                    <th scope="row" className={`${CELL} font-bold`}>
                      {category.name}
                    </th>
                    <td className={CELL}>
                      <bdi dir="ltr" className="font-bold">
                        {category.code}
                      </bdi>
                    </td>
                    <td className={`${CELL} tabular-nums`}>
                      <BornRange born={category.born} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="lg:sticky lg:top-[calc(var(--header-height)+var(--space-8))] lg:col-span-5">
          <AgeCalculator
            basis={set.basis}
            referenceDate={set.referenceDate}
            categories={categories}
            seasonName={seasonName}
            currentYear={currentYear}
            clubsAnchor={clubsAnchor}
          />
        </div>
      </div>
    </Section>
  );
};
