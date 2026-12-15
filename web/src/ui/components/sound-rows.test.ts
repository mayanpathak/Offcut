// V6.7 (v6.7implementation §12, D-751, D-753, D-764, B3-Q3; P351): what the
// Music row says, what its list holds, and "What we changed" of a short's
// sound. A summary without sound gives the rows it gave before.

import { describe, expect, it } from "vitest";

import type { ChangeSummary, MusicSuggestion, Sound } from "../../gen/domain";
import { soundRows, summaryRows } from "./ChangeSummary";
import { musicRowState, musicTrackLine, playedTrackId, trackGroups } from "./sound-rows";

const CLIP = "clip-1";
const ON: Sound = { effects: true, music: true };
const AI = { tracks: ["calm-lofi", "steady-podcast"], from: "model" } as unknown as MusicSuggestion;

describe("the Music row's line (§12)", () => {
  it("the suggestion's first, marked suggested; a track chosen from the suggestion too; another plain", () => {
    expect(musicTrackLine(ON, AI)).toBe("Calm lo-fi · suggested");
    expect(musicTrackLine({ ...ON, track: { kind: "library", id: "steady-podcast" } }, AI)).toBe("Steady podcast · suggested");
    expect(musicTrackLine({ ...ON, track: { kind: "library", id: "upbeat-funk" } }, AI)).toBe("Upbeat funk");
  });

  it("nothing while the music is off, without a suggestion, or for an unknown id", () => {
    expect(musicTrackLine({ effects: true, music: false }, AI)).toBeUndefined();
    expect(musicTrackLine(ON, undefined)).toBeUndefined();
    expect(musicTrackLine({ ...ON, track: { kind: "library", id: "steady-doc" } }, AI)).toBeUndefined();
    expect(playedTrackId({ ...ON, track: { kind: "own", id: "0123456789abcdef" } }, AI)).toBeUndefined();
  });
});

describe("the Music row's states (§12, D-764, B3-Q3)", () => {
  it("a source with its own music, while the music is off", () => {
    const off: Sound = { effects: true, music: false };
    expect(musicRowState(off, "music", undefined, CLIP)).toBe("This video already has music, so none was added.");
    expect(musicRowState(off, "quiet", undefined, CLIP)).toBeUndefined();
    // Its switch turned on: the row shows the music's own states.
    expect(musicRowState(ON, "music", { clipId: CLIP, phase: "done" } as never, CLIP)).toBeUndefined();
  });

  it("getting the music from a change until it plays; could not be downloaded; your track gone", () => {
    const at = (state: object) => musicRowState(ON, "quiet", { clipId: CLIP, ...state } as never, CLIP);
    expect(at({ phase: "getting" })).toBe("Getting the music…");
    expect(at({ phase: "done" })).toBeUndefined();
    expect(at({ phase: "done", fallback: "download" })).toBe("Music could not be downloaded. The short will be exported without it.");
    expect(at({ phase: "done", fallback: "own_track" })).toBe("Your track is no longer on this computer.");
    expect(at({ phase: "done", fallback: "decode" })).toBeUndefined();
  });

  it("another clip's swap, or the music off, shows none of them", () => {
    expect(musicRowState(ON, "quiet", { clipId: "other", phase: "getting" } as never, CLIP)).toBeUndefined();
    expect(musicRowState({ effects: true, music: false }, "quiet", { clipId: CLIP, phase: "getting" } as never, CLIP)).toBeUndefined();
  });
});

describe("the list (§12)", () => {
  it("the suggestions first, then Calm, Steady and Upbeat without them, in the library's order", () => {
    const groups = trackGroups(AI);
    expect(groups.map((group) => group.title)).toEqual([undefined, "Calm", "Steady", "Upbeat"]);
    expect(groups[0]?.tracks).toEqual([
      { id: "calm-lofi", label: "Calm lo-fi", suggested: true },
      { id: "steady-podcast", label: "Steady podcast", suggested: true },
    ]);
    expect(groups[1]?.tracks.map((track) => track.id)).toEqual(["calm-acoustic", "calm-ambient"]);
    expect(groups[2]?.tracks.map((track) => track.id)).toEqual(["steady-explainer", "steady-groove"]);
    expect(groups[3]?.tracks.map((track) => track.id)).toEqual(["upbeat-drive", "upbeat-electro", "upbeat-funk", "upbeat-happy", "upbeat-hype"]);
    expect(groups.flatMap((group) => group.tracks)).toHaveLength(11);
  });

  it("no suggestion: the three moods; an id the library does not have is not offered", () => {
    expect(trackGroups(undefined).map((group) => group.title)).toEqual(["Calm", "Steady", "Upbeat"]);
    const odd = { tracks: ["steady-doc", "upbeat-hype"], from: "model" } as unknown as MusicSuggestion;
    expect(trackGroups(odd)[0]?.tracks.map((track) => track.id)).toEqual(["upbeat-hype"]);
  });
});

describe("What we changed of the sound (§12, D-759, D-772)", () => {
  const base = { voice_cleaned: true, captions_emphasized: 0, visual_moments: 0 } as unknown as ChangeSummary;

  it("the track's name, your own music, the sound effects", () => {
    expect(soundRows({ ...base, music_label: "calm-lofi", effects_count: 12 })).toEqual(["Music added (Calm lo-fi)", "12 sound effects"]);
    expect(soundRows({ ...base, music_label: "own:0123456789abcdef", effects_count: 1 })).toEqual(["Your music added", "1 sound effect"]);
    expect(summaryRows({ ...base, effects_count: 3 })).toEqual(["Voice cleaned", "3 sound effects"]);
  });

  it("the voice alone, said; your track gone, said", () => {
    expect(soundRows({ ...base, sound_fallback: "download" })).toEqual([
      "The music could not be added; the short was exported with the voice alone.",
    ]);
    expect(soundRows({ ...base, sound_fallback: "own_track" })).toEqual(["Your track is no longer on this computer."]);
  });

  it("a summary without sound gives the rows it gave before", () => {
    expect(soundRows(base)).toEqual([]);
    expect(summaryRows(base)).toEqual(["Voice cleaned"]);
  });
});
