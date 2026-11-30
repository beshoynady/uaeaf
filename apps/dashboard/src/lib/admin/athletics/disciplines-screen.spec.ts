import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PermissionGrant } from "@/lib/auth/permissions";

/**
 * What the disciplines screens read before they draw (Task 6). The grant
 * decides the screen and each control; the API is stubbed.
 */
const readGrants = vi.fn<() => Promise<PermissionGrant[]>>();
const fetchAsUser = vi.fn<(path: string) => Promise<unknown>>();

vi.mock("@/lib/auth/session", () => ({
  readGrants: () => readGrants(),
  fetchAsUser: (path: string) => fetchAsUser(path),
}));

const { disciplinePermissions, loadDisciplineEditor, loadDisciplinesList } = await import("./disciplines-screen");

const ID = "6aa5001000000000000000d1";
const grant = (action: string): PermissionGrant => ({ resourceType: "disciplines", action });

beforeEach(() => {
  readGrants.mockReset();
  fetchAsUser.mockReset();
  fetchAsUser.mockResolvedValue(null);
});

describe("loadDisciplinesList", () => {
  it("refuses a reader without disciplines:Read and reads nothing", async () => {
    readGrants.mockResolvedValue([grant("Update"), grant("Publish")]);

    expect(await loadDisciplinesList("ar")).toEqual({ status: "denied" });
    expect(fetchAsUser).not.toHaveBeenCalled();
  });

  it("reads an upstream 403 (null) as denied, not as an empty list", async () => {
    readGrants.mockResolvedValue([grant("Read")]);

    expect(await loadDisciplinesList("ar")).toEqual({ status: "denied" });
  });
});

describe("loadDisciplineEditor", () => {
  it("opens no archived discipline: nothing on these screens restores it", async () => {
    readGrants.mockResolvedValue([grant("Read")]);
    fetchAsUser.mockResolvedValue({ _id: ID, archivedAt: "2026-11-30T10:00:00.000Z" });

    expect(await loadDisciplineEditor("ar", ID)).toEqual({ status: "notFound" });
  });

  it("needs Create, not Read, to add a discipline", async () => {
    readGrants.mockResolvedValue([grant("Read")]);

    expect(await loadDisciplineEditor("ar", null)).toEqual({ status: "denied" });
  });

  it("saves a new discipline on Create and an existing one on Update", async () => {
    readGrants.mockResolvedValue([grant("Read"), grant("Create")]);
    fetchAsUser.mockImplementation(async (path) => (path === `/disciplines/${ID}` ? { _id: ID } : null));

    const adding = await loadDisciplineEditor("ar", null);
    const editing = await loadDisciplineEditor("ar", ID);

    if (adding.status !== "ready" || editing.status !== "ready") throw new Error("not ready");
    expect(adding.data.permissions.canUpdate).toBe(true);
    expect(editing.data.permissions.canUpdate).toBe(false);
  });
});

describe("disciplinePermissions", () => {
  it("offers the switches and the order only with Publish", () => {
    expect(disciplinePermissions([grant("Update")]).canPublish).toBe(false);
    expect(disciplinePermissions([grant("Publish")]).canPublish).toBe(true);
  });
});
