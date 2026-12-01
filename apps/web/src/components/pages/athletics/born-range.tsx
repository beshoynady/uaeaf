import { useTranslations } from "next-intl";

/**
 * A category's birth window, ready to print. Computed on the server
 * (`bornTextOf` in `age-section.tsx`) so the table and the calculator print
 * the same words.
 *
 * Whole calendar years print as years — `2010–2011`, isolated LTR so the
 * range does not reverse inside Arabic. Anything else prints as dates.
 */
export type BornText =
  | { kind: "years"; text: string }
  | { kind: "between"; from: string; to: string }
  | { kind: "from"; from: string }
  | { kind: "until"; to: string }
  | { kind: "any" };

export const BornRange = ({ born }: { born: BornText }) => {
  const t = useTranslations("Athletics.hub.ages.born");
  switch (born.kind) {
    case "years":
      return <bdi dir="ltr">{born.text}</bdi>;
    case "between":
      return <>{t("between", { from: born.from, to: born.to })}</>;
    case "from":
      return <>{t("from", { from: born.from })}</>;
    case "until":
      return <>{t("until", { to: born.to })}</>;
    default:
      return <>{t("any")}</>;
  }
};
