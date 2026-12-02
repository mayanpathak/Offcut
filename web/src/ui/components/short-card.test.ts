// V6.4 (P263, §13): what a short's card and the list's page say, from the
// rows alone: the length to the second, the parts, "Picked without AI" for
// the rules' picks, preparing and failed (with Try again only where it can
// help), Open for a ready short not deleted; above the list, the stage's
// line, "Keep this tab open" until preparing ends and the file's note from
// the end of copying (A-35). Axe runs on the page in CP 3's captures.

import { describe, expect, it } from "vitest";

import { longErrors } from "../../copy/long";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import type { ListedShort } from "../../state/shorts-store";
import { cardView } from "./ShortCard";
import { pageLines } from "../pages/ShortsPage";

function row(o: Partial<ListedShort> & { parts?: [number, number][]; kind?: "model" | "rules" } = {}): ListedShort {
  const parts = (o.parts ?? [[10_000, 22_400], [40_000, 49_100]]).map(([start, end]) => ({ src: { start, end }, role: "body" }));
  return {
    sourceId: "s1",
    shortId: 0,
    clipId: "c0",
    state: "ready",
    kept: false,
    deleted: false,
    ...o,
    spec: { id: 0, title: "The one habit", why: "A clear claim, then the proof.", style: "story", assembly: { parts }, ranges: [], source: { kind: o.kind ?? "model" } },
  } as unknown as ListedShort;
}

describe("cardView", () => {
  it("a ready short: title, why, its length to the second, its parts, Open", () => {
    const view = cardView(row());
    expect(view).toMatchObject({ title: "The one habit", why: "A clear claim, then the proof.", length: "22 s", parts: "2 parts", rules: false, phase: "ready", openable: true });
    expect(view.failure).toBeUndefined();
  });

  it("one part, and a rules' pick says so", () => {
    const view = cardView(row({ parts: [[0, 31_600]], kind: "rules" }));
    expect(view.parts).toBe("1 part");
    expect(view.length).toBe("32 s");
    expect(view.rules).toBe(true);
    expect(shortsCopy.card.rules).toBe("Picked without AI");
  });

  it.each(["queued", "copied", "preparing"] as const)("%s: preparing, not openable", (state) => {
    const view = cardView(row({ state }));
    expect(view.phase).toBe("preparing");
    expect(view.openable).toBe(false);
  });

  it("failed while preparing: its words and Try again", () => {
    expect(cardView(row({ state: "failed", failure: "E_DSP" })).failure).toEqual({ text: shortsCopy.card.failed, retry: true });
  });

  it("D-603: a part that could not be copied: the plan's words, and no Try again (the file is no longer needed)", () => {
    expect(cardView(row({ state: "failed", failure: "E_SOURCE_PART_COPY" })).failure).toEqual({ text: longErrors.E_SOURCE_PART_COPY.body, retry: false });
  });

  it("deleted: kept in the list, not openable; kept marks pass through", () => {
    expect(cardView(row({ deleted: true }))).toMatchObject({ deleted: true, openable: false });
    expect(cardView(row({ kept: true })).kept).toBe(true);
  });
});

describe("pageLines", () => {
  const rows = [row({ shortId: 0, state: "ready" }), row({ shortId: 1, state: "preparing" }), row({ shortId: 2, state: "copied" })];

  it("copying: its line and Keep this tab open; not yet the file's note", () => {
    expect(pageLines("copying_parts", rows, "idle")).toEqual({ stage: messages.long.stage.copying, keepOpen: true, fileNote: false, paused: false });
  });

  it("preparing: N of M, Keep this tab open, and the file's note from the end of copying; paused while a short is open", () => {
    expect(pageLines("preparing_shorts", rows, "running")).toEqual({ stage: messages.long.stage.preparing(1, 3), keepOpen: true, fileNote: true, paused: false });
    expect(pageLines("preparing_shorts", rows, "paused").paused).toBe(true);
  });

  it("ready: Your shorts and the count of shorts not deleted; Keep this tab open is gone", () => {
    const lines = pageLines("shorts_ready", [...rows, row({ shortId: 3, deleted: true })], "done");
    expect(lines).toEqual({ title: shortsCopy.title, count: shortsCopy.count(3), keepOpen: false, fileNote: false, paused: false });
    expect(shortsCopy.count(1)).toBe("1 short from your video");
  });
});
