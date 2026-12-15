// V6.7 (v6.7implementation §12, D-751, D-753, D-758, D-764, F-2; P351): the
// Enhance panel's Music and Sound effects rows, with the `music` flag on (a
// build without it draws nothing here). **Music**: its switch, the track and
// "suggested", and **Change**, which opens the list (the suggestions first,
// then Calm, Steady and Upbeat, then "Your own music file…", which P352's
// import enables). **Sound effects**: its switch. The row's state is the live
// swap's (`control-preview-sound.ts`): "Getting the music…" from a change
// until the new track plays (B3-Q3). Each change is one review change
// (`set-sound.ts`); while an export runs nothing can be changed (TS §12.4).
// Every word is `copy/sound.ts`'.

import { useEffect, useState, useSyncExternalStore } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { soundCopy } from "../../copy/sound";
import type { MusicSuggestion, SoundBed } from "../../gen/domain";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { onStereoState, stereoState } from "../../usecases/control-preview-sound";
import { setClipSound, soundRowFacts } from "../../usecases/set-sound";
import { SOUND_NONE } from "../../usecases/sound-defaults";
import { Button } from "../primitives/Button";
import { Switch } from "../primitives/Switch";
import styles from "../styles/panel.module.css";

import { musicRowState, musicTrackLine, playedTrackId, trackGroups } from "./sound-rows";

/** The suggestion and the bed of the open clip, read again when its plan changes (a late plan, Regenerate). */
function useSoundFacts(): { suggestion: MusicSuggestion | undefined; bed: SoundBed } {
  const clipId = useClipStore((state) => state.clipId);
  const plan = useClipStore((state) => state.plan);
  const [facts, setFacts] = useState<{ suggestion: MusicSuggestion | undefined; bed: SoundBed }>({ suggestion: undefined, bed: "quiet" });
  useEffect(() => {
    if (clipId === undefined) {
      return undefined;
    }
    let live = true;
    void soundRowFacts(clipId)
      .then((read) => {
        if (live) {
          setFacts(read);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [clipId, plan]);
  return facts;
}

/** The two rows; nothing without the `music` flag, so a build without it reads, asks and computes nothing here (D-726). */
export function SoundRows() {
  return FEATURES.music ? <MusicAndEffects /> : null;
}

function MusicAndEffects() {
  const clipId = useClipStore((state) => state.clipId);
  const sound = useClipStore((state) => state.edit.sound) ?? SOUND_NONE;
  const locked = usePreviewStore((state) => state.status) === "locked";
  const stereo = useSyncExternalStore(onStereoState, stereoState, stereoState);
  const { suggestion, bed } = useSoundFacts();
  const [open, setOpen] = useState(false);
  if (clipId === undefined) {
    return null;
  }
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  const line = musicTrackLine(sound, suggestion);
  const state = musicRowState(sound, bed, stereo, clipId);
  const played = sound.music ? playedTrackId(sound, suggestion) : undefined;
  return (
    <div className={styles.sound} data-testid="sound-rows">
      <Switch
        checked={sound.music}
        label={soundCopy.panel.music}
        disabled={locked}
        {...reason}
        onChange={(on) => {
          void setClipSound({ music: on });
        }}
        data-testid="sound-music"
      />
      <div className={styles.soundTrack}>
        {line === undefined ? null : <span data-testid="sound-track">{line}</span>}
        <Button
          size="sm"
          variant="ghost"
          disabled={locked}
          {...reason}
          onClick={() => {
            setOpen(!open);
          }}
          data-testid="sound-change"
        >
          {soundCopy.panel.change}
        </Button>
      </div>
      {state === undefined ? null : (
        <p className={styles.note} role="status" data-testid="sound-state">
          {state}
        </p>
      )}
      {open ? (
        <ul className={styles.soundList} data-testid="sound-list">
          {trackGroups(suggestion).map((group) => (
            <li key={group.title ?? ""}>
              {group.title === undefined ? null : <p className={styles.soundGroup}>{group.title}</p>}
              <ul className={styles.rows}>
                {group.tracks.map((track) => (
                  <li key={track.id}>
                    <button
                      type="button"
                      className={styles.menuItem}
                      aria-pressed={track.id === played}
                      disabled={locked}
                      onClick={() => {
                        setOpen(false);
                        void setClipSound({ track: { kind: "library", id: track.id } });
                      }}
                      data-testid={`sound-track-${track.id}`}
                    >
                      {track.label}
                      {track.suggested ? <span className={styles.soundMark}>{soundCopy.list.suggested}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          <li>
            <button type="button" className={styles.menuItem} disabled data-testid="sound-own">
              {soundCopy.list.ownFile}
            </button>
          </li>
        </ul>
      ) : null}
      <Switch
        checked={sound.effects}
        label={soundCopy.panel.effects}
        hint={soundCopy.panel.effectsHelp}
        disabled={locked}
        {...reason}
        onChange={(on) => {
          void setClipSound({ effects: on });
        }}
        data-testid="sound-effects"
      />
    </div>
  );
}
