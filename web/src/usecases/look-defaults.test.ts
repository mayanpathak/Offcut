// V6.6b (v6.6bimplementation D-673, DC-29, P291): without the flag the worker is given no look,
// whatever the record holds; with it, the stored one. An edit without a look is handed on as it is.
import { describe, expect, it } from "vitest";

import { DEFAULTS } from "../config/features";
import type { EditState, Look } from "../gen/domain";

import { drawnEdit, effectiveLook, isNone, LOOK_NONE, withGlass } from "./look-defaults";

const OFF = { finished_look: false };
const ON = { finished_look: true };

/** Looks a record may hold: reveal and glass with and without the bar, and each switch alone. */
const LOOKS: Look[] = [
  { progress_bar: false, reveal: true, glass: true },
  { progress_bar: true, reveal: true, glass: true },
  { progress_bar: true, reveal: false, glass: false },
  { progress_bar: false, reveal: true, glass: false },
  { progress_bar: false, reveal: false, glass: true },
];

/** An edit as V6.5.1 writes one: no `look` member. */
function edit(): EditState {
  return {
    word_edits: { "3": "Hello" },
    event_overrides: {},
    style: "clean",
    crop_offset: 0,
    caption_position: { kind: "bottom" },
    highlight_numbers: true,
    enhance: { voice: "clean", motion: true },
  } as unknown as EditState;
}

describe("the look a build draws", () => {
  it("none is every switch off, and an absent look is none", () => {
    expect(LOOK_NONE).toEqual({ progress_bar: false, reveal: false, glass: false });
    expect(isNone(LOOK_NONE)).toBe(true);
    expect(isNone(undefined)).toBe(true);
    for (const look of LOOKS) {
      expect(isNone(look)).toBe(false);
    }
  });

  it("without the flag it is none, whatever is stored", () => {
    for (const stored of [undefined, LOOK_NONE, ...LOOKS]) {
      expect(effectiveLook(OFF, stored)).toBeUndefined();
    }
    // The flag's default is off: a build that does not name it draws no look.
    expect(DEFAULTS.finished_look).toBe(false);
    expect(effectiveLook(DEFAULTS, LOOKS[0])).toBeUndefined();
  });

  it("with the flag it is the stored look, and none is left out", () => {
    for (const stored of LOOKS) {
      expect(effectiveLook(ON, stored)).toBe(stored);
    }
    expect(effectiveLook(ON, undefined)).toBeUndefined();
    expect(effectiveLook(ON, LOOK_NONE)).toBeUndefined();
  });
});

describe("the edit as it is drawn", () => {
  it("an edit without a look is handed on as it is, the same object, with the flag or without", () => {
    const plain = edit();
    const written = JSON.stringify(plain);
    expect(drawnEdit(plain, OFF)).toBe(plain);
    expect(drawnEdit(plain, ON)).toBe(plain);
    expect(drawnEdit(plain)).toBe(plain);
    expect(JSON.stringify(plain)).toBe(written);
  });

  it("without the flag a stored look is left out, and the edit is V6.5.1's byte for byte", () => {
    const before = JSON.stringify(edit());
    for (const look of LOOKS) {
      const stored: EditState = { ...edit(), look };
      const drawn = drawnEdit(stored, OFF);
      expect("look" in drawn).toBe(false);
      expect(JSON.stringify(drawn)).toBe(before);
      // The clip's own edit, which is what is saved, keeps its look.
      expect(stored.look).toBe(look);
    }
  });

  it("the build's own flags are used when none are given, and they are off here", () => {
    const stored: EditState = { ...edit(), look: { progress_bar: true, reveal: true, glass: true } };
    expect("look" in drawnEdit(stored)).toBe(false);
  });

  it("with the flag a stored look is drawn: the edit is handed on as it is", () => {
    for (const look of LOOKS) {
      const stored: EditState = { ...edit(), look };
      expect(drawnEdit(stored, ON)).toBe(stored);
    }
  });

  it("with the flag a look of none is left out, as the Rust side writes it", () => {
    const stored: EditState = { ...edit(), look: { ...LOOK_NONE } };
    const drawn = drawnEdit(stored, ON);
    expect("look" in drawn).toBe(false);
    expect(JSON.stringify(drawn)).toBe(JSON.stringify(edit()));
  });
});

// V6.6b (P304): the development hook `setGlass` changes an edit with this.
describe("an edit's glass", () => {
  it("on, an edit without a look gets one with only the glass", () => {
    const before = edit();
    const after = withGlass(before, true);
    expect(after.look).toEqual({ progress_bar: false, reveal: false, glass: true });
    expect("look" in before).toBe(false);
    expect({ ...after, look: undefined }).toEqual({ ...before, look: undefined });
  });

  it("the look's other switches are kept", () => {
    const stored: EditState = { ...edit(), look: { progress_bar: true, reveal: true, glass: false } };
    expect(withGlass(stored, true).look).toEqual({ progress_bar: true, reveal: true, glass: true });
    expect(withGlass(withGlass(stored, true), false).look).toEqual(stored.look);
  });

  it("off again, a look with nothing on is left out: the edit is written as before", () => {
    const back = withGlass(withGlass(edit(), true), false);
    expect("look" in back).toBe(false);
    expect(JSON.stringify(back)).toBe(JSON.stringify(edit()));
  });
});
