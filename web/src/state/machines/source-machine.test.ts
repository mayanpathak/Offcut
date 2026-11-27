// The source machine (v6.1implementation §9.4, §11.3): every legal pair,
// through `transition` and through the store's own action, and every other
// pair refused, one illegal pair per state at least.

import { beforeEach, describe, expect, it } from "vitest";

import { useSourceStore } from "../source-store";
import { SOURCE_MACHINE, type SourceEvent, type SourceStatus } from "./source-machine";
import { IllegalTransitionError, transition } from "./transition";

const STATES = Object.keys(SOURCE_MACHINE) as SourceStatus[];
const EVENTS: readonly SourceEvent[] = [
  "drop",
  "gate",
  "ungate",
  "reject",
  "hand_over",
  "accept",
  "audio_done",
  "transcribed",
  "pause",
  "continue_audio",
  "continue_transcribe",
  "restore_audio",
  "restore_transcribe",
  "restore_transcribed",
  "file_again",
  "cancel",
  "fail",
  "retry_audio",
  "retry_transcribe",
  "reset",
  // V6.4 (D-582, D-600, D-601; F-13 as the founder added it in B5, Q1).
  "direct",
  "directed",
  "no_shorts",
  "parts_copied",
  "prepared",
  "continue_directing",
  "continue_copying",
  "continue_preparing",
  "restore_directing",
  "restore_copying",
  "restore_preparing",
  "restore_shorts_ready",
  "copy_again",
  "keep_copied",
  "retry_directing",
  "retry_copying",
  "retry_preparing",
];

/** §9.4, row by row. */
const LEGAL: readonly [SourceStatus, SourceEvent, SourceStatus][] = [
  ["idle", "drop", "probing"],
  ["idle", "restore_audio", "awaiting_file"],
  ["idle", "restore_transcribe", "transcribing"],
  ["idle", "restore_transcribed", "transcribed"],
  ["probing", "gate", "gated"],
  ["probing", "reject", "rejected"],
  ["probing", "hand_over", "idle"],
  ["probing", "accept", "extracting_audio"],
  ["probing", "fail", "failed"],
  ["gated", "ungate", "probing"],
  ["gated", "reset", "idle"],
  ["rejected", "reset", "idle"],
  ["extracting_audio", "audio_done", "transcribing"],
  ["extracting_audio", "pause", "paused"],
  ["extracting_audio", "cancel", "cancelled"],
  ["extracting_audio", "fail", "failed"],
  ["transcribing", "transcribed", "transcribed"],
  ["transcribing", "pause", "paused"],
  ["transcribing", "cancel", "cancelled"],
  ["transcribing", "fail", "failed"],
  ["paused", "continue_audio", "extracting_audio"],
  ["paused", "continue_transcribe", "transcribing"],
  ["paused", "cancel", "cancelled"],
  ["paused", "fail", "failed"],
  ["awaiting_file", "file_again", "extracting_audio"],
  ["awaiting_file", "cancel", "cancelled"],
  ["awaiting_file", "reset", "idle"],
  ["transcribed", "reset", "idle"],
  ["cancelled", "reset", "idle"],
  ["failed", "retry_audio", "awaiting_file"],
  ["failed", "retry_transcribe", "transcribing"],
  ["failed", "cancel", "cancelled"],
  ["failed", "reset", "idle"],
  // V6.4 (v6.4implementation §11.1; F-13 as the founder added it in B5, Q1).
  ["transcribed", "direct", "directing"],
  ["idle", "restore_directing", "directing"],
  ["idle", "restore_copying", "awaiting_file"],
  ["idle", "restore_preparing", "preparing_shorts"],
  ["idle", "restore_shorts_ready", "shorts_ready"],
  ["directing", "directed", "copying_parts"],
  ["directing", "no_shorts", "shorts_ready"],
  ["directing", "pause", "paused"],
  ["directing", "cancel", "cancelled"],
  ["directing", "fail", "failed"],
  ["copying_parts", "parts_copied", "preparing_shorts"],
  ["copying_parts", "pause", "paused"],
  ["copying_parts", "cancel", "cancelled"],
  ["copying_parts", "fail", "failed"],
  ["preparing_shorts", "prepared", "shorts_ready"],
  ["preparing_shorts", "pause", "paused"],
  ["preparing_shorts", "cancel", "cancelled"],
  ["preparing_shorts", "fail", "failed"],
  ["shorts_ready", "reset", "idle"],
  ["paused", "continue_directing", "directing"],
  ["paused", "continue_copying", "copying_parts"],
  ["paused", "continue_preparing", "preparing_shorts"],
  ["awaiting_file", "copy_again", "copying_parts"],
  ["awaiting_file", "keep_copied", "preparing_shorts"],
  ["failed", "retry_directing", "directing"],
  ["failed", "retry_copying", "awaiting_file"],
  ["failed", "retry_preparing", "preparing_shorts"],
];

