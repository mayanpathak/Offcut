// @vitest-environment jsdom
// One change of the brand by the person (v6.10implementation D-1125, §6.5): the form at once, the record beside it.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EditState, EditPlan } from "../gen/domain";
import { type BrandKit, type DrawnBrand, useBrandStore } from "../state/brand-store";
import * as clipStore from "../state/clip-store";
import { useHistoryStore } from "../state/history";
import { clearBrand, EMPTY_KIT, setBrand, setUseMyBrand } from "./set-brand";
import { redo, undo } from "./undo-redo";

const m = vi.hoisted(() => ({
  record: new Map<string, unknown>(),
  /** What the next writes throw. */
  refuse: [] as Error[],
  unreadable: false,
  hold: undefined as undefined | Promise<void>,
  applied: [] as string[],
  scenes: [] as { brand?: unknown; brand_off?: boolean }[],
  stored: new Map<string, unknown>(),
}));

vi.mock("../persistence/db", () => ({
  metaGet: (key: string) => (m.unreadable ? Promise.reject(new Error("closed")) : Promise.resolve(structuredClone(m.record.get(key)))),
  metaSet: async (key: string, value: unknown) => {
    await m.hold;
    const error = m.refuse.shift();
    if (error !== undefined) {
      throw error;
    }
    m.record.set(key, structuredClone(value));
  },
}));
vi.mock("./apply-brand", () => ({ applyBrand: (how: string) => m.applied.push(how) }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({
  put: (clipId: string, value: { editState: unknown }) => {
    m.stored.set(clipId, structuredClone(value.editState));
    return Promise.resolve();
  },
}));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), swapAudio: () => undefined, scrub: () => Promise.resolve() }));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => undefined, swapStereoOnNewCues: () => undefined, swapStereoOnNewPlan: () => undefined }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (p: { edit: EditState & { brand?: DrawnBrand } }) => {
          m.scenes.push(p.edit);
          return Promise.resolve({ dropped: [], chunks: [] });
        },
      },
    },
  };
});

const NO_ROOM = (): Error => new DOMException("full", "QuotaExceededError");
const brand = () => useBrandStore.getState();
const recorded = (sub = "a") => (m.record.get("brandKit") as { kits: Record<string, BrandKit> } | undefined)?.kits[sub];
const main = (hex: string) => (kit: BrandKit): BrandKit => ({ ...kit, main: hex });
const second = (hex: string) => (kit: BrandKit): BrandKit => ({ ...kit, second: hex });
/** Another tab writes the record. */
const elsewhere = (kit: BrandKit) => m.record.set("brandKit", { v: 1, kits: { a: kit } });

function ready(clipId: string, edit?: EditState): void {
  const initial = clipStore.useClipStore.getInitialState();
  clipStore.useClipStore.setState(
    { ...initial, status: "ready", clipId: clipId as never, transcript: { words: [] } as never, plan: { items: [], cuts: [] } as unknown as EditPlan, timeMap: { segments: [] }, edit: edit ?? initial.edit },
    true,
  );
  useHistoryStore.setState(useHistoryStore.getInitialState(), true);
}

beforeEach(() => {
  Object.assign(m, { refuse: [], unreadable: false, hold: undefined, applied: [], scenes: [] });
  m.record.clear();
  m.stored.clear();
  useBrandStore.setState({ ...useBrandStore.getInitialState(), sub: "a" }, true);
});

