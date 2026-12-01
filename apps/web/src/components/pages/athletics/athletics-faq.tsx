import { useTranslations } from "next-intl";
import { SectionHeading } from "@uaeaf/brand-ui";
import { FOCUS } from "@/components/ui/interactive";
import { Section } from "@/components/ui/section";
import { CARD } from "@/components/ui/surface";
import { Link } from "@/i18n/navigation";
import type { AthleticsPageLive } from "@/lib/athletics/athletics-data";
import { JsonLd } from "@/lib/seo/json-ld";
import type { AppLocale } from "@/i18n/routing";
import { ANCHOR_OFFSET, SECTION_TITLE } from "./competition-card";

/**
 * «أسئلة شائعة» (`#faq`): the federation's questions, each a native
 * `<details>` — keyboard and screen-reader behaviour for free, and it works
 * without JavaScript. The first one opens, as the design draws it.
 *
 * `FAQPage` structured data describes exactly the questions printed here and
 * nothing else (Chapter 14 §4).
 *
 * From `lg`, the heading takes four of twelve columns and the questions eight
 * (Chapter 5 ADR-0008); below it they stack.
 */
export const AthleticsFaq = ({
  faq,
  locale,
  ground,
}: {
  faq: NonNullable<AthleticsPageLive["faq"]>;
  locale: AppLocale;
  ground: "base" | "sunken";
}) => {
  const t = useTranslations("Athletics.hub.faq");

  return (
    <Section id="faq" labelledBy="faq-heading" ground={ground} className={`py-16 md:py-20 ${ANCHOR_OFFSET}`}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          inLanguage: locale,
          mainEntity: faq.map((item) => ({
            "@type": "Question",
            name: item.question[locale],
            acceptedAnswer: { "@type": "Answer", text: item.answer[locale] },
          })),
        }}
      />
      <div className="grid gap-6 lg:grid-cols-12 xl:gap-8">
        <div className="lg:col-span-4">
          <SectionHeading
            title={<span id="faq-heading" className={SECTION_TITLE}>{t("heading")}</span>}
            description={t.rich("contact", {
              link: (chunks) => (
                <Link href="/contact" className={`font-semibold text-[color:var(--color-text-link)] underline underline-offset-2 ${FOCUS}`}>
                  {chunks}
                </Link>
              ),
            })}
          />
        </div>
        <div className="flex flex-col gap-3 lg:col-span-8">
          {faq.map((item, index) => (
            <details key={item.id} open={index === 0} className={`${CARD} group`}>
              <summary
                className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-md)] px-5 py-4 text-body font-bold [&::-webkit-details-marker]:hidden ${FOCUS}`}
              >
                {item.question[locale]}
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
              <p className="whitespace-pre-line px-5 pb-5 text-body text-[color:var(--color-text-secondary)]">
                {item.answer[locale]}
              </p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
};