describe("source machine", () => {
  beforeEach(() => {
    useSourceStore.setState({ status: "idle" });
  });

  it("has every state of §9.4 and nothing more", () => {
    expect(STATES.sort()).toEqual(
      [
        "awaiting_file",
        "cancelled",
        "extracting_audio",
        "failed",
        "gated",
        "idle",
        "paused",
        "probing",
        "rejected",
        "transcribed",
        "transcribing",
        // V6.4 (§11.1; F-13 as the founder added it in B5, Q1).
        "directing",
        "copying_parts",
        "preparing_shorts",
        "shorts_ready",
      ].sort(),
    );
  });

  it.each(LEGAL)("%s --%s--> %s, through transition and the store", (from, event, to) => {
    expect(transition("source", SOURCE_MACHINE, from, event)).toBe(to);
    useSourceStore.setState({ status: from });
    useSourceStore.getState().send(event);
    expect(useSourceStore.getState().status).toBe(to);
  });

  it("refuses every other pair", () => {
    const legal = new Set(LEGAL.map(([from, event]) => `${from}:${event}`));
    let refused = 0;
    for (const from of STATES) {
      let refusedHere = 0;
      for (const event of EVENTS) {
        if (legal.has(`${from}:${event}`)) {
          continue;
        }
        expect(() => transition("source", SOURCE_MACHINE, from, event)).toThrow(IllegalTransitionError);
        refused += 1;
        refusedHere += 1;
      }
      expect(refusedHere, from).toBeGreaterThan(0);
    }
    expect(refused).toBe(STATES.length * EVENTS.length - LEGAL.length);
  });

  it("names the pairs that must never happen", () => {
    // Nothing is transcribed before its sound is written; a rejected file starts nothing.
    for (const [from, event] of [
      ["probing", "audio_done"],
      ["extracting_audio", "transcribed"],
      ["rejected", "accept"],
      ["transcribed", "pause"],
      ["idle", "accept"],
    ] as const) {
      expect(() => transition("source", SOURCE_MACHINE, from, event)).toThrow(IllegalTransitionError);
    }
  });

  it("clears to idle with nothing held", () => {
    useSourceStore.setState({ status: "transcribed", sourceId: "x" as never, differentFile: true });
    useSourceStore.getState().clear();
    const state = useSourceStore.getState();
    expect(state.status).toBe("idle");
    expect(state.sourceId).toBeNull();
    expect(state.differentFile).toBe(false);
  });
});

// V6.4 (v6.4implementation §11.1, D-582, D-600, D-601): the pairs the Director's stages must never allow.
describe("source machine, the Director's stages", () => {
  it("directs only from transcribed, and a restored transcribed source waits for the button (D-600)", () => {
    for (const from of ["idle", "probing", "extracting_audio", "transcribing", "paused", "awaiting_file", "failed", "shorts_ready"] as const) {
      expect(() => transition("source", SOURCE_MACHINE, from, "direct"), from).toThrow(IllegalTransitionError);
    }
    expect(transition("source", SOURCE_MACHINE, "idle", "restore_transcribed")).toBe("transcribed");
  });

  it("asks for the file again only for copying; directing and preparing restore without it (D-582)", () => {
    expect(transition("source", SOURCE_MACHINE, "idle", "restore_copying")).toBe("awaiting_file");
    expect(transition("source", SOURCE_MACHINE, "idle", "restore_directing")).toBe("directing");
    expect(transition("source", SOURCE_MACHINE, "idle", "restore_preparing")).toBe("preparing_shorts");
    for (const [from, event] of [
      ["directing", "file_again"],
      ["preparing_shorts", "copy_again"],
      ["extracting_audio", "copy_again"],
      ["transcribing", "keep_copied"],
    ] as const) {
      expect(() => transition("source", SOURCE_MACHINE, from, event)).toThrow(IllegalTransitionError);
    }
  });

  it("keeps the order: no copying before directing, no list before preparing, nothing after the list but reset", () => {
    for (const [from, event] of [
      ["transcribed", "directed"],
      ["transcribed", "parts_copied"],
      ["directing", "parts_copied"],
      ["directing", "prepared"],
      ["copying_parts", "prepared"],
      ["copying_parts", "no_shorts"],
      ["shorts_ready", "pause"],
      ["shorts_ready", "cancel"],
      ["shorts_ready", "fail"],
      ["paused", "directed"],
      ["cancelled", "restore_directing"],
    ] as const) {
      expect(() => transition("source", SOURCE_MACHINE, from, event)).toThrow(IllegalTransitionError);
    }
  });
});
