// V6.7 QT14 (the audit's item 19): the added title's id, as `with_rules_hook` gives it
// (`offcut-plan/tests/rules_hook.rs` holds the same rule on the Rust side).

import { describe, expect, it } from "vitest";

import type { EventId } from "../../gen/domain";
import { rulesHookId } from "./rules-hook-id";

const ids = (...values: string[]): EventId[] => values as EventId[];

describe("rulesHookId", () => {
  it("is 1 with nothing kept, and one above the highest id kept", () => {
    expect(rulesHookId(ids())).toBe("1");
    expect(rulesHookId(ids("41", "7"))).toBe("42");
    expect(rulesHookId(ids("7", "41", "9"))).toBe("42");
  });

  it("reads the ids as 64-bit numbers and stops at the largest", () => {
    expect(rulesHookId(ids("9007199254740993", "12"))).toBe("9007199254740994");
    expect(rulesHookId(ids("18446744073709551614"))).toBe("18446744073709551615");
    expect(rulesHookId(ids("18446744073709551615"))).toBe("18446744073709551615");
  });
});
