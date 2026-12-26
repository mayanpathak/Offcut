// The brand's record on this device (v6.10implementation D-1124, §6.6).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BrandKit } from "../state/brand-store";
import { allLogos, changeKit, readKit, removeKit, writeKit } from "./brand-repo";
import { metaGet, metaSet } from "./db";
import { META_KEYS } from "./schema";

const meta = vi.hoisted(() => new Map<string, unknown>());

// The `meta` store as `db.ts` gives it: what comes out is a copy of what went in.
vi.mock("./db", () => ({
  metaGet: (key: string) => Promise.resolve(structuredClone(meta.get(key))),
  metaSet: (key: string, value: unknown) => Promise.resolve(void meta.set(key, structuredClone(value))),
}));

const FULL: BrandKit = {
  main: "#0a1f5c",
  second: "#ffd60a",
  font: "heavy",
  logo: { sha16: "00ff00ff00ff00ff", w: 200, h: 60 },
  logoOn: true,
  corner: "top_right",
};
const PLAIN: BrandKit = { font: "modern", logoOn: true, corner: "top_left" };

beforeEach(() => {
  meta.clear();
});

describe("the brand's record", () => {
  it("keeps one kit an account, exactly as it was set", async () => {
    expect(await readKit("a")).toBeNull();
    await writeKit("a", FULL);
    await writeKit("b", PLAIN);
    expect(await readKit("a")).toEqual(FULL);
    expect(await readKit("b")).toEqual(PLAIN);
    expect(await readKit("c")).toBeNull();
    expect(await metaGet(META_KEYS.brandKit)).toEqual({ v: 1, kits: { a: FULL, b: PLAIN } });
  });

  it("removes one account's and leaves the other's", async () => {
    await writeKit("a", FULL);
    await writeKit("b", PLAIN);
    await removeKit("a");
    expect(await readKit("a")).toBeNull();
    expect(await readKit("b")).toEqual(PLAIN);
  });

  it("writes nothing for an account without one", async () => {
    await removeKit("a");
    expect(await metaGet(META_KEYS.brandKit)).toBeUndefined();
  });

  it("reads again before a write: a kit another tab wrote meanwhile stays", async () => {
    await readKit("a");
    await metaSet(META_KEYS.brandKit, { v: 1, kits: { b: PLAIN } });
    await writeKit("a", FULL);
    expect(await readKit("b")).toEqual(PLAIN);
  });

  it("names each logo file once, whoever has it", async () => {
    await writeKit("a", FULL);
    await writeKit("b", { ...PLAIN, ...(FULL.logo === undefined ? {} : { logo: FULL.logo }) });
    await writeKit("c", { ...PLAIN, logo: { sha16: "0123456789abcdef", w: 72, h: 72 } });
    await writeKit("d", PLAIN);
    expect(await allLogos()).toEqual(["00ff00ff00ff00ff", "0123456789abcdef"]);
  });

  it.each([
    ["nothing", undefined],
    ["a word", "kit"],
    ["another version", { v: 2, kits: { a: FULL } }],
    ["no list", { v: 1 }],
    ["a list that is none", { v: 1, kits: 3 }],
    ["a colour that is none", { v: 1, kits: { a: { ...FULL, main: "red" } } }],
    ["a colour in capitals", { v: 1, kits: { a: { ...FULL, second: "#FFD60A" } } }],
    ["another font", { v: 1, kits: { a: { ...FULL, font: "arial" } } }],
    ["another corner", { v: 1, kits: { a: { ...FULL, corner: "bottom_left" } } }],
    ["no switch", { v: 1, kits: { a: { font: "modern", corner: "top_left" } } }],
    ["a logo with a path for a name", { v: 1, kits: { a: { ...FULL, logo: { sha16: "../../clips/x", w: 1, h: 1 } } } }],
    ["a logo without a size", { v: 1, kits: { a: { ...FULL, logo: { sha16: "00ff00ff00ff00ff", w: 0, h: 60 } } } }],
    ["null", { v: 1, kits: { a: null } }],
  ])("reads %s as no kit", async (_, stored) => {
    await metaSet(META_KEYS.brandKit, stored);
    expect(await readKit("a")).toBeNull();
    expect(await allLogos()).toEqual([]);
  });

  it("does not lose one account's kit for the damage of another's, and drops members it does not know", async () => {
    await metaSet(META_KEYS.brandKit, { v: 1, kits: { a: { font: 1 }, b: { ...PLAIN, more: true } } });
    expect(await readKit("a")).toBeNull();
    expect(await readKit("b")).toEqual(PLAIN);
  });

  it("P545: a change reads the record again just before it writes, and two at once end one after the other", async () => {
    await writeKit("a", PLAIN);
    const [first, second] = await Promise.all([
      changeKit("a", (kit) => (kit === null ? null : { ...kit, main: "#112233" })),
      changeKit("a", (kit) => (kit === null ? null : { ...kit, font: "heavy" })),
    ]);
    expect(first).toEqual({ ...PLAIN, main: "#112233" });
    expect(second).toEqual({ ...PLAIN, main: "#112233", font: "heavy" });
    expect(await readKit("a")).toEqual(second);
  });

  it("P545: a change that answers what it was given writes nothing", async () => {
    await writeKit("a", PLAIN);
    const before = meta.get(META_KEYS.brandKit);
    expect(await changeKit("a", (kit) => kit)).toEqual(PLAIN);
    expect(meta.get(META_KEYS.brandKit)).toBe(before);
  });
});
