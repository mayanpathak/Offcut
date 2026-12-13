// @vitest-environment jsdom
// V6.4 (D-590, AQ-6, P265): a batch's two deliveries. The names; into the
// folder; with no folder, the export waits until "Download short n of m" is
// clicked, and the click downloads that file under its name.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveFolder } from "../platform/save-folder";
import { afterClick, batchName, downloadWaiting, intoFolder, isWaiting } from "./export-delivery";

const m = vi.hoisted(() => ({ saved: [] as { name: string; file: File }[] }));
vi.mock("../platform/save-folder", () => ({
  saveInto: (_folder: unknown, name: string, file: File) => {
    m.saved.push({ name, file });
    return Promise.resolve();
  },
}));

const AT = new Date(2026, 10, 27, 9, 5);

beforeEach(() => {
  m.saved.length = 0;
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => undefined;
});

describe("a batch's deliveries (D-590)", () => {
  it("names each file offcut-<yyyymmdd-hhmm>-<n>.mp4 in local time", () => {
    expect(batchName(AT, 1)).toBe("offcut-20261127-0905-1.mp4");
    expect(batchName(AT, 12)).toBe("offcut-20261127-0905-12.mp4");
    // V6.6b (QT22): a batch of "Faster: 720p" says its size.
    expect(batchName(AT, 3, true)).toBe("offcut-20261127-0905-3-720p.mp4");
  });

  it("into the folder: the file written under its name", async () => {
    const file = new File(["x"], "export.mp4");
    await intoFolder({ name: "Shorts" } as unknown as SaveFolder, AT, 2)(file);
    expect(m.saved).toEqual([{ name: "offcut-20261127-0905-2.mp4", file }]);
  });

  it("with no folder the export waits for the click, which downloads the file under its name (AQ-6)", async () => {
    const clicks: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    });
    const waits: number[] = [];
    let delivered = false;
    const pending = afterClick(AT, 3, () => waits.push(3))(new File(["x"], "export.mp4")).then(() => {
      delivered = true;
    });
    await Promise.resolve();
    expect(waits).toEqual([3]);
    expect(isWaiting()).toBe(true);
    expect(delivered).toBe(false);
    expect(clicks).toEqual([]);
    expect(downloadWaiting()).toBe(true);
    await pending;
    expect(delivered).toBe(true);
    expect(clicks).toEqual(["offcut-20261127-0905-3.mp4"]);
    // Nothing waits any more.
    expect(isWaiting()).toBe(false);
    expect(downloadWaiting()).toBe(false);
    click.mockRestore();
  });
});
