import { useTranslations } from "next-intl";
import { SectionHeading, StepBadge } from "@uaeaf/brand-ui";
import { FOCUS, TOUCH_TARGET } from "@/components/ui/interactive";
import { Section } from "@/components/ui/section";
import { CARD } from "@/components/ui/surface";
import type { AthleticsPageLive } from "@/lib/athletics/athletics-data";
import type { AppLocale } from "@/i18n/routing";
import { ANCHOR_OFFSET, SECTION_TITLE } from "./competition-card";

/**
 * «ابدأ ممارسة اللعبة» (`#start`): the three steps the federation writes.
 *
 * Not drawn when `startSteps` is empty (contract §5: hide the block). A real
 * sequence, so an ordered list with the kit's `StepBadge` for the number — the
 * design's outlined numerals in green, black and red would be colour that
 * encodes nothing, and a lone red mark is what ADR-0098 D1 R3 rules out.
 *
 * The design links the first step to the calculator and the second to the
 * clubs. Each link is drawn only while its section is on the page, so neither
 * ever points at nothing (decision 9 for the clubs one).
 */
export const StartSteps = ({
  steps,
  agesAnchor,
  clubsAnchor,
  locale,
  ground,
}: {
  steps: NonNullable<AthleticsPageLive["startSteps"]>;
  agesAnchor: string | null;
  clubsAnchor: string | null;
  locale: AppLocale;
  ground: "base" | "sunken";
}) => {
  const t = useTranslations("Athletics.hub.start");
  const number = new Intl.NumberFormat(locale, { numberingSystem: "latn" });
  const links: (null | { href: string; label: string })[] = [
    agesAnchor ? { href: `#${agesAnchor}`, label: t("agesLink") } : null,
    clubsAnchor ? { href: `#${clubsAnchor}`, label: t("clubsLink") } : null,
  ];

  return (
    <Section id="start" labelledBy="start-heading" ground={ground} className={`py-16 md:py-20 ${ANCHOR_OFFSET}`}>
      <div className="flex flex-col gap-8">
        <SectionHeading
          title={<span id="start-heading" className={SECTION_TITLE}>{t("heading", { count: steps.length })}</span>}
          description={t("description")}
        />
        <ol className="grid list-none gap-6 p-0 lg:grid-cols-3 xl:gap-8">
          {steps.map((step, index) => {
            const link = links[index] ?? null;
            return (
              <li key={index} className={`${CARD} flex flex-col gap-3 p-6 md:p-8`}>
                <StepBadge step={number.format(index + 1)} stepLabel={t("stepLabel", { number: index + 1 })} />
                <h3 className="text-h4 font-bold">{step.title[locale]}</h3>
                <p className="whitespace-pre-line text-body text-[color:var(--color-text-secondary)]">{step.body[locale]}</p>
                {link ? (
                  <a href={link.href} className={`mt-auto inline-flex ${TOUCH_TARGET} items-center self-start text-body-sm font-bold text-[color:var(--color-text-link)] underline underline-offset-2 ${FOCUS}`}>
                    {link.label}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </Section>
  );
};
