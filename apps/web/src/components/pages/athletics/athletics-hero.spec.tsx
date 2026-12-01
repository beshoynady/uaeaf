import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";
import type { DisciplineDetail } from "@/lib/athletics/athletics-data";
import { AthleticsHero } from "./athletics-hero";
import { DisciplineHero } from "./discipline-hero";

/** Both athletics heroes set their title at Display XL: the kit's hero title
 *  has a colour and no size, so without it the heading prints at body size. */

const text = (ar: string, en: string) => ({ ar, en });

const DISCIPLINE: DisciplineDetail = {
  id: "d1",
  slug: "jumps",
  name: text("الوثب", "Jumps"),
  description: text("وصف", "About"),
  iconKey: "jumps",
  isInternationallyCertified: true,
  isAvailableInClubs: true,
  coverImage: null,
  about: null,
  seo: { metaTitle: null, metaDescription: null, ogImage: null },
  competitions: [],
  publishedAt: "2026-12-01T00:00:00.000Z",
};

describe("athletics hero titles", () => {
  it("sets the /athletics title at Display XL", () => {
    renderWithIntl(<AthleticsHero title="تعرّف على ألعاب القوى" description={undefined} image={null} sections={[]} locale="ar" />);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("text-display-xl");
  });

  it("sets a discipline's title at Display XL", () => {
    renderWithIntl(<DisciplineHero discipline={DISCIPLINE} locale="ar" />);
    expect(screen.getByRole("heading", { level: 1 }).querySelector(".text-display-xl")).not.toBeNull();
  });
});
