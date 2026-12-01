import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render";
import type { AthleticsSectionKey } from "@/lib/admin/athletics/athletics-page-draft";
import { PageSectionOrder } from "./page-section-order";

/**
 * Section 3 of the athletics page editor (Task 9, dash-06): the hero is fixed,
 * and the clubs section is locked one way until Phase 2 (plan decision 2).
 */

const ORDER: AthleticsSectionKey[] = ["whatIs", "disciplines", "ages", "start", "clubs", "faq"];

const mount = (hidden: AthleticsSectionKey[], onChange = vi.fn()) => {
  renderWithIntl(<PageSectionOrder order={ORDER} hidden={hidden} disabled={false} onChange={onChange} />);
  return onChange;
};

const clubsSwitch = () => screen.getByRole("switch", { name: "إظهار ابحث عن أقرب نادي" });

describe("PageSectionOrder — the hero", () => {
  it("is drawn first and always shown, with no switch and no move buttons", () => {
    mount(["clubs"]);

    expect(screen.getByText("دايمًا ظاهر")).toBeInTheDocument();
    // Six section switches and none for the hero.
    expect(screen.getAllByRole("switch")).toHaveLength(6);
    expect(screen.queryByRole("switch", { name: "إظهار الهيرو" })).toBeNull();
    expect(screen.queryByRole("button", { name: /الهيرو/ })).toBeNull();
    // The hero is not one of the ordered rows.
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows).toHaveLength(6);
    expect(rows.some((row) => row.textContent?.includes("ثابت أعلى الصفحة"))).toBe(false);
  });

  it("never sends the hero in an order or a hidden list", async () => {
    const onChange = mount([]);

    await userEvent.click(screen.getByRole("button", { name: "حرّك ما هي ألعاب القوى لتحت" }));
    await userEvent.click(screen.getByRole("switch", { name: "إظهار الأسئلة الشائعة" }));

    expect(onChange).toHaveBeenNthCalledWith(1, {
      order: ["disciplines", "whatIs", "ages", "start", "clubs", "faq"],
    });
    expect(onChange).toHaveBeenNthCalledWith(2, { hidden: ["faq"] });
  });
});

describe("PageSectionOrder — the clubs section (plan decision 2)", () => {
  it("cannot be switched on while hidden, and says why", async () => {
    const onChange = mount(["clubs"]);

    expect(clubsSwitch()).not.toBeChecked();
    expect(clubsSwitch()).toBeDisabled();
    expect(clubsSwitch()).toHaveAccessibleDescription("متاح في المرحلة 2 مع الأندية");

    await userEvent.click(clubsSwitch());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can still be hidden when a draft shows it: the lock is one way", async () => {
    const onChange = mount([]);

    expect(clubsSwitch()).toBeChecked();
    expect(clubsSwitch()).toBeEnabled();

    await userEvent.click(clubsSwitch());
    expect(onChange).toHaveBeenCalledWith({ hidden: ["clubs"] });
  });

  it("leaves the other sections free to switch on", () => {
    mount(["clubs", "faq"]);

    expect(screen.getByRole("switch", { name: "إظهار الأسئلة الشائعة" })).toBeEnabled();
  });
});
