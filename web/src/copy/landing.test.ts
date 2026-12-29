// The landing page says what is live (v6.10implementation D-1146, §10.6, DC-89): the founder's words of CP 2, with the
// brand's flag off and on, and those of the new background and the title behind the head (V6.11, DC-93). The numbers in
// them are the product's own limits.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { SOURCE_LIMITS, type StyleId } from "../gen/domain";

const m = vi.hoisted(() => ({ brand_kit: false, new_background: false, words_behind: false }));
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, get brand_kit() { return m.brand_kit; }, get new_background() { return m.new_background; }, get words_behind() { return m.words_behind; } } };
});
const page = async (brand: boolean, background = false, title = false) => {
  Object.assign(m, { brand_kit: brand, new_background: background, words_behind: title });
  const { landingCopy, pricingCopy } = await import("./landing");
  return { soon: landingCopy.soon, features: landingCopy.features.cards, lead: landingCopy.beforeAfter.lead, prices: pricingCopy, all: JSON.stringify([landingCopy, pricingCopy]) };
};
const BRAND = "Your logo, colours and font";

beforeEach(() => void vi.resetModules());

describe.each([false, true])("the landing page's words, the brand's flag %s", (brand) => {
  it("name as live what is live, with the product's own limits", async () => {
    const { soon } = await page(brand);
    expect(soon.today.title).toBe("Also in Offcut today");
    expect(soon.today.items.map((i) => i.title)).toEqual([
      "Long videos",
      "An edit plan from your words",
      "Pauses trimmed",
      "Framing that follows you",
      "The finished look",
      "Music",
      "B-roll and layouts",
    ]);
    expect([SOURCE_LIMITS.MAX_SOURCE_DURATION, SOURCE_LIMITS.MAX_LINK_SOURCE_DURATION]).toEqual([45 * 60_000, 90 * 60_000]);
    expect(soon.today.items[0]?.line).toBe("Shorts from one long video, up to 45 minutes, or 90 from a YouTube link.");
  });

  it("promise nothing that was cut, and nothing untrue", async () => {
    const { all, soon, features, lead } = await page(brand);
    for (const gone of ["Edit by asking", "back catalogue", "emory", "remember", "Three styles", "same length", "Nothing is cut", "20 minutes", "4K"]) {
      expect(all).not.toContain(gone);
    }
    expect(soon.later.items.map((i) => i.title)).toEqual(["New backgrounds", "Your title behind you"]);
    expect([features.voice.title, lead]).toEqual(["A cleaner voice", "The same take, only better to watch."]);
    expect(features.voice.body).toContain("Pauses can be trimmed, and every cut can be restored.");
    // "Eleven": the styles there are.
    const styles: Record<StyleId, true> = { clean: true, bold: true, tech: true, glow: true, punch: true, solo: true, comic: true, editorial: true, neon: true, type: true, silk: true };
    expect(Object.keys(styles)).toHaveLength(11);
    expect(features.captions.body).toContain("Eleven styles, Clean, Bold and Mono among them.");
  });
});

it("with the flag off the brand is coming, and no price names it", async () => {
  const { soon, prices } = await page(false);
  expect(soon.next.items).toEqual([{ title: "Brand kit", line: `${BRAND} on every short.` }]);
  expect([prices.free.everything, prices.creator.features]).toEqual(["Every feature above", ["Unlimited exports", "1080p, no watermark"]]);
});

it("with the flag on it is Creator's, Free sees it in the preview, and it is coming no more", async () => {
  const { soon, prices } = await page(true);
  expect(soon.next.items).toEqual([]);
  expect(prices.free.everything).toBe("Every feature above, your brand in the preview");
  expect(prices.creator.features).toEqual(["Unlimited exports", "1080p, no watermark", BRAND]);
});

// The founder's yes at CP 3 (2026-12-29); plan §10.8.
it.each([
  [false, false, ["New backgrounds", "Your title behind you"], [], "Every feature above, your brand in the preview"],
  [true, false, ["Your title behind you"], ["New backgrounds"], "Every feature above; your brand and new backgrounds as a preview"],
  [false, true, ["New backgrounds"], ["Your title behind you"], "Every feature above; your brand and the title behind you as a preview"],
  [true, true, [], ["New backgrounds", "Your title behind you"], "Every feature above; your brand, new backgrounds and the title behind you as a preview"],
])("the background %s, the title behind %s: one is on the way until it is live, then it is a card and a price's line", async (background, title, coming, live, free) => {
  const { all, soon, prices } = await page(true, background, title);
  expect(soon.later.items.map((i) => i.title)).toEqual(coming);
  expect(soon.today.items.slice(7).map((i) => i.title)).toEqual(live);
  expect(prices.free.everything).toBe(free);
  expect(prices.creator.features).toEqual(["Unlimited exports", "1080p, no watermark", BRAND, ...live]);
  // With nothing left to come, nothing says that something is.
  expect([/Coming soon"/.test(all.replace('"chip":"Coming soon"', "")), all.includes("In development")]).toEqual([coming.length > 0, coming.length > 0]);
  expect(all).not.toMatch(/looks? real|realistic|100%/iu);
});
