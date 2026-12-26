// V6.10 (P556, D-1107): a short picked by hand in the transcript sends no `short_action`, as the privacy
// page says; every other short sends what it sent. The five places, each with both kinds of short, over
// fake workers, storage and export.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

const m = vi.hoisted(() => ({ sent: [] as { name: string; props?: object }[], updates: 0, exports: 0, exportState: { status: "idle", gate: null as string | null } }));

vi.mock("../analytics/client", () => ({ track: (event: { name: string; props?: object }) => m.sent.push(event) }));
vi.mock("../state/blockers", () => ({ effectiveNow: () => ({ plan: "creator", freeExportsRemaining: 0 }) }));
vi.mock("../platform/save-folder", () => ({ canChooseFolder: () => true, chooseFolder: () => Promise.resolve({ name: "out" }), saveInto: () => Promise.resolve() }));
vi.mock("../state/export-store", () => ({
  useExportStore: { getState: () => m.exportState },
  reset: () => {
    m.exportState = { status: "idle", gate: null };
  },
  setGate: () => undefined,
}));
vi.mock("./start-export", () => ({
  startExport: () => {
    m.exports += 1;
    m.exportState = { status: "done", gate: null };
    return Promise.resolve();
  },
}));
vi.mock("./review-update", () => ({
  update: () => {
    m.updates += 1;
    return Promise.resolve();
  },
}));
vi.mock("./load-prepared", () => ({
  loadPrepared: () => {
    clipStore.ready({ transcript: {}, prosody: {}, events: [], timeMap: {}, prog48: new Float32Array(1) } as never);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve({ clipInfo: { duration: 1 }, short: { assembly: {}, partFiles: [] } }) }));
vi.mock("../persistence/transcript-repo", () => ({ get: () => Promise.resolve({ transcript: {} }) }));
vi.mock("../persistence/edits-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("../persistence/shorts-repo", () => ({ updateState: () => Promise.resolve(undefined) }));
vi.mock("../workers/pool", () => ({
  pool: { render: { previewPause: () => Promise.resolve(), closeSession: () => Promise.resolve() }, audio: { notify: () => undefined } },
}));

const { markShortRow } = await import("./prepare-shorts");
const { openShortFromList } = await import("./open-short");
const { beginExport } = await import("./export-shorts");
const { removePart } = await import("./edit-parts");

const SOURCE = "s1" as SourceId;
const row = (more: Partial<ListedShort>): ListedShort =>
  ({ sourceId: SOURCE, shortId: 1, clipId: "clip-1", state: "ready", kept: true, deleted: false, spec: { style: "hook", ranges: [{}, {}] }, ...more }) as unknown as ListedShort;
const now = (): ListedShort | undefined => useShortsStore.getState().rows[0];

/** Each place: what the person does, and that it was really done. */
const PLACES: [string, () => Promise<unknown>, () => void][] = [
  ["kept", () => markShortRow(1, { kept: true }), () => expect(now()?.kept).toBe(true)],
  ["deleted", () => markShortRow(1, { deleted: true }), () => expect(now()?.deleted).toBe(true)],
  ["exported", () => beginExport(), () => expect(m.exports).toBe(1)],
  ["opened", () => openShortFromList(1), () => expect(clipStore.useClipStore.getState().status).toBe("ready")],
  [
    "part_deleted",
    () => {
      useShortsStore.getState().setOpen(1);
      const cuts = { assembly: { source_duration: 1, parts: [{}, {}] } } as unknown as NonNullable<clipStore.ClipState["cuts"]>;
      clipStore.useClipStore.setState({ status: "ready", cuts });
      return removePart(0);
    },
    () => expect(m.updates).toBe(1),
  ],
];

beforeEach(() => {
  m.sent.length = 0;
  m.updates = 0;
  m.exports = 0;
  m.exportState = { status: "idle", gate: null };
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
});

describe.each(PLACES)("short_action %s", (action, act, done) => {
  it.each([
    ["picked by hand", { picked: true }, []],
    ["any other", {}, [action]],
    ["one stored with picked false", { picked: false }, [action]],
  ])("%s", async (_, more, expected) => {
    useShortsStore.getState().setRows(SOURCE, [row(more)]);
    await act();
    done();
    const sent = m.sent.filter((event) => event.name === "short_action");
    expect(sent).toEqual(expected.map((name) => ({ name: "short_action", props: { action: name, style: "hook", parts_bucket: "two" } })));
  });
});
