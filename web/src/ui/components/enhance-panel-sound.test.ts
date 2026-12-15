// V6.7 (v6.7implementation §12, D-726; P351, M8 line 3): the Enhance panel
// with and without `music`, drawn to markup. Without the flag it holds its two
// switches of V6.2 and nothing of the sound, and reads nothing of it; with the
// flag it gains the Music and Sound effects rows.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ music: false, facts: 0 }));
/** The open clip as the panel reads it (a store's hook draws its initial state when rendered to markup). */
const clip = vi.hoisted(() => ({ clipId: "clip-1", plan: undefined, edit: { sound: { effects: true, music: true } } }));

vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return {
    ...real,
    get FEATURES() {
      return { ...real.FEATURES, motion: true, finished_look: m.music, music: m.music };
    },
  };
});
vi.mock("../../usecases/set-sound", () => ({
  setClipSound: () => Promise.resolve(),
  soundRowFacts: () => {
    m.facts += 1;
    return Promise.resolve({ suggestion: undefined, bed: "quiet" });
  },
}));

vi.mock("../../state/clip-store", () => ({ useClipStore: <T>(select: (state: typeof clip) => T): T => select(clip) }));

const { EnhancePanel } = await import("./EnhancePanel");

const draw = () => renderToStaticMarkup(createElement(EnhancePanel));
const switches = (markup: string) => markup.match(/role="switch"/g)?.length ?? 0;

describe("the Enhance panel and the sound (M8)", () => {
  beforeEach(() => {
    m.facts = 0;
  });

  it("without music: Voice cleanup and Motion only, nothing of the sound drawn or read", () => {
    m.music = false;
    const markup = draw();
    expect(switches(markup)).toBe(2);
    expect(markup).toContain('data-testid="enhance-voice"');
    expect(markup).toContain('data-testid="enhance-motion"');
    expect(markup).not.toMatch(/data-testid="sound-|Music|Sound effects/);
    expect(m.facts).toBe(0);
  });

  it("with music: the Music row (switch, Change) and the Sound effects row (switch, its line) after the two", () => {
    m.music = true;
    const markup = draw();
    expect(switches(markup)).toBe(4);
    expect(markup.indexOf('data-testid="enhance-motion"')).toBeLessThan(markup.indexOf('data-testid="sound-rows"'));
    for (const id of ["sound-music", "sound-change", "sound-effects"]) {
      expect(markup).toContain(`data-testid="${id}"`);
    }
    expect(markup).toContain("Whooshes and pops on what appears.");
    expect(markup).not.toContain('data-testid="sound-list"');
  });
});
