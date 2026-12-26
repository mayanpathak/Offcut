// @vitest-environment jsdom
// A change of the brand reaches the open short, and only that one (v6.10implementation D-1123, D-1147, §6.5). The
// real change queue of the editor, the real queue of shorts, the real opening and the real batch, over a fake
// render worker that answers one call at a time, as the real one does.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EditPlan, EditState } from "../gen/domain";
import type { BrandKit, DrawnBrand } from "../state/brand-store";
import { useBrandStore } from "../state/brand-store";
import * as clipStore from "../state/clip-store";
import * as exportStore from "../state/export-store";
import * as history from "../state/history";
import * as previewStore from "../state/preview-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import type { SourceId } from "../workers/protocol";
import { applyBrand, brandSettled, drawnOf, LEFT_MS, MOVING_MS, SETTLE_MS } from "./apply-brand";
import { downloadWaiting } from "./export-delivery";
import { beginExport } from "./export-shorts";
import { drawnEdit } from "./look-defaults";
import { backToShorts, openShort } from "./open-short";
import { allowShorts, prepareShorts } from "./prepare-shorts";
import { update } from "./review-update";

type Scene = { brand: DrawnBrand | undefined; held: string | undefined; open: number | null };
const m = vi.hoisted(() => ({
  scenes: [] as { brand: unknown; held: string | undefined; open: number | null }[],
  /** The worker's calls, one after the other. */
  worker: Promise.resolve(),
  session: true,
  /** A scene that waits until it is let go. */
  hold: null as null | Promise<void>,
  /** The next scenes that fail. */
  fails: 0,
  closes: 0,
  /** `closeSession` refuses: the worker is busy with a scene. */
  refuseClose: false,
  drawing: false,
  /** While a short is being prepared, and while its poster is drawn. */
  preparing: undefined as undefined | ((clipId: string) => Promise<void>),
  exported: [] as { clipId: string; brand: unknown }[],
  exporting: undefined as undefined | ((clipId: string) => void),
  record: new Map<string, unknown>(),
}));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../state/blockers", () => ({ effectiveNow: () => ({ plan: "creator", freeExportsRemaining: 0 }) }));
vi.mock("../platform/save-folder", () => ({ canChooseFolder: () => false }));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve(), get: () => Promise.resolve(undefined) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve({ clipInfo: {}, short: { assembly: {}, partFiles: [] } }) }));
vi.mock("../persistence/transcript-repo", () => ({ get: () => Promise.resolve({ transcript: {} }) }));
vi.mock("../persistence/shorts-repo", () => ({ updateState: () => Promise.resolve(undefined) }));
vi.mock("../persistence/brand-repo", () => ({
  changeKit: (sub: string, change: (kit: unknown) => unknown) => {
    m.record.set(sub, change(m.record.get(sub) ?? null));
    return Promise.resolve(m.record.get(sub));
  },
}));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), swapAudio: () => undefined, scrub: () => Promise.resolve() }));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => undefined, swapStereoOnNewCues: () => undefined, swapStereoOnNewPlan: () => undefined }));
vi.mock("./cancel-job", () => ({ cancelJob: () => Promise.resolve(), failureShown: () => undefined, signalFor: () => new AbortController().signal }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const clips = await import("../state/clip-store");
  const shorts = await import("../state/shorts-store");
  const refused = (code: "E_INTERNAL") => new rpc.WorkerCallError({ code, stage: "preview", retryable: false });
  const inTurn = <T>(call: () => Promise<T>): Promise<T> => {
    const run: Promise<T> = m.worker.then(() => call());
    m.worker = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (p: { edit: { brand?: unknown } }) =>
          inTurn(async () => {
            m.drawing = true;
            await m.hold;
            m.drawing = false;
            if (!m.session || m.fails > 0) {
              m.fails = Math.max(0, m.fails - 1);
              throw refused("E_INTERNAL");
            }
            m.scenes.push({ brand: p.edit.brand, held: clips.useClipStore.getState().clipId, open: shorts.useShortsStore.getState().open });
            return { dropped: [], chunks: [] };
          }),
        previewPause: () => Promise.resolve(),
        closeSession: () => {
          if (m.refuseClose && m.drawing) {
            return Promise.reject(refused("E_INTERNAL"));
          }
          return inTurn(() => {
            m.session = false;
            m.closes += 1;
            return Promise.resolve();
          });
        },
      },
      audio: { notify: () => undefined },
      cancel: () => Promise.resolve(),
    },
  };
});

