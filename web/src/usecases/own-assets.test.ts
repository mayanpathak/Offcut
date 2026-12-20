// The person's clips and their account (v6.8implementation D-862; P399), with
// the storage a fake: whether there are any, and that deleting the account
// removes the files whatever the flag and the rows only with it.

import { describe, expect, it, vi } from "vitest";

import type { BoxItem } from "../state/broll-store";
import { useBrollStore } from "../state/broll-store";

vi.mock("../net/api-client", () => ({ deleteAccount: () => Promise.resolve({ ok: true, value: undefined }) }));
vi.mock("../state/auth-store", () => ({ accountDeleted: () => undefined }));
vi.mock("../persistence/entitlement-repo", () => ({ clear: () => Promise.resolve() }));
vi.mock("./own-music", () => ({ removeOwnMusic: () => Promise.resolve() }));
const removed = vi.hoisted(() => ({ paths: [] as string[], fails: false }));
vi.mock("../persistence/opfs", () => ({
  paths: { assetsRoot: () => "assets" },
  remove: (path: string) => {
    removed.paths.push(path);
    return removed.fails ? Promise.reject(new Error("in use")) : Promise.resolve();
  },
}));
const { createOwnAssets } = await import("./own-assets");
const { deleteAccount } = await import("./delete-account");

function storage(layers: boolean, count = 2) {
  const done: string[] = [];
  const rows = {
    totals: vi.fn(() => Promise.resolve({ count, bytes: 9 })),
    clear: vi.fn(() => Promise.resolve(void done.push("rows"))),
  };
  return { done, rows, deps: { flags: { layers }, rows, removeAll: () => Promise.resolve(void done.push("files")) } };
}

describe("the person's clips and their account", () => {
  it("says whether there are any", async () => {
    expect(await createOwnAssets(storage(true).deps).assetsKept()).toBe(true);
    expect(await createOwnAssets(storage(true, 0).deps).assetsKept()).toBe(false);
    const broken = storage(true);
    broken.rows.totals.mockRejectedValue(new Error("no database"));
    expect(await createOwnAssets(broken.deps).assetsKept()).toBe(false);
  });

  it("flag on: the files, the rows, and what is on screen", async () => {
    useBrollStore.setState({ items: [{ id: "a" } as unknown as BoxItem] });
    const { done, deps } = storage(true);
    await createOwnAssets(deps).removeOwnAssets();
    expect(done).toEqual(["files", "rows"]);
    expect(useBrollStore.getState().items).toEqual([]);
  });

  it("flag off: the files only, and the database is not opened", async () => {
    const { done, rows, deps } = storage(false);
    expect(await createOwnAssets(deps).assetsKept()).toBe(false);
    await createOwnAssets(deps).removeOwnAssets();
    expect(done).toEqual(["files"]);
    expect(rows.totals).not.toHaveBeenCalled();
    expect(rows.clear).not.toHaveBeenCalled();
  });

  it("a file that is in use does not keep the rows", async () => {
    const { done, deps } = storage(true);
    await expect(createOwnAssets({ ...deps, removeAll: () => Promise.reject(new Error("in use")) }).removeOwnAssets()).rejects.toThrow("in use");
    expect(done).toEqual(["rows"]);
  });

  it("goes with the account, with the flag off as it is here, and a failure does not undo the deletion", async () => {
    expect(await deleteAccount()).toEqual({ ok: true });
    expect(removed.paths).toEqual(["assets"]);
    removed.fails = true;
    expect(await deleteAccount()).toEqual({ ok: true });
  });
});
