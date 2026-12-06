// V6.6b (P295, D-691): the worker's inputs name catalog 4 only in a build
// with `finished_look`; without it they are the objects of before.
import { describe, expect, it } from "vitest";

import { CATALOG_LOOK, CATALOG_VERSION } from "../gen/domain";

import { atCatalog, LOOK_ON } from "./look-catalog";

describe("the catalog a worker input names", () => {
  it("the numbers are the generated ones: 2 and 4", () => {
    expect([CATALOG_VERSION, CATALOG_LOOK]).toEqual([2, 4]);
  });

  it("where no build set the flag it is off", () => {
    expect(LOOK_ON).toBe(false);
  });

  it("without the flag the input is the same object, with no new member", () => {
    const input = { transcript: { words: [] }, plan: { catalog: 2 }, wordEdits: {} };
    const before = JSON.stringify(input);
    expect(atCatalog(input)).toBe(input);
    expect(atCatalog(input, false)).toBe(input);
    expect("catalog" in input).toBe(false);
    expect(JSON.stringify(atCatalog(input))).toBe(before);
  });

  it("with the flag it is a copy that names catalog 4, and the input is not changed", () => {
    const input = { transcript: { words: [] }, plan: { catalog: 4 }, wordEdits: {} };
    const before = JSON.stringify(input);
    const named = atCatalog(input, true);
    expect(named).not.toBe(input);
    expect(named).toEqual({ ...input, catalog: 4 });
    expect(JSON.stringify(input)).toBe(before);
    // Every member of before is the same value, not a copy.
    expect(named.plan).toBe(input.plan);
    expect(named.transcript).toBe(input.transcript);
  });
});
