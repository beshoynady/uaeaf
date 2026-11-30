import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PermissionGrant } from "@/lib/auth/permissions";

/**
 * What the age-categories screen reads before it draws (Task 4). Without
 * `ageCategorySets:Read` there is no screen; the API is stubbed.
 */
const readGrants = vi.fn<() => Promise<PermissionGrant[]>>();
const fetchAsUser = vi.fn<(path: string) => Promise<unknown>>();

vi.mock("@/lib/auth/session", () => ({
  readGrants: () => readGrants(),
  fetchAsUser: (path: string) => fetchAsUser(path),
}));

const { loadAgeCategoriesScreen } = await import("./age-categories-screen");

const SEASON = "6aa5001000000000000000b1";
const READ: PermissionGrant = { resourceType: "ageCategorySets", action: "Read" };

beforeEach(() => {
  readGrants.mockReset();
  fetchAsUser.mockReset();
});

describe("loadAgeCategoriesScreen", () => {
  it("refuses a reader without ageCategorySets:Read and reads nothing", async () => {
    readGrants.mockResolvedValue([{ resourceType: "ageCategorySets", action: "Update" }]);

    expect(await loadAgeCategoriesScreen("ar", null)).toEqual({ status: "denied" });
    expect(fetchAsUser).not.toHaveBeenCalled();
  });

  it("reads an upstream 403 on the sets (null) as denied", async () => {
    readGrants.mockResolvedValue([READ]);
    fetchAsUser.mockResolvedValue(null);

    expect(await loadAgeCategoriesScreen("ar", null)).toEqual({ status: "denied" });
  });

  it("opens the current season, read from the public archive for a reader without seasons:Read", async () => {
    readGrants.mockResolvedValue([READ]);
    fetchAsUser.mockImplementation(async (path) => {
      if (path === "/age-category-sets") return [];
      if (path === "/seasons/public") return [{ id: SEASON, name: { ar: "2026", en: "2026" }, isCurrent: true }];
      return null;
    });

    const screen = await loadAgeCategoriesScreen("ar", "not-an-id");

    if (screen.status !== "ready") throw new Error(screen.status);
    expect(screen.data.season?.id).toBe(SEASON);
    expect(screen.data.set).toBeNull();
    expect(screen.data.permissions).toEqual({ canCreate: false, canUpdate: false, canPublish: false });
  });
});
