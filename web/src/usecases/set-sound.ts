// V6.7 (v6.7implementation §12, D-753, D-758, D-764, F-2; P351): the Music
// and Sound effects rows' changes. A switch or a track is a review change in
// mode `scene`, one step of the history; once the clip shows it, the switch
// the person turned is remembered on this device as the start of the next
// clip (`rememberSound`): only that switch, so a clip whose source has its own
// music (D-764, music off by the bed) does not make the next clip start
// without music. A track is never remembered. The mix of the new sound is
// asked for by `review-update.ts` (also on undo and redo) and swapped in when
// ready (`control-preview-sound.ts`). Nothing is sent. Without the `music`
// flag nothing here runs and nothing is written (D-726).

import { FEATURES } from "../config/features";
import type { ClipId, MusicSuggestion, Sound, SoundBed, TrackRef } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import { getSoundDefault } from "../persistence/prefs-repo";
import type { MusicTrackRow } from "../persistence/schema";
import { useClipStore } from "../state/clip-store";
import { ownTracks } from "./own-music";
import { update } from "./review-update";
import { rememberSound, SOUND_NONE, soundBedOf, soundDefaults, suggestionOf } from "./sound-defaults";

/** One change of the rows: a switch, or a track (which turns the music on). */
export type SoundChange = { music: boolean } | { effects: boolean } | { track: TrackRef };

/** The open clip's sound after `change`: an edit without the member is `Sound::none()`. */
export function soundAfter(current: Sound | undefined, change: SoundChange): Sound {
  const base = current ?? SOUND_NONE;
  if ("track" in change) {
    return { ...base, music: true, track: change.track };
  }
  return { ...base, ...change };
}

function sameSound(a: Sound | undefined, b: Sound): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Applies one change of the rows to the open clip, as one step of the
 * history. The sound the clip has already changes nothing. A switch is
 * remembered once the clip shows it; a change refused or failed is not.
 *
 * V6.7 QT6. `onlyFor`: the clip the change was made for; another clip open
 * by now takes nothing (an import that ended after its clip was left). The
 * change is worked out on the edit it is applied to, which is the clip's
 * after every change queued before it, not the one the store held when it
 * was asked for. A track is not remembered, as the header says (QT-B-Q1).
 */
export async function setClipSound(change: SoundChange, o: { onlyFor?: ClipId } = {}): Promise<void> {
  if (!FEATURES.music) {
    return;
  }
  const open = useClipStore.getState();
  if (o.onlyFor !== undefined && open.clipId !== o.onlyFor) {
    return;
  }
  if (sameSound(open.edit.sound, soundAfter(open.edit.sound, change))) {
    return;
  }
  let applied: Sound | undefined;
  await update(
    (edit) => {
      applied = soundAfter(edit.sound, change);
      return { ...edit, sound: applied };
    },
    "scene",
    null,
    undefined,
    // A change that found its sound already there (two of the same, queued) is no step of its own.
    (previous) => applied !== undefined && sameSound(previous.sound, applied),
  );
  const shown: Sound | undefined = applied;
  if (shown === undefined || !sameSound(useClipStore.getState().edit.sound, shown)) {
    return;
  }
  if ("track" in change) {
    return;
  }
  const remembered = soundDefaults(await getSoundDefault());
  if ("effects" in change) {
    await rememberSound({ ...remembered, effects: shown.effects });
  } else {
    await rememberSound({ ...remembered, music: shown.music });
  }
}

/** What the Music row shows of a clip besides its sound. */
export type SoundRowFacts = {
  /** Its suggestion (D-751). */
  suggestion: MusicSuggestion | undefined;
  /** Its source's bed (D-763). */
  bed: SoundBed;
  /** Your own tracks on this computer, oldest first (D-762; P353). */
  own: MusicTrackRow[];
};

/** The Music row's facts of `clipId`: read when the clip opens, its plan changes, or a file is imported. */
export async function soundRowFacts(clipId: ClipId): Promise<SoundRowFacts> {
  const [suggestion, record, own] = await Promise.all([suggestionOf(clipId), clipsRepo.get(clipId).catch(() => undefined), ownTracks()]);
  return { suggestion, bed: soundBedOf(record), own };
}
