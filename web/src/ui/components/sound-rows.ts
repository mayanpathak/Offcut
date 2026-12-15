// V6.7 (v6.7implementation §12, D-751, D-753, D-764; P351): what the Music row
// says and what its list holds, as plain functions of the clip's sound, its
// suggestion, its source's bed and the live swap's state, so `SoundRows.tsx`
// only draws them. Every word is `copy/sound.ts`'.

import { soundCopy, soundTrackCopy, type SoundMood } from "../../copy/sound";
import type { MusicSuggestion, Sound, SoundBed } from "../../gen/domain";
import { libraryTrackIds } from "../../sound/library";
import type { StereoState } from "../../usecases/control-preview-sound";

/** The library track the clip plays: the stored one, else the suggestion's first known (D-753). */
export function playedTrackId(sound: Sound, suggestion: MusicSuggestion | undefined): string | undefined {
  if (sound.track?.kind === "library") {
    return sound.track.id;
  }
  if (sound.track?.kind === "own") {
    return undefined;
  }
  return suggestion?.tracks.find((id) => soundTrackCopy(id) !== undefined);
}

/** The line under **Music**: the track's name, "· suggested" when it is the clip's suggestion; nothing while the music is off. */
export function musicTrackLine(sound: Sound, suggestion: MusicSuggestion | undefined): string | undefined {
  if (!sound.music) {
    return undefined;
  }
  const id = playedTrackId(sound, suggestion);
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
  return stereo.fallback === "own_track" ? soundCopy.states.ownGone : undefined;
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
