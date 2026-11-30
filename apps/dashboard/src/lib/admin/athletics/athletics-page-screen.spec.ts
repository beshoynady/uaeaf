import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PermissionGrant } from "@/lib/auth/permissions";

/**
 * What the athletics page editor reads before it draws (Task 9). The grant
 * decides the screen and each control; the API is stubbed.
 */
const readGrants = vi.fn<() => Promise<PermissionGrant[]>>();
const fetchAsUser = vi.fn<(path: string) => Promise<unknown>>();

vi.mock("@/lib/auth/session", () => ({
  readGrants: () => readGrants(),
  fetchAsUser: (path: string) => fetchAsUser(path),
}));

const { loadAthleticsPageScreen } = await import("./athletics-page-screen");

const ID = "6aa5001000000000000000a1";
const grant = (resourceType: string, action: string): PermissionGrant => ({ resourceType, action });
const READ = grant("athleticsPage", "Read");

beforeEach(() => {
  readGrants.mockReset();
  fetchAsUser.mockReset();
  fetchAsUser.mockResolvedValue(null);
});

describe("loadAthleticsPageScreen", () => {
  it("refuses a reader without athleticsPage:Read and reads nothing", async () => {
    readGrants.mockResolvedValue([grant("athleticsPage", "Update"), grant("athleticsPage", "Publish")]);

    expect(await loadAthleticsPageScreen("ar")).toEqual({ status: "denied" });
    expect(fetchAsUser).not.toHaveBeenCalled();
  });

  it("reports an unreachable API as unavailable, not as a missing grant", async () => {
    readGrants.mockResolvedValue([READ]);
    fetchAsUser.mockRejectedValue(new Error("ECONNREFUSED"));

    expect(await loadAthleticsPageScreen("ar")).toEqual({ status: "unavailable" });
  });

  it("opens an empty form before the first save, with no publishing state to read", async () => {
    readGrants.mockResolvedValue([READ]);

    const screen = await loadAthleticsPageScreen("ar");

    if (screen.status !== "ready") throw new Error(screen.status);
    expect(screen.data.record).toBeNull();
    expect(screen.data.editorial).toBeNull();
    expect(fetchAsUser.mock.calls.map(([path]) => path)).toEqual(["/athletics-page/draft"]);
  });

  it.each([
    ["Read only", [READ], { canUpdate: false, canPublish: false }],
    ["Update", [READ, grant("athleticsPage", "Update")], { canUpdate: true, canPublish: false }],
    ["Publish", [READ, grant("athleticsPage", "Publish")], { canUpdate: false, canPublish: true }],
  ])("offers each control from its own grant: %s", async (_name, grants, expected) => {
    readGrants.mockResolvedValue(grants);
    fetchAsUser.mockImplementation(async (path) => (path === "/athletics-page/draft" ? { _id: ID } : null));

    const screen = await loadAthleticsPageScreen("ar");

    if (screen.status !== "ready") throw new Error(screen.status);
    expect(screen.data.permissions).toMatchObject(expected);
    expect(fetchAsUser).toHaveBeenCalledWith(`/athletics-page/${ID}/editorial-state`);
  });

  it("offers a quick link only where its screen would open", async () => {
    readGrants.mockResolvedValue([READ, grant("disciplines", "Read")]);

    const screen = await loadAthleticsPageScreen("ar");

    if (screen.status !== "ready") throw new Error(screen.status);
    expect(screen.data.permissions).toMatchObject({ canReadDisciplines: true, canReadAgeCategories: false });
  });
});
