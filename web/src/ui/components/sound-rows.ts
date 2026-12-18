// V6.7 (v6.7implementation §12, D-751, D-753, D-764; P351): what the Music row
// says and what its list holds, as plain functions of the clip's sound, its
// suggestion, its source's bed and the live swap's state, so `SoundRows.tsx`
// only draws them. Every word is `copy/sound.ts`'.

import { soundCopy, soundTrackCopy, type SoundMood } from "../../copy/sound";
import type { MusicSuggestion, Sound, SoundBed } from "../../gen/domain";
import { libraryTrackIds } from "../../sound/library";
import type { StereoState } from "../../usecases/control-preview-sound";
import { OWN_MAX_MB, OWN_MAX_MIN, type OwnRefusal } from "../../usecases/import-music";

/** One of your own tracks in the list (§12, D-762): "Your track 1 (2:31)", numbered oldest first. */
export type OwnItem = { id: string; label: string };

/** Your own tracks as the list shows them, from `musicTracks` oldest first: no name is kept, so each is numbered. */
export function ownItems(rows: readonly { id: string; durationMs: number }[]): OwnItem[] {
  return rows.map((row, i) => ({ id: row.id, label: soundCopy.list.ownTrack(i + 1, row.durationMs) }));
}

/** What the row says of a file not taken (§12), with `import-music.ts`' limits. */
export function refusalWords(refusal: OwnRefusal): string {
  switch (refusal) {
    case "too_large":
      return soundCopy.own.tooLarge(OWN_MAX_MB);
    case "too_long":
      return soundCopy.own.tooLong(OWN_MAX_MIN);
    case "too_short":
      return soundCopy.own.tooShort;
    case "no_room":
      return soundCopy.own.noRoom;
    case "unreadable":
      return soundCopy.own.unreadable;
  }
}

/**
 * The track the clip plays: the stored one, else the suggestion's first known
 * (D-753). Your own track while `own` (this computer's) is not read yet: none;
 * listed: its id; not listed (gone): the suggestion's first, which plays in
 * its place (P353).
 */
export function playedTrackId(sound: Sound, suggestion: MusicSuggestion | undefined, own?: readonly OwnItem[]): string | undefined {
  if (sound.track?.kind === "library") {
    return sound.track.id;
  }
  if (sound.track?.kind === "own") {
    const ownId = sound.track.id;
    if (own === undefined) {
      return undefined;
    }
    if (own.some((item) => item.id === ownId)) {
      return ownId;
    }
  }
  return suggestion?.tracks.find((id) => soundTrackCopy(id) !== undefined);
}

/** The line under **Music**: the track's name, "· suggested" when it is the clip's suggestion; nothing while the music is off. */
export function musicTrackLine(sound: Sound, suggestion: MusicSuggestion | undefined, own?: readonly OwnItem[]): string | undefined {
  if (!sound.music) {
    return undefined;
  }
  const id = playedTrackId(sound, suggestion, own);
  const ownItem = own?.find((item) => item.id === id);
  if (ownItem !== undefined) {
    return ownItem.label;
  }
  const track = id === undefined ? undefined : soundTrackCopy(id);
  if (id === undefined || track === undefined) {
    return undefined;
  }
  return suggestion?.tracks.includes(id) === true ? soundCopy.panel.suggested(track.label) : track.label;
}

/**
 * The Music row's state (§12), or none: the source's own music while the
 * music is off (D-764); while it is on, "Getting the music…" from a change
 * until the new track plays (B3-Q3), the download's failure, your track gone.
 */
export function musicRowState(sound: Sound, bed: SoundBed, stereo: StereoState | undefined, clipId: string): string | undefined {
  if (!sound.music) {
    return bed === "music" ? soundCopy.states.hasMusic : undefined;
  }
  if (stereo === undefined || stereo.clipId !== clipId) {
    return undefined;
  }
  if (stereo.phase === "getting") {
    return soundCopy.states.getting;
  }
  if (stereo.fallback === "download") {
    return soundCopy.states.download;
  }
  if (stereo.fallback === "own_track") {
    return soundCopy.states.ownGone;
  }
  // V6.7 QT5 (D-773): every other reason the preview plays the voice alone has its words too.
  return stereo.fallback === undefined ? undefined : soundCopy.states.unavailable;
}

/**
 * V6.7 QT5: the suggestion the row shows after a read: the one read, or,
 * where the read gave none (`suggestionOf` is `undefined` only when the
 * render worker cannot answer, as while the preview plays), the one this
 * clip's row already had, so the track's line does not go blank.
 */
export function suggestionKept(read: MusicSuggestion | undefined, before: MusicSuggestion | undefined): MusicSuggestion | undefined {
  return read ?? before;
}

/**
 * V6.7 QT5 (D-773): the Sound effects row's state, or none: the sounds are on
 * and could not be had, under the music (`effectsGone`) or with the music off
 * (the ask's fallback is then theirs).
 */
export function effectsRowState(sound: Sound, stereo: StereoState | undefined, clipId: string): string | undefined {
  if (!sound.effects || stereo === undefined || stereo.clipId !== clipId || stereo.phase !== "done") {
    return undefined;
  }
  const gone = stereo.effectsGone === true || (!sound.music && stereo.fallback !== undefined);
  return gone ? soundCopy.states.effectsGone : undefined;
}

/** One library track of the list. */
export type TrackItem = { id: string; label: string; suggested: boolean };

/** A part of the list: the suggestions (no heading), then one per mood. */
export type TrackGroup = { title: string | undefined; tracks: TrackItem[] };

const MOODS: readonly SoundMood[] = ["calm", "steady", "upbeat"];

/**
 * The list **Change** opens (§12): the suggestions first, each marked
 * "Suggested", in the suggestion's order; then the other tracks grouped Calm,
 * Steady, Upbeat in the library's order. "Your own music file…" closes it
 * (the component's). A group with no track is left out.
 */
export function trackGroups(suggestion: MusicSuggestion | undefined, ids: readonly string[] = libraryTrackIds()): TrackGroup[] {
  const suggested = (suggestion?.tracks ?? []).filter((id) => ids.includes(id) && soundTrackCopy(id) !== undefined);
  const item = (id: string): TrackItem => ({ id, label: soundTrackCopy(id)?.label ?? id, suggested: suggested.includes(id) });
  const groups: TrackGroup[] = [{ title: undefined, tracks: suggested.map(item) }];
  for (const mood of MOODS) {
    const tracks = ids.filter((id) => !suggested.includes(id) && soundTrackCopy(id)?.mood === mood).map(item);
    groups.push({ title: soundCopy.list.moods[mood], tracks });
  }
  return groups.filter((group) => group.tracks.length > 0);
}
