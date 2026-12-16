// V6.7 (v6.7implementation §12; P351, M8 line 2): every string of §12's table
// is in `copy/sound.ts`, the panel's track names and moods are
// `music_library.rs`' labels (D-732), the copy knows every track of the page's
// manifest, and `SoundRows.tsx` and its model hold no literal words.

import { describe, expect, it } from "vitest";

import { libraryTrackIds } from "../sound/library";
import { soundCopy, soundTrackCopy } from "./sound";

/** §12's table, string by string, as written there. */
const TABLE = [
  "Music",
  "Calm lo-fi · suggested",
  "Change",
  "Calm",
  "Steady",
  "Upbeat",
  "Suggested",
  "Your own music file…",
  "Your track 1 (2:31)",
  "Getting the music…",
  "Music could not be downloaded. The export will try again.",
  "Music could not be added to this preview. The export will try again.",
  "This video already has music, so none was added.",
  "Your track is no longer on this computer.",
  "Sound effects",
  "Whooshes and pops on what appears.",
  "Sound effects could not be loaded. The export will try again.",
  "Your music stays on this computer.",
  "This file is too long (over 15 minutes).",
  "This file is too large (over 40 MB).",
  "This file could not be read.",
  "This file is too short.",
  "There is not enough space on this computer for this file.",
  "Music added (Calm lo-fi)",
  "Your music added",
  "12 sound effects",
  "The music could not be added; the short was exported with the voice alone.",
  "The sound effects could not be added; the short was exported with its music.",
];

/** Each string as the copy makes it: the values, and the functions with §12's examples. */
const MADE = [
  soundCopy.panel.music,
  soundCopy.panel.suggested("Calm lo-fi"),
  soundCopy.panel.change,
  soundCopy.list.moods.calm,
  soundCopy.list.moods.steady,
  soundCopy.list.moods.upbeat,
  soundCopy.list.suggested,
  soundCopy.list.ownFile,
  soundCopy.list.ownTrack(1, 151_400),
  soundCopy.states.getting,
  soundCopy.states.download,
  soundCopy.states.unavailable,
  soundCopy.states.hasMusic,
  soundCopy.states.ownGone,
  soundCopy.panel.effects,
  soundCopy.panel.effectsHelp,
  soundCopy.states.effectsGone,
  soundCopy.own.staysHere,
  soundCopy.own.tooLong(15),
  soundCopy.own.tooLarge(40),
  soundCopy.own.unreadable,
  soundCopy.own.tooShort,
  soundCopy.own.noRoom,
  soundCopy.summary.musicAdded("Calm lo-fi"),
  soundCopy.summary.ownMusicAdded,
  soundCopy.summary.effects(12),
  soundCopy.export.voiceAlone,
  soundCopy.export.musicAlone,
];

/** A file of the repo as text. `web/` has no Node types, so `node:fs` is loaded by name (as `worker-test-files.ts` does). */
async function read(path: string): Promise<string> {
  const name = "node:fs";
  const fs: unknown = await import(/* @vite-ignore */ name);
  const { readFileSync } = fs as { readFileSync: (url: URL) => Uint8Array };
  return new TextDecoder().decode(readFileSync(new URL(path, import.meta.url)));
}

describe("copy/sound.ts holds §12 (M8)", () => {
  it("every string of the table, in the table's order", () => {
    expect(MADE).toEqual(TABLE);
    // The export's stage before rendering is the row's word (§12's last row).
    expect(soundCopy.export.gettingMusic).toBe(soundCopy.states.getting);
  });

  it("the small forms: one sound effect, a short own track, an hour's", () => {
    expect(soundCopy.summary.effects(1)).toBe("1 sound effect");
    expect(soundCopy.list.ownTrack(2, 5_000)).toBe("Your track 2 (0:05)");
    expect(soundCopy.list.ownTrack(3, 899_999)).toBe("Your track 3 (14:59)");
  });

  it("the panel's names and moods are music_library.rs' labels and energies (D-732), for every track of the manifest", async () => {
    const rust = await read("../../../crates/offcut-plan/src/music_library.rs");
    const rows = [...rust.matchAll(/track\(\s*"([a-z0-9-]+)",\s*MusicEnergy::(\w+),\s*"([^"]+)"/g)].map((match) => ({
      id: match[1] ?? "",
      mood: (match[2] ?? "").toLowerCase(),
      label: match[3] ?? "",
    }));
    expect(rows).toHaveLength(11);
    expect(rows.map((row) => row.id)).toEqual(libraryTrackIds());
    for (const row of rows) {
      expect(soundTrackCopy(row.id), row.id).toEqual({ label: row.label, mood: row.mood });
    }
    expect(Object.keys(soundCopy.tracks)).toEqual(libraryTrackIds());
    expect(soundTrackCopy("steady-doc")).toBeUndefined();
  });

  it("SoundRows.tsx and its model hold no literal words: no §12 string and no text between tags", async () => {
    for (const file of ["../ui/components/SoundRows.tsx", "../ui/components/sound-rows.ts"]) {
      const source = (await read(file))
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      const literals: string[] = source.match(/"[^"\n]*"|'[^'\n]*'|`[^`\n]*`/g) ?? [];
      expect(literals.length, file).toBeGreaterThan(0);
      for (const words of TABLE) {
        expect(
          literals.filter((literal) => literal.includes(words)),
          `${file}: "${words}"`,
        ).toEqual([]);
      }
      // JSX text: a letter between a tag's end (not an arrow's) and the next tag or expression.
      expect(source.match(/(?<!=)>[^<>{}]*[A-Za-z][^<>{}]*</g) ?? [], file).toEqual([]);
    }
  });
});