describe("setBrand", () => {
  it("shows a change at once, hands it on, and keeps it on the device", async () => {
    useBrandStore.setState({ notDrawn: true });
    const saving = setBrand(main("#1a73e8"), "moving");
    expect([brand().kit, brand().notDrawn]).toEqual([{ ...EMPTY_KIT, main: "#1a73e8" }, false]);
    expect(m.applied).toEqual(["moving"]);
    expect(await saving).toBe("saved");
    expect(recorded()).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
    expect(m.applied).toEqual(["moving"]);
  });

  it("signed out, nothing is set and nothing is written", async () => {
    useBrandStore.setState({ sub: null });
    expect(await setBrand(main("#1a73e8"), "left")).toBe("signed_out");
    expect([brand().kit, m.applied, m.record.size]).toEqual([null, [], 0]);
  });

  it.each([
    ["no room", NO_ROOM(), "no_room"],
    ["any other refusal", new Error("closed"), "failed"],
  ])("%s: the form and the shorts go back to the brand the device holds", async (_, refusal, answer) => {
    await setBrand(main("#1a73e8"), "left");
    m.applied = [];
    m.refuse = [refusal];
    expect(await setBrand(main("#ff0000"), "left")).toBe(answer);
    expect(brand().kit).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
    expect(recorded()).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
    expect(m.applied).toEqual(["left", "left"]);
  });

  it("storage that cannot be read either: back to what the form showed", async () => {
    await setBrand(main("#1a73e8"), "left");
    m.unreadable = true;
    expect(await setBrand(main("#ff0000"), "left")).toBe("failed");
    expect(brand().kit).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
  });

  it("a write that failed takes back neither a newer choice nor another person's brand", async () => {
    await setBrand(main("#1a73e8"), "left");
    m.refuse = [NO_ROOM()];
    const first = setBrand(main("#ff0000"), "left");
    const newer = setBrand(second("#00ff00"), "left");
    expect([await first, await newer]).toEqual(["no_room", "saved"]);
    // What the device holds is what the form shows: the change that was refused is in neither.
    expect(recorded()).toEqual({ ...EMPTY_KIT, main: "#1a73e8", second: "#00ff00" });
    expect(brand().kit).toEqual(recorded());

    m.refuse = [NO_ROOM()];
    const last = setBrand(main("#ff0000"), "left");
    useBrandStore.setState({ sub: "b", kit: null });
    expect(await last).toBe("no_room");
    expect(brand().kit).toBeNull();
  });

  it("two quick changes end with the second, and both in the record", async () => {
    await Promise.all([setBrand(main("#111111"), "moving"), setBrand(main("#222222"), "moving"), setBrand(second("#333333"), "left")]);
    expect(brand().kit).toEqual({ ...EMPTY_KIT, main: "#222222", second: "#333333" });
    expect(recorded()).toEqual(brand().kit);
  });

  it("what another tab set stays, but for what this change is about, and the form shows it", async () => {
    await setBrand(main("#1a73e8"), "left");
    elsewhere({ ...EMPTY_KIT, main: "#abcdef", font: "comic", corner: "top_right" });
    expect(await setBrand(second("#00ff00"), "left")).toBe("saved");
    const both = { ...EMPTY_KIT, main: "#abcdef", font: "comic", corner: "top_right", second: "#00ff00" };
    expect(recorded()).toEqual(both);
    expect(brand().kit).toEqual(both);
    expect(m.applied.at(-1)).toBe("left");
  });

  it("the write is for the account of the moment of the change", async () => {
    let go = (): void => undefined;
    m.hold = new Promise((resolve) => (go = resolve));
    const saving = setBrand(main("#1a73e8"), "left");
    useBrandStore.setState({ sub: "b", kit: null });
    go();
    await saving;
    expect(recorded("a")).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
    expect(recorded("b")).toBeUndefined();
    expect(brand().kit).toBeNull();
  });

  it("\"Remove my brand\" leaves an empty one", async () => {
    await setBrand((kit) => ({ ...main("#1a73e8")(kit), font: "heavy", corner: "top_right" }), "left");
    expect(await clearBrand()).toBe("saved");
    expect([brand().kit, recorded()]).toEqual([EMPTY_KIT, EMPTY_KIT]);
  });
});

describe("\"Use my brand\" on one short", () => {
  const drawn: DrawnBrand = { main: "#ff8877" };
  const lastScene = () => m.scenes.at(-1);

  it("off is a step of the history like any other: undone, redone, kept with the short", async () => {
    useBrandStore.setState({ drawn });
    ready("one");
    await setUseMyBrand(false);
    expect(clipStore.useClipStore.getState().edit.brand_off).toBe(true);
    expect([lastScene()?.brand, lastScene()?.brand_off]).toEqual([undefined, undefined]);
    expect(m.stored.get("one")).toMatchObject({ brand_off: true });
    expect(useHistoryStore.getState().past).toHaveLength(1);
    await undo();
    expect("brand_off" in clipStore.useClipStore.getState().edit).toBe(false);
    expect(lastScene()?.brand).toEqual(drawn);
    await redo();
    expect(lastScene()?.brand).toBeUndefined();
    await setUseMyBrand(true);
    // On again, the member is gone: the edit is the one of before.
    expect("brand_off" in clipStore.useClipStore.getState().edit).toBe(false);
    expect(lastScene()?.brand).toEqual(drawn);
  });

  it("the same again changes nothing, and another short is not touched", async () => {
    useBrandStore.setState({ drawn });
    ready("one");
    await setUseMyBrand(true);
    expect([m.scenes.length, useHistoryStore.getState().past.length]).toEqual([0, 0]);
    await setUseMyBrand(false);
    ready("two");
    await setUseMyBrand(true);
    expect("brand_off" in clipStore.useClipStore.getState().edit).toBe(false);
    expect(m.stored.has("two")).toBe(false);
    expect(brand().drawn).toBe(drawn);
  });
});
