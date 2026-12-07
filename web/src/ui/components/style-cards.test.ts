// V6.6b (P308, v6.6bimplementation D-678): the Style tab lists four styles
// on a build without `finished_look` and ten with it, in the order the worker
// draws their frames, each with its name and line.

import { describe, expect, it } from "vitest";

import { DEFAULTS } from "../../config/features";
import { lookCopy } from "../../copy/look";
import { messages } from "../../copy/messages";
import { CARD_STYLES, LOOK_STYLES, offeredStyles } from "../../usecases/style-thumbnails";

import { styleCards } from "./style-cards";

const OFF = { finished_look: false };
const ON = { finished_look: true };

describe("the Style tab's cards", () => {
  it("without the flag: the four styles of before, as they were", () => {
    expect(styleCards(OFF)).toEqual([
      { id: "clean", name: "Clean", line: messages.style.cleanLine },
      { id: "bold", name: "Bold", line: messages.style.boldLine },
      { id: "tech", name: "Mono", line: messages.style.monoLine },
      { id: "glow", name: "Glow", line: messages.plan.glowLine },
    ]);
  });

  it("with the flag: ten, the six presets after the four", () => {
    const cards = styleCards(ON);
    expect(cards.map((card) => card.id)).toEqual(["clean", "bold", "tech", "glow", "punch", "solo", "comic", "editorial", "neon", "type", "silk"]);
    expect(cards.slice(0, 4)).toEqual(styleCards(OFF));
    expect(cards.slice(4).map((card) => card.name)).toEqual(["Punch", "Solo", "Comic", "Editorial", "Neon", "Type", "Silk"]);
    for (const card of cards.slice(4)) {
      expect(card.line.length).toBeGreaterThan(20);
      expect(card.line.endsWith(".")).toBe(true);
    }
  });

  it("the names are the plan's, one for each preset", () => {
    expect(Object.keys(lookCopy.styles)).toEqual([...LOOK_STYLES]);
    expect(Object.values(lookCopy.styles).map((style) => style.name)).toEqual(["Punch", "Solo", "Comic", "Editorial", "Neon", "Type", "Silk"]);
  });

  it("a build as shipped offers four: the flag is off by default", () => {
    expect(DEFAULTS.finished_look).toBe(false);
    expect(styleCards()).toHaveLength(4);
    expect(offeredStyles()).toBe(CARD_STYLES);
  });

  it("the worker is asked for the cards' styles in the cards' order", () => {
    expect(offeredStyles(ON)).toEqual(styleCards(ON).map((card) => card.id));
    expect(offeredStyles(OFF)).toEqual(styleCards(OFF).map((card) => card.id));
  });

  it("Silk is the eleventh card, offered only with the flag (P311h, D-701)", () => {
    const cards = styleCards(ON);
    expect(cards).toHaveLength(11);
    expect(cards[10]).toEqual({ id: "silk", name: "Silk", line: lookCopy.styles.silk.line });
    expect(lookCopy.styles.silk.line.endsWith(".")).toBe(true);
    expect(styleCards(OFF).some((card) => card.id === "silk")).toBe(false);
    expect(offeredStyles(OFF)).not.toContain("silk");
  });
});
