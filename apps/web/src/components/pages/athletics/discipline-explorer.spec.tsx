import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithIntl } from "@/test/render-with-intl";
import { DisciplineExplorer, type ExplorerDiscipline } from "./discipline-explorer";

/** Explorer tabs: arrow keys, «غير متاح حاليًا» badge (decision 2), chips green only when pressed (decision 10a). */

const discipline = (slug: string, name: string, extra: Partial<ExplorerDiscipline> = {}): ExplorerDiscipline => ({
  slug,
  name,
  description: `About ${name}`,
  iconPath: null,
  isAvailableInClubs: true,
  cover: null,
  competitions: [
    { slug: `${slug}-a`, name: `${name} A`, measurement: "Time", description: null, rule: null },
    { slug: `${slug}-b`, name: `${name} B`, measurement: "Time", description: null, rule: null },
  ],
  ...extra,
});

const DISCIPLINES = [
  discipline("sprints", "Sprints"),
  discipline("jumps", "Jumps"),
  discipline("throws", "Throws", { isAvailableInClubs: false }),
];

const renderExplorer = () => renderWithIntl(<DisciplineExplorer disciplines={DISCIPLINES} />, "en");

const selected = () => screen.getByRole("tab", { selected: true });

describe("DisciplineExplorer", () => {
  it("moves between tabs with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    renderExplorer();
    await user.click(selected());

    await user.keyboard("{ArrowRight}");
    expect(selected()).toHaveTextContent("Jumps");
    expect(selected()).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName(/Jumps/);

    await user.keyboard("{End}");
    expect(selected()).toHaveTextContent("Throws");
    await user.keyboard("{Home}");
    expect(selected()).toHaveTextContent("Sprints");
    await user.keyboard("{ArrowLeft}");
    expect(selected()).toHaveTextContent("Throws");
  });

  it("keeps only the selected tab in the Tab order", () => {
    renderExplorer();
    const tabIndexes = screen.getAllByRole("tab").map((tab) => tab.getAttribute("tabindex"));
    expect(tabIndexes).toEqual(["0", "-1", "-1"]);
  });

  it("shows the unavailable badge only on an unavailable discipline", async () => {
    const user = userEvent.setup();
    renderExplorer();
    expect(screen.queryByTestId("availability-badge")).toBeNull();

    await user.click(screen.getByRole("tab", { name: /Throws/ }));
    expect(screen.getByTestId("availability-badge")).toHaveTextContent("Not available yet");
  });

  it("draws only the disciplines it is given", () => {
    renderExplorer();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Sprints2", "Jumps2", "Throws2"]);
  });

  it("presses exactly one competition chip, the selected one (decision 10a)", async () => {
    const user = userEvent.setup();
    renderExplorer();
    const chips = () => within(screen.getByRole("group")).getAllByRole("button");

    expect(chips().map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    await user.click(chips()[1]);
    expect(chips().map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    // The green fill is the kit's `[aria-pressed="true"]` state, so no chip
    // carries a colour of its own.
    for (const chip of chips()) expect(chip.className).toBe("brand-filter-chip brand-ring");
  });
});
