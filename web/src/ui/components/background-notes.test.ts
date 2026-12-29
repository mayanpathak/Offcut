// @vitest-environment jsdom
// Refused and warned (v6.11implementation D-1190, D-1191, §10.2): each row of the table word for word, and what a person
// sees of it: at most two warnings at once, the rest under "More".

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundNotes as copy } from "../../copy/background";
import type { Refusal } from "../../state/background-store";
import { useClipStore } from "../../state/clip-store";
import type { Fact } from "../../workers/bake/bake-protocol";
import { BackgroundNotes, refusalWords } from "./BackgroundNotes";

const TWO = "There are two people in this short. This works with one person.";
const HEAD = "Your head touches the top of the picture, so your hair would look cut off. Record with some room above your head.";
const NOBODY = "We could not find a person in this short.";
const SPLIT = "This short shows two pictures or a screen, so the background cannot be changed.";
const FAR = "You are far from the camera. It may look soft.";
const DESK = "A table in front of you disappears, so the picture is cut above it. Look at the picture closely.";
const MOVES = "The camera moves in this video. The new wall stays still, so it may look strange.";
const CHANGES = "This short uses more than one camera view. You may jump in size.";
const BLURRY = "This video is low quality, so the edges will be soft.";
const CAPTIONS = "You moved your captions. Check that they are not on your face in the new room.";

let root: Root;
let host: HTMLElement;
function show(facts: Fact[], captionsAt = 1): void {
  useClipStore.setState(({ edit }) => ({ edit: { ...edit, caption_position: captionsAt } }));
  act(() => root.render(createElement(BackgroundNotes, { facts })));
}
/** What stands there at once, and what "More" holds. */
const atOnce = (): (string | null)[] => [...host.querySelectorAll("li")].filter((li) => li.closest("details") === null).map((li) => li.textContent);
const under = (): (string | null)[] => [...host.querySelectorAll("details li")].map((li) => li.textContent);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("§10.2, word for word", () => {
  it.each<[Refusal, string]>([
    ["two_people", TWO],
    ["head_cut", HEAD],
    ["nobody", NOBODY],
    ["split", SPLIT],
  ])("refused: %s", (refused, words) => {
    expect(refusalWords(refused)).toBe(words);
  });

  it.each<[Fact, string]>([
    ["far", FAR],
    ["desk", DESK],
    ["camera_moves", MOVES],
    ["camera_changes", CHANGES],
    ["blurry", BLURRY],
  ])("warned: %s", (fact, words) => {
    show([fact]);
    expect(atOnce()).toEqual([words]);
    expect(host.querySelector("details")).toBeNull();
  });

  it("captions moved by hand, from the short's own edit", () => {
    show([], 0.4);
    expect(atOnce()).toEqual([CAPTIONS]);
    act(() => useClipStore.setState(({ edit }) => ({ edit: { ...edit, caption_position: 1 } })));
    expect(host.textContent).toBe("");
  });

  it("a slow computer, no chip, no room, something else that runs", () => {
    expect(copy.tooSlow(14)).toBe("This computer would need about 14 minutes for this short. That is too long to be useful, so we do not offer it here.");
    expect(copy.tooSlowAtOnce).toBe("This computer is too slow for this. Nothing was changed.");
    expect(copy.noGraphics).toBe("Your browser gives us no graphics chip right now. Restart the browser and try again.");
    expect(copy.noRoom(400)).toBe("There is not enough free space on this computer. This needs about 400 MB.");
    expect(copy.waitFor).toEqual({
      export: "Wait until your export is finished.",
      exports: "Wait until your exports are finished.",
      video: "Wait until your video is ready.",
      clip: "Wait until your clip is added.",
    });
  });
});

describe("the warnings together", () => {
  it("nothing to say: nothing stands there", () => {
    show([]);
    expect(host.textContent).toBe("");
  });

  it("two are both said; of more the two most important, whatever their order, and the rest under More", () => {
    show(["desk", "far"]);
    expect(atOnce()).toEqual([DESK, FAR]);
    expect(host.querySelector("details")).toBeNull();
    show(["blurry", "far", "desk", "camera_changes", "camera_moves"], 0);
    expect(atOnce()).toEqual([MOVES, CHANGES]);
    expect(host.querySelector("summary")?.textContent).toBe("More");
    expect(under()).toEqual([CAPTIONS, DESK, FAR, BLURRY]);
  });
});