/** As the clip pipeline leaves the clip store. */
async function loaded(): Promise<void> {
  if (clipStore.useClipStore.getState().status === "importing") {
    clipStore.accepted({ duration: 1 } as never);
  }
  if (clipStore.useClipStore.getState().status === "accepted") {
    clipStore.processing("probe_audio", false);
  }
  m.session = true;
  await Promise.resolve();
  clipStore.setPlan({ items: [], cuts: [] } as unknown as EditPlan);
  clipStore.ready({ transcript: { words: [] }, prosody: {}, events: [], timeMap: { segments: [] }, prog48: new Float32Array(1) } as never);
}
vi.mock("./prepare-short", () => ({
  prepareCopied: async (clipId: string) => {
    await m.preparing?.(clipId);
    await loaded();
    return { kind: "ready" };
  },
}));
vi.mock("./load-prepared", () => ({ loadPrepared: () => loaded() }));
vi.mock("./run-source-pipeline", () => ({
  resumeShorts: async () => {
    allowShorts();
    await prepareShorts(SOURCE, new AbortController().signal, poster);
  },
}));
vi.mock("./start-export", async () => {
  const store = await import("../state/export-store");
  const brand = await import("../state/brand-store");
  return {
    startExport: async (clipId: string, o: { deliver?: (file: File) => Promise<void> }) => {
      if (store.useExportStore.getState().status === "done") {
        store.reset();
      }
      store.start("e" as never);
      store.clear();
      m.exporting?.(clipId);
      await Promise.resolve();
      m.exported.push({ clipId, brand: brand.useBrandStore.getState().drawn });
      store.encoded();
      store.finalized();
      await o.deliver?.(new File(["x"], "export.mp4"));
      store.saved({} as never, true);
    },
  };
});

const SOURCE = "s1" as SourceId;
const BLUE: BrandKit = { main: "#4f85ff", font: "modern", logoOn: true, corner: "top_left" };
const RED: BrandKit = { ...BLUE, main: "#ff8877" };
const GREEN: BrandKit = { ...BLUE, main: "#55ff55" };
const row = (shortId: number, state: ListedShort["state"]): ListedShort =>
  ({ sourceId: SOURCE, shortId, clipId: `clip-${String(shortId)}`, state, kept: true, deleted: false, spec: {} }) as unknown as ListedShort;

/** What `drawn` was while the poster of each short was drawn: at its beginning and at its end. */
const posters: { from: unknown; to: unknown }[] = [];
let posterTakes: (() => Promise<void>) | undefined;
async function poster(): Promise<Record<string, never>> {
  const from = useBrandStore.getState().drawn;
  await posterTakes?.();
  posters.push({ from, to: useBrandStore.getState().drawn });
  return {};
}

const brand = () => useBrandStore.getState();
const clip = () => clipStore.useClipStore.getState();
const shorts = () => useShortsStore.getState();
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const scenes = () => m.scenes as Scene[];
/** The person chooses `kit`, as `set-brand.ts` does. */
function choose(kit: BrandKit | null, how: "moving" | "left" = "left"): void {
  const before = brand().kit;
  useBrandStore.setState({ kit, notDrawn: false });
  if (brand().sub !== null) {
    m.record.set("a", kit);
  }
  applyBrand(how, kit === null ? undefined : { kit, before });
}
/** `kit` is read for `sub`, as `brand-account.ts` does: at a sign-in, or from another tab. */
function read(sub: string, kit: BrandKit): void {
  m.record.set(sub, kit);
  // What comes off the device is never the object that was put there.
  useBrandStore.setState({ sub, kit: { ...kit }, notDrawn: false });
  applyBrand();
}
/** The first short of a finished list, open in the editor. */
async function opened(rows: ListedShort[] = [row(1, "ready"), row(2, "ready")]): Promise<void> {
  shorts().setRows(SOURCE, rows);
  await openShort(1);
  expect([clip().status, shorts().open]).toEqual(["ready", 1]);
}
function held(): () => void {
  let go = (): void => undefined;
  m.hold = new Promise<void>((resolve) => {
    go = () => {
      m.hold = null;
      resolve();
    };
  });
  return go;
}

