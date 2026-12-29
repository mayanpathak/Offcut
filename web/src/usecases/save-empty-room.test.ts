// V6.11 (D-1195, §10.4; P583): the empty room as a download, or the reason why there is none.

import { describe, expect, it, vi } from "vitest";

import { EMPTY_ROOM_FILE, saveEmptyRoom } from "./save-empty-room";

describe("Save my empty room", () => {
  it("is a download under a name with no person in it; a failure is a value and downloads nothing", async () => {
    vi.useFakeTimers();
    const clicked: string[] = [];
    const anchor = { href: "", download: "", click: () => clicked.push(`${anchor.href} ${anchor.download}`), remove: () => undefined };
    vi.stubGlobal("document", { createElement: () => anchor, body: { append: () => undefined } });
    const address = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    const { signal } = new AbortController();
    const ask = { tool: { url: "/x", bytes: 1, sha256: "0" }, parts: [], spans: [], cutter: "best" } as const;
    expect(await saveEmptyRoom({ ...ask, parts: [], spans: [] }, { signal, run: () => Promise.resolve({ job: "emptyRoom", png: new Blob(["x"]) }) })).toBe("saved");
    expect(clicked).toEqual([`blob:x ${EMPTY_ROOM_FILE}`]);
    expect(await saveEmptyRoom({ ...ask, parts: [], spans: [] }, { signal, run: () => Promise.resolve({ failed: "gpu_lost" }) })).toBe("gpu_lost");
    expect(clicked).toHaveLength(1);
    vi.runAllTimers();
    address.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
