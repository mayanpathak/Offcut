import { describe, expect, it } from "vitest";

import { canRetry, linksWorkHere } from "./link-page";

const agent = (system: string): string => `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`;

describe("the link box's questions", () => {
  it("links work on Windows, by the browser's hint or else its name", () => {
    expect(linksWorkHere("Windows", "")).toBe(true);
    expect(linksWorkHere("macOS", agent("Windows NT 10.0; Win64; x64"))).toBe(false);
    expect(linksWorkHere("Linux", "")).toBe(false);
    for (const none of [undefined, ""]) {
      expect(linksWorkHere(none, agent("Windows NT 10.0; Win64; x64"))).toBe(true);
      expect(linksWorkHere(none, agent("Macintosh; Intel Mac OS X 10_15_7"))).toBe(false);
      expect(linksWorkHere(none, agent("X11; CrOS x86_64 14541.0.0"))).toBe(false);
    }
  });

  it("a video that cannot be had is not tried again", () => {
    expect(["private", "live", "playlist", "tool_blocked"].map((code) => canRetry(code as "private"))).toEqual([false, false, false, false]);
    expect(["no_network", "disk_full", "internal", "storage", "protocol"].map((code) => canRetry(code as "internal"))).toEqual([true, true, true, true, true]);
  });
});