beforeEach(async () => {
  vi.useFakeTimers();
  Object.assign(m, { worker: Promise.resolve(), session: true, hold: null, fails: 0, closes: 0, refuseClose: false, drawing: false, preparing: undefined, exporting: undefined });
  m.scenes.length = 0;
  m.exported.length = 0;
  m.record.clear();
  posters.length = 0;
  posterTakes = undefined;
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  allowShorts();
  shorts().clear();
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  exportStore.useExportStore.setState(exportStore.useExportStore.getInitialState(), true);
  previewStore.usePreviewStore.setState(previewStore.usePreviewStore.getInitialState(), true);
  useBrandStore.setState(useBrandStore.getInitialState(), true);
  useBrandStore.setState({ sub: "a" });
  applyBrand();
  await pass(LEFT_MS);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("drawnOf (§7.1)", () => {
  it("holds the colours as they are drawn, and only what changes something", () => {
    expect(drawnOf(null)).toBeNull();
    expect(drawnOf({ font: "modern", logoOn: true, corner: "top_left" })).toBeNull();
    expect(drawnOf({ second: "#ffff00", font: "modern", logoOn: true, corner: "top_left" })).toBeNull();
    const logo = { sha16: "00ff00ff00ff00ff", w: 200, h: 60 };
    expect(drawnOf({ main: "#808080", second: "#ffff00", font: "heavy", logo, logoOn: true, corner: "top_right" })).toEqual({
      main: "#ffffff",
      second: "#ffff00",
      font: "heavy",
      logo: { ...logo, corner: "top_right" },
    });
    expect(drawnOf({ font: "modern", logo, logoOn: false, corner: "top_left" })).toBeNull();
  });
});

describe("when", () => {
  it("while a control moves, 300 ms after the last movement; when it is left, after 200 ms, in place of a movement that still waits", async () => {
    choose(BLUE, "moving");
    await pass(MOVING_MS - 1);
    choose(RED, "moving");
    await pass(MOVING_MS - 1);
    expect(brand().drawn).toBeNull();
    applyBrand("left");
    await pass(LEFT_MS - 1);
    expect(brand().drawn).toBeNull();
    await pass(1);
    expect([brand().drawn, brand().applied]).toEqual([drawnOf(RED), RED]);
  });

  it("waits for the release of a press, however long it is held, and 200 ms more", async () => {
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    window.dispatchEvent(new MouseEvent("pointerdown", { buttons: 1 }));
    // The press leaves the field: its blur is no release.
    field.blur();
    choose(BLUE);
    await pass(5_000);
    expect(brand().drawn).toBeNull();
    window.dispatchEvent(new MouseEvent("pointerup", { buttons: 0 }));
    await pass(LEFT_MS - 1);
    expect(brand().drawn).toBeNull();
    await pass(1);
    expect(brand().drawn).toEqual(drawnOf(BLUE));
    field.remove();
  });

  it("a held space bar is a press too, and a press the page never sees end is over when the window is left", async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    choose(BLUE);
    await pass(1_000);
    expect(brand().drawn).toBeNull();
    window.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
    await pass(LEFT_MS);
    expect(brand().drawn).toEqual(drawnOf(BLUE));
    window.dispatchEvent(new MouseEvent("pointerdown", { buttons: 1 }));
    choose(RED);
    await pass(1_000);
    expect(brand().drawn).toEqual(drawnOf(BLUE));
    window.dispatchEvent(new Event("blur"));
    await pass(LEFT_MS);
    expect(brand().drawn).toEqual(drawnOf(RED));
  });
});

describe("the open short", () => {
  it("is drawn again with the new brand: no step in the history, the edit as it was, the scene and the key alike", async () => {
    await opened();
    const edit = clip().edit;
    choose(BLUE);
    await pass(LEFT_MS);
    expect(scenes()).toEqual([{ brand: drawnOf(BLUE), held: "clip-1", open: 1 }]);
    expect(clip().edit).toBe(edit);
    expect(history.useHistoryStore.getState().past).toEqual([]);
    // What an export's key is made of is what the scene was made of.
    expect((drawnEdit(clip().edit) as EditState & { brand?: DrawnBrand }).brand).toEqual(scenes()[0]?.brand);
    // The same choice again draws nothing.
    choose({ ...BLUE });
    await pass(LEFT_MS);
    expect(scenes()).toHaveLength(1);
  });

  it("a clip that came by itself, from no list, is open", async () => {
    clipStore.begin("alone" as never, "user");
    await loaded();
    choose(BLUE);
    await pass(LEFT_MS);
    expect(scenes()).toEqual([{ brand: drawnOf(BLUE), held: "alone", open: null }]);
  });

  it("takes the brand only after an edit in hand, and the drawn brand never moves under it", async () => {
    await opened();
    const go = held();
    const edit = update((e) => ({ ...e }), "scene", null);
    choose(BLUE);
    await pass(LEFT_MS);
    expect([clip().status, brand().drawn]).toEqual(["updating", null]);
    go();
    await edit;
    await pass();
    expect(scenes().map((s) => s.brand)).toEqual([undefined, drawnOf(BLUE)]);
  });

  it("an export that locks in between: nothing is done, and the change comes when it is over", async () => {
    await opened();
    const go = held();
    const edit = update((e) => ({ ...e }), "scene", null);
    choose(BLUE);
    // The change stands in the editor's queue, behind another, when the export begins.
    void update((e) => ({ ...e }), "scene", null);
    await pass(LEFT_MS);
    exportStore.start("e" as never);
    previewStore.lock();
    go();
    await edit;
    await pass(1_000);
    expect(brand().drawn).toBeNull();
    exportStore.clear();
    exportStore.fail({ code: "E_INTERNAL", stage: "render_encode", retryable: true });
    expect(brand().drawn).toBeNull();
    previewStore.unlock();
    await pass();
    expect(scenes().at(-1)?.brand).toEqual(drawnOf(BLUE));
  });

  it("an older error card is not read as a failure of the change", async () => {
    await opened();
    const card = { code: "E_INTERNAL", stage: "preview", retryable: true } as const;
    clipStore.noteFailure(card);
    choose(BLUE);
    await pass(LEFT_MS);
    expect([brand().drawn, brand().kit, brand().notDrawn]).toEqual([drawnOf(BLUE), BLUE, false]);
    expect(clip().failure).toBe(card);
  });
});

describe("a brand that cannot be drawn", () => {
  it("goes back, in the form and in the record too; the scene of before stands, without an error card", async () => {
    await opened();
    choose(BLUE);
    await pass(LEFT_MS);
    m.fails = 1;
    choose(RED);
    await pass(LEFT_MS);
    expect([brand().drawn, brand().applied, brand().kit]).toEqual([drawnOf(BLUE), BLUE, BLUE]);
    expect(brand().notDrawn).toBe(true);
    expect(m.record.get("a")).toEqual(BLUE);
    expect(clip().failure).toBeUndefined();
    expect(clip().status).toBe("ready");
    expect(scenes().at(-1)?.brand).toEqual(drawnOf(BLUE));
  });

  it("does not take a newer colour back, and draws it", async () => {
    await opened();
    const go = held();
    m.fails = 1;
    choose(RED);
    await pass(LEFT_MS);
    choose(GREEN);
    go();
    await pass(LEFT_MS);
    expect([brand().kit, brand().drawn, brand().notDrawn]).toEqual([GREEN, drawnOf(GREEN), false]);
    expect(m.record.get("a")).toEqual(GREEN);
    expect(clip().failure).toBeUndefined();
  });

  it("after a sign-out while it fails, neither the form nor the record of the other person is touched", async () => {
    await opened();
    const go = held();
    m.fails = 1;
    choose(RED);
    await pass(LEFT_MS);
    useBrandStore.setState({ sub: null, kit: null });
    applyBrand();
    go();
    await pass(LEFT_MS);
    expect([brand().kit, brand().drawn, brand().notDrawn]).toEqual([null, null, false]);
    expect(m.record.get("a")).toEqual(RED);
  });
});

describe("a brand that was only read, and cannot be drawn (P562)", () => {
  it("signed in with a short open: it stays in the form and on the device, is not tried again and again, and is drawn once the short is left", async () => {
    await opened();
    m.fails = 1;
    read("a", RED);
    await pass(LEFT_MS);
    expect([brand().kit, brand().drawn, brand().notDrawn]).toEqual([RED, null, true]);
    expect(m.record.get("a")).toEqual(RED);
    const tried = scenes().length;
    await update((e) => ({ ...e }), "scene", null);
    await pass(1_000);
    expect(scenes()).toHaveLength(tried + 1);
    expect(scenes().at(-1)?.brand).toBeUndefined();
    await backToShorts();
    await pass(LEFT_MS);
    expect([brand().drawn, brand().notDrawn]).toEqual([drawnOf(RED), false]);
  });

  it("another person's: the brand of the one before is neither drawn, nor shown, nor written for them", async () => {
    await opened();
    choose(BLUE);
    await pass(LEFT_MS);
    useBrandStore.setState({ sub: null, kit: null, applied: null });
    m.fails = 1;
    read("b", RED);
    await pass(LEFT_MS);
    expect([brand().kit, brand().drawn]).toEqual([RED, null]);
    expect([m.record.get("a"), m.record.get("b")]).toEqual([BLUE, RED]);
    expect(scenes().at(-1)?.brand).toBeUndefined();
  });

  it("the person changes while a colour fails: nothing of the one before comes back", async () => {
    await opened();
    choose(BLUE);
    await pass(LEFT_MS);
    const go = held();
    m.fails = 1;
    choose(GREEN);
    await pass(LEFT_MS);
    useBrandStore.setState({ sub: null, kit: null, applied: null });
    read("b", RED);
    go();
    await pass(LEFT_MS);
    expect([brand().kit, brand().drawn, brand().applied]).toEqual([RED, drawnOf(RED), RED]);
    expect(m.record.get("b")).toEqual(RED);
  });

  it("another tab's change is not taken back", async () => {
    await opened();
    choose(BLUE);
    await pass(LEFT_MS);
    m.fails = 1;
    read("a", RED);
    await pass(LEFT_MS);
    expect([m.record.get("a"), brand().kit, brand().drawn]).toEqual([RED, RED, drawnOf(BLUE)]);
  });

  it("a colour chosen before the saved brand was ever drawn goes back to the saved one", async () => {
    await opened();
    read("a", BLUE);
    choose(GREEN);
    choose(RED);
    m.fails = 1;
    await pass(LEFT_MS);
    expect([m.record.get("a"), brand().kit]).toEqual([BLUE, BLUE]);
    await pass(LEFT_MS);
    expect(brand().drawn).toEqual(drawnOf(BLUE));
  });
});

describe("the short is closed in the middle", () => {
  const list = () => [row(1, "ready"), row(2, "copied"), row(3, "copied")];

  it.each([
    ["the close is refused, because the worker draws", true],
    ["the close comes first in the worker, and the scene fails", false],
  ])("%s: the new brand stays, nobody is told of a failure, and the list goes on", async (_, refused) => {
    await opened(list());
    m.refuseClose = refused;
    const go = held();
    const close = () => backToShorts();
    if (!refused) {
      m.worker = m.worker.then(async () => {
        await m.hold;
      });
    }
    // "Back to all shorts" just before the change begins, or while it is drawn.
    const early = refused ? undefined : close();
    await pass();
    choose(BLUE);
    await pass(LEFT_MS);
    expect(clip().status).toBe("updating");
    const back = early ?? close();
    await pass(10);
    go();
    await back;
    await pass(50);
    expect(shorts().rows.map((r) => r.state)).toEqual(["ready", "ready", "ready"]);
    expect([clip().status, shorts().queue, shorts().open]).toEqual(["idle", "done", null]);
    expect([brand().drawn, brand().kit, brand().notDrawn]).toEqual([drawnOf(BLUE), BLUE, false]);
    expect(posters).toEqual([{ from: drawnOf(BLUE), to: drawnOf(BLUE) }, { from: drawnOf(BLUE), to: drawnOf(BLUE) }]);
  });
});

describe("the shorts of the background (D-1147)", () => {
  it("three shorts prepared while the brand changes three times: each ends ready, and it moves only between two", async () => {
    shorts().setRows(SOURCE, [row(1, "copied"), row(2, "copied"), row(3, "copied")]);
    const kits = [BLUE, RED, GREEN];
    let n = 0;
    // The change's wait ends while the short stands in the store as `ready`, its poster being drawn.
    posterTakes = async () => {
      choose(kits[n] ?? null);
      n += 1;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      expect(clip().status).toBe("ready");
    };
    const queue = prepareShorts(SOURCE, new AbortController().signal, poster);
    await pass(5_000);
    expect(await queue).toBe("done");
    expect(shorts().rows.map((r) => r.state)).toEqual(["ready", "ready", "ready"]);
    expect(posters).toEqual([
      { from: null, to: null },
      { from: drawnOf(BLUE), to: drawnOf(BLUE) },
      { from: drawnOf(RED), to: drawnOf(RED) },
    ]);
    expect(brand().drawn).toEqual(drawnOf(GREEN));
    // Not one scene was set by the change.
    expect(scenes()).toEqual([]);
    expect(clip().failure).toBeUndefined();
  });

  it("\"Export kept shorts\" pressed while the list still prepares: every file has the brand of the press, and a later change waits for the end", async () => {
    shorts().setRows(SOURCE, [row(1, "ready"), row(2, "ready"), row(3, "copied"), row(4, "copied")]);
    let release = (): void => undefined;
    m.preparing = (clipId) => (clipId === "clip-3" ? new Promise<void>((resolve) => (release = resolve)) : Promise.resolve());
    const queue = prepareShorts(SOURCE, new AbortController().signal, poster);
    await pass();
    expect(clip().status).toBe("importing");
    choose(BLUE, "moving");
    // The click: the change begins, and nobody waits for the short of the background.
    let settled = false;
    void brandSettled().then(() => (settled = true));
    await pass();
    expect([settled, brand().drawn]).toEqual([true, null]);
    m.exporting = (clipId) => {
      if (clipId === "clip-1") {
        choose(RED);
      }
    };
    const batch = beginExport();
    await pass(500);
    expect(shorts().exporting?.phase).toBe("running");
    release();
    await queue;
    for (let i = 0; i < 4; i += 1) {
      await pass(500);
      if (shorts().exporting?.phase === "waiting") {
        downloadWaiting();
      }
    }
    await batch;
    await pass(500);
    expect(m.exported).toEqual([
      { clipId: "clip-1", brand: drawnOf(BLUE) },
      { clipId: "clip-2", brand: drawnOf(BLUE) },
    ]);
    // Over: the other colour, and the list goes on to its last short.
    expect(brand().drawn).toEqual(drawnOf(RED));
    expect(shorts().rows.map((r) => r.state)).toEqual(["ready", "ready", "ready", "ready"]);
  });

  it("a short whose list was emptied by \"Start over\" is still nobody's", async () => {
    shorts().setRows(SOURCE, [row(1, "copied")]);
    posterTakes = async () => {
      shorts().clear();
      choose(BLUE);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    };
    const queue = prepareShorts(SOURCE, new AbortController().signal, poster);
    await pass(2_000);
    await queue;
    expect(scenes()).toEqual([]);
    expect([clip().status, brand().drawn]).toEqual(["idle", drawnOf(BLUE)]);
  });
});

describe("brandSettled", () => {
  it("starts what still waits, and resolves when the open clip shows it", async () => {
    await opened();
    const go = held();
    choose(BLUE, "moving");
    let settled = false;
    void brandSettled().then(() => (settled = true));
    await pass();
    expect([brand().drawn, settled]).toEqual([drawnOf(BLUE), false]);
    go();
    await pass();
    expect(settled).toBe(true);
    expect(scenes()).toHaveLength(1);
  });

  it("waits through an edit in hand for the change behind it", async () => {
    await opened();
    const go = held();
    void update((e) => ({ ...e }), "scene", null);
    await pass();
    choose(BLUE);
    let settled = false;
    void brandSettled().then(() => (settled = true));
    await pass(100);
    expect(settled).toBe(false);
    go();
    await pass();
    expect([settled, brand().drawn]).toEqual([true, drawnOf(BLUE)]);
  });

  it("never waits longer than two seconds, and not at all with nothing to wait for", async () => {
    await brandSettled();
    await opened();
    held();
    choose(BLUE);
    let settled = false;
    void brandSettled().then(() => (settled = true));
    await pass(SETTLE_MS - 1);
    expect(settled).toBe(false);
    await pass(1);
    expect(settled).toBe(true);
  });
});
