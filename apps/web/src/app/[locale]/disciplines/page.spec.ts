import { describe, expect, it, vi } from "vitest";

/**
 * `/disciplines` moved into the athletics hub (plan §2 item 11): a permanent
 * (308) redirect to the hub's disciplines section, in the reader's language.
 */

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

const { default: DisciplinesPage, generateMetadata } = await import("./page");

const digestOf = async (render: () => Promise<unknown>): Promise<string> => {
  try {
    await render();
  } catch (error) {
    const { digest, message } = error as { digest?: string; message?: string };
    return digest ?? `not a Next control-flow error: ${message}`;
  }
  throw new Error("expected the route to throw a Next control-flow error");
};

describe("/disciplines", () => {
  it.each(["ar", "en"] as const)("redirects permanently to /%s/athletics#disciplines", async (locale) => {
    const digest = await digestOf(() => DisciplinesPage({ params: Promise.resolve({ locale }) }));
    expect(digest).toBe(`NEXT_REDIRECT;replace;/${locale}/athletics#disciplines;308;`);
  });

  it("names the hub as canonical and stays out of the index", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.robots).toMatchObject({ index: false });
    expect(String(metadata.alternates?.canonical)).toMatch(/\/en\/athletics$/);
  });
});
