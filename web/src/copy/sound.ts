// V6.7 (v6.7implementation §12): the sound's words. P344b wrote the export's;
// P351 adds the rest of §12: the Enhance panel's two rows, the track list, the
// row's states, your own file's words (used by P352 and P353) and "What we
// changed". `sound.test.ts` holds every string of §12 here, the track names
// equal to `offcut-plan/src/music_library.rs`' labels, and no literal in
// `SoundRows.tsx`.

/** A track's mood, the list's group (D-732): `MusicEnergy` on the wire. */
export type SoundMood = "calm" | "steady" | "upbeat";

/** "2:31": a duration in minutes and seconds, rounded down to the second. */
function minutesAndSeconds(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const soundCopy = {
  export: {
    /** The export's stage before rendering, while the track and the sounds are got (D-759). */
    gettingMusic: "Getting the music…",
    /** A short with sound that went out with the voice alone (D-772). */
    voiceAlone: "The music could not be added; the short was exported with the voice alone.",
    /** V6.7 QT5 (D-773): a short whose sound effects could not be had went out with its music. */
    musicAlone: "The sound effects could not be added; the short was exported with its music.",
  },
  /** The Enhance panel's two rows (§12). */
  panel: {
    music: "Music",
    /** After the track's name when it is the clip's suggestion: "Calm lo-fi · suggested". */
    suggested: (track: string) => `${track} · suggested`,
    change: "Change",
    effects: "Sound effects",
    effectsHelp: "Whooshes and pops on what appears.",
  },
  /** The list that **Change** opens (§12): the suggestions first, the three moods, your own file last. */
  list: {
    moods: { calm: "Calm", steady: "Steady", upbeat: "Upbeat" } satisfies Record<SoundMood, string>,
    suggested: "Suggested",
    ownFile: "Your own music file…",
    /** Your own track `n` (from 1) of `durationMs`: "Your track 1 (2:31)". */
    ownTrack: (n: number, durationMs: number) => `Your track ${n} (${minutesAndSeconds(durationMs)})`,
  },
  /** The Music row's states (§12; B3-Q3: "Getting the music…" from a change until the new track plays). */
  states: {
    getting: "Getting the music…",
    /** V6.7 QT5 (D-773): the export asks again by itself (D-759), so the row no longer says it will go without. */
    download: "Music could not be downloaded. The export will try again.",
    /** V6.7 QT5 (D-773): any other reason the preview plays the voice alone. */
    unavailable: "Music could not be added to this preview. The export will try again.",
    /** V6.7 QT5 (D-773): under the Sound effects switch: the sounds are on and could not be had. */
    effectsGone: "Sound effects could not be loaded. The export will try again.",
    hasMusic: "This video already has music, so none was added.",
    ownGone: "Your track is no longer on this computer.",
  },
  /** Your own file (§12, D-761, D-762): its promise and each refusal, with the limits of `import-music.ts`. */
  own: {
    staysHere: "Your music stays on this computer.",
    tooLong: (minutes: number) => `This file is too long (over ${minutes} minutes).`,
    tooLarge: (megabytes: number) => `This file is too large (over ${megabytes} MB).`,
    unreadable: "This file could not be read.",
    tooShort: "This file is too short.",
    noRoom: "There is not enough space on this computer for this file.",
  },
  /** "What we changed" (§12): the export's sound, from its `ChangeSummary`. */
  summary: {
    musicAdded: (track: string) => `Music added (${track})`,
    ownMusicAdded: "Your music added",
    effects: (n: number) => (n === 1 ? "1 sound effect" : `${n} sound effects`),
  },
  /**
   * The panel's name and mood of each track of library version 1, by id: the
   * labels of `music_library.rs` (D-732, "what the panel calls it"), held
   * equal to them by `sound.test.ts`.
   */
  tracks: {
    "calm-acoustic": { label: "Calm acoustic", mood: "calm" },
    "calm-ambient": { label: "Calm ambient", mood: "calm" },
    "calm-lofi": { label: "Calm lo-fi", mood: "calm" },
    "steady-explainer": { label: "Steady explainer", mood: "steady" },
    "steady-groove": { label: "Steady groove", mood: "steady" },
    "steady-podcast": { label: "Steady podcast", mood: "steady" },
    "upbeat-drive": { label: "Upbeat drive", mood: "upbeat" },
    "upbeat-electro": { label: "Upbeat electro", mood: "upbeat" },
    "upbeat-funk": { label: "Upbeat funk", mood: "upbeat" },
    "upbeat-happy": { label: "Upbeat happy", mood: "upbeat" },
    "upbeat-hype": { label: "Upbeat hype", mood: "upbeat" },
  } satisfies Record<string, { label: string; mood: SoundMood }>,
} as const;

/** The panel's name and mood of library track `id`; `undefined` for an id this copy does not know. */
export function soundTrackCopy(id: string): { label: string; mood: SoundMood } | undefined {
  const tracks: Readonly<Record<string, { label: string; mood: SoundMood } | undefined>> = soundCopy.tracks;
  return tracks[id];
}
