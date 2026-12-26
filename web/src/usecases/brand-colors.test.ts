import { describe, expect, it } from "vitest";

import FIXTURE from "../../../fixtures/brand/colors.json";
import { BRAND_MIN_CONTRAST, closeToWhite, contrast, drawnColor, isHex, oklch, PANEL, threeToSix } from "./brand-colors";

// V6.10 (v6.10implementation D-1111, §7.1). The scene's test (`brand_theme.rs`) reads the same fixture.

const channels = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Every colour with channels of 0, 51, 102, …: 216 of them. */
const GRID = [0, 51, 102, 153, 204, 255].flatMap((r) =>
  [0, 51, 102, 153, 204, 255].flatMap((g) => [0, 51, 102, 153, 204, 255].map((b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`)),
);

describe("the colour that is drawn", () => {
  it("is the fixture's, row by row, by the constants the fixture was made with", () => {
    expect(FIXTURE.colors.length).toBeGreaterThan(20);
    expect([FIXTURE.panel, FIXTURE.min_contrast]).toEqual([PANEL, BRAND_MIN_CONTRAST]);
    for (const row of FIXTURE.colors) {
      expect({ chosen: row.chosen, ...drawnColor(row.chosen) }).toEqual({ chosen: row.chosen, hex: row.drawn, why: row.why });
    }
  });

  // The plan's table is of 5.5; TE-82 raised the number once (P543), and these are the plan's colours at 6.5.
  it("agrees with the plan's table, made again at 6.5, within 1 in each channel", () => {
    const table = { "#0a1f5c": "#7697de", "#0000ff": "#6394ff", "#ff0000": "#ff6452", "#800000": "#ed7362", "#006400": "#57a951", "#4b0082": "#b27df9", "#5d4037": "#b19085" };
    for (const [chosen, drawn] of Object.entries(table)) {
      const got = channels(drawnColor(chosen).hex);
      expect(channels(drawn).every((v, i) => Math.abs(v - (got[i] ?? Number.NaN)) <= 1)).toBe(true);
    }
  });

  it("always reads on the panel; a readable colour is itself, a dark one is lighter with its hue kept within 2 degrees", () => {
    const seen = { exact: 0, lifted: 0, neutral: 0 };
    for (const chosen of GRID) {
      const { hex, why } = drawnColor(chosen);
      seen[why] += 1;
      expect(contrast(hex, PANEL)).toBeGreaterThanOrEqual(BRAND_MIN_CONTRAST);
      if (why === "exact") {
        expect(hex).toBe(chosen);
      } else if (why === "neutral") {
        expect(hex).toBe("#ffffff");
      } else {
        const [before, after] = [oklch(chosen), oklch(hex)];
        const turn = Math.abs(((after.h - before.h + 540) % 360) - 180);
        expect(contrast(chosen, PANEL)).toBeLessThan(BRAND_MIN_CONTRAST);
        expect(after.l).toBeGreaterThan(before.l);
        expect(turn, `${chosen} to ${hex}`).toBeLessThan(2);
        // No lighter than it must be.
        expect(contrast(hex, PANEL)).toBeLessThan(BRAND_MIN_CONTRAST + 0.12);
      }
    }
    expect(Math.min(seen.exact, seen.lifted, seen.neutral)).toBeGreaterThan(3);
  });

  it("drawn again it stays the same", () => {
    for (const { hex } of GRID.map(drawnColor)) {
      expect(drawnColor(hex).hex).toBe(hex);
    }
  });

  it("does not mind upper or lower case, and answers in lower case", () => {
    expect(drawnColor("#0A1F5C")).toEqual(drawnColor("#0a1f5c"));
    expect(drawnColor("#FFD60A")).toEqual({ hex: "#ffd60a", why: "exact" });
  });
});

describe("what a person types", () => {
  it("takes six digits as a colour and nothing else", () => {
    expect(["#3b82f6", "#3B82F6", "#000000"].every(isHex)).toBe(true);
    expect(["", "#", "3b82f6", "#3b82f", "#3b82f60", "#3b82fg", " #3b82f6", "#3b82f6\n", "red", "#abc"].some(isHex)).toBe(false);
  });

  it("reads three digits as six, and leaves everything else", () => {
    expect(threeToSix("#abc")).toBe("#aabbcc");
    expect(threeToSix("#F0A")).toBe("#FF00AA");
    expect(["", "#ab", "#abcd", "abc", "#xyz", "#3b82f6"].map(threeToSix)).toEqual(["", "#ab", "#abcd", "abc", "#xyz", "#3b82f6"]);
  });

  it("says which drawn colours are too close to white", () => {
    expect(["#ffffff", "#fff8e7"].every(closeToWhite)).toBe(true);
    // Editorial's own cream, the palest accent of today, and today's yellow.
    expect(["#ffe08a", "#ffd60a"].some(closeToWhite)).toBe(false);
    // As the plan's rule has it (contrast alone, 1.07), pure yellow counts too.
    expect(closeToWhite("#ffff00")).toBe(true);
  });
});
