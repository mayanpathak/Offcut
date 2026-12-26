import { afterEach, describe, expect, it } from "vitest";

import type { EditState } from "../gen/domain";
import { brandedEdit, type DrawnBrand, posterKey, useBrandStore } from "./brand-store";

// V6.10 (P539, v6.10implementation D-1110, D-1122, §6.1).
const EDIT: EditState = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0, caption_position: 1, highlight_numbers: true };
const KIT: DrawnBrand = { main: "#6989d0", second: "#ffff00", font: "heavy", logo: { sha16: "0011223344556677", w: 200, h: 80, corner: "top_left" } };

afterEach(() => {
  useBrandStore.setState(useBrandStore.getInitialState(), true);
});

describe("the kit beside an edit", () => {
  it("everything is empty at the start, and an edit goes through as the same object", () => {
    expect(useBrandStore.getState()).toEqual({ sub: null, kit: null, drawn: null, applied: null, notDrawn: false, logosLost: 0 });
    expect(brandedEdit(EDIT)).toBe(EDIT);
  });

  it("the store's kit is in the drawn edit, and the edit itself is not touched", () => {
    useBrandStore.setState({ drawn: KIT });
    const before = JSON.stringify(EDIT);
    expect(brandedEdit(EDIT)).toEqual({ ...EDIT, brand: KIT });
    expect(JSON.stringify(EDIT)).toBe(before);
  });

  it("`brand_off` takes the kit away and is itself no picture, also with no kit", () => {
    const off: EditState = { ...EDIT, brand_off: true };
    expect(brandedEdit(off, KIT)).toEqual(EDIT);
    expect(brandedEdit(off, null)).toEqual(EDIT);
    expect(Object.keys(brandedEdit(off, null))).not.toContain("brand_off");
    expect(brandedEdit({ ...EDIT, brand_off: false }, KIT)).toEqual({ ...EDIT, brand: KIT });
  });

  it("a second colour is drawn only with a main one, and a kit that changes nothing is none", () => {
    expect(brandedEdit(EDIT, { second: "#ffff00" })).toBe(EDIT);
    expect(brandedEdit(EDIT, {})).toBe(EDIT);
    expect(brandedEdit(EDIT, { second: "#ffff00", font: "comic" })).toEqual({ ...EDIT, brand: { font: "comic" } });
  });
});

describe("what a poster shows of a kit", () => {
  it("its colours and its font, not its logo", () => {
    const { logo, ...rest } = KIT;
    expect(posterKey(KIT)).toBe(JSON.stringify(rest));
    expect(posterKey(KIT)).toBe(posterKey(rest));
    expect(posterKey({ logo } as DrawnBrand)).toBe("");
    expect(posterKey(null)).toBe("");
    expect(posterKey({ main: "#6989d0" })).not.toBe(posterKey({ main: "#6989d1" }));
    // The order the members were set in does not count.
    expect(posterKey({ font: "heavy", second: "#ffff00", main: "#6989d0" })).toBe(posterKey(KIT));
  });
});
