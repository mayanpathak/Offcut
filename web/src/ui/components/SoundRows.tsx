// V6.7 (v6.7implementation §12, D-751, D-753, D-758, D-764, F-2; P351): the
// Enhance panel's Music and Sound effects rows, with the `music` flag on (a
// build without it draws nothing here). **Music**: its switch, the track and
// "suggested", and **Change**, which opens the list (the suggestions first,
// then Calm, Steady and Upbeat, then "Your own music file…", which opens the
// file picker (P353: the file is imported on this computer and played; its
// name is never read), and your own tracks, "Your track 1 (2:31)").
// **Sound effects**: its switch. The row's state is the live
// swap's (`control-preview-sound.ts`): "Getting the music…" from a change
// until the new track plays (B3-Q3). Each change is one review change
// (`set-sound.ts`); while an export runs nothing can be changed (TS §12.4).
// Every word is `copy/sound.ts`'.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { soundCopy } from "../../copy/sound";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { onStereoState, stereoState } from "../../usecases/control-preview-sound";
import { setClipSound, type SoundRowFacts, soundRowFacts } from "../../usecases/set-sound";
import { SOUND_NONE } from "../../usecases/sound-defaults";
import { useOwnImport } from "../hooks/use-own-import";
import { Button } from "../primitives/Button";
import { Switch } from "../primitives/Switch";
import styles from "../styles/panel.module.css";

import { effectsRowState, musicRowState, musicTrackLine, type OwnItem, ownItems, playedTrackId, suggestionKept, trackGroups } from "./sound-rows";

/**
 * The suggestion, the bed and your own tracks for the open clip, read again
 * when its plan changes (a late plan, Regenerate) and after an import
 * (`reread`). Your tracks are `undefined` until read.
 */
function useSoundFacts(reread: number): Omit<SoundRowFacts, "own"> & { own: OwnItem[] | undefined } {
  const clipId = useClipStore((state) => state.clipId);
  const plan = useClipStore((state) => state.plan);
  const [facts, setFacts] = useState<Omit<SoundRowFacts, "own"> & { own: OwnItem[] | undefined; of?: string }>({
    suggestion: undefined,
    bed: "quiet",
    own: undefined,
  });
  useEffect(() => {
    if (clipId === undefined) {
      return undefined;
    }
    let live = true;
    void soundRowFacts(clipId)
      .then((read) => {
        if (live) {
          // V6.7 QT5: a read the render worker could not answer (the preview plays) keeps this clip's suggestion.
          setFacts((before) => ({
            ...read,
            suggestion: suggestionKept(read.suggestion, before.of === clipId ? before.suggestion : undefined),
            own: ownItems(read.own),
            of: clipId,
          }));
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [clipId, plan, reread]);
  return facts;
}

/** The track list's id, which **Change** names as the list it opens (QT11). */
const SOUND_LIST_ID = "sound-track-list";

/** The two rows; nothing without the `music` flag, so a build without it reads, asks and computes nothing here (D-726). */
export function SoundRows() {
  return FEATURES.music ? <MusicAndEffects /> : null;
}

function MusicAndEffects() {
  const clipId = useClipStore((state) => state.clipId);
  const sound = useClipStore((state) => state.edit.sound) ?? SOUND_NONE;
  const locked = usePreviewStore((state) => state.status) === "locked";
  const stereo = useSyncExternalStore(onStereoState, stereoState, stereoState);
  const [reread, setReread] = useState(0);
  const { suggestion, bed, own } = useSoundFacts(reread);
  const [open, setOpen] = useState(false);
  const ownImport = useOwnImport(() => {
    setOpen(false);
    setReread((n) => n + 1);
  });
  // V6.7 QT11 (keyboard and screen readers): **Change** says whether its list is open and which list it is,
  // Escape closes the list, and the focus goes back to **Change** when a track is picked (it fell to the page).
  // The attributes are set on the button itself: the `Button` primitive (V4) takes no such props.
  const changeRow = useRef<HTMLDivElement | null>(null);
  const changeButton = (): HTMLButtonElement | null => changeRow.current?.querySelector("button") ?? null;
  useEffect(() => {
    const button = changeRow.current?.querySelector("button");
    button?.setAttribute("aria-expanded", open ? "true" : "false");
    button?.setAttribute("aria-controls", SOUND_LIST_ID);
    // Also when the button is drawn again inside its tooltip (an export locks the rows).
  }, [open, clipId, locked]);
  const close = (): void => {
    setOpen(false);
    changeButton()?.focus();
  };
  if (clipId === undefined) {
    return null;
  }
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  const line = musicTrackLine(sound, suggestion, own);
  const state = musicRowState(sound, bed, stereo, clipId);
  const effectsState = effectsRowState(sound, stereo, clipId);
  const played = sound.music ? playedTrackId(sound, suggestion, own) : undefined;
  return (
    <div
      className={styles.sound}
      onKeyDown={(event) => {
        // QT11: Escape closes the open list, from **Change** or from inside the list, and goes no further.
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
      data-testid="sound-rows"
    >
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
      <div className={styles.soundTrack} ref={changeRow}>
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
        <ul id={SOUND_LIST_ID} className={styles.soundList} data-testid="sound-list">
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
                        close();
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
            <button
              type="button"
              className={styles.menuItem}
              disabled={locked || ownImport.busy}
              onClick={ownImport.pick}
              data-testid="sound-own"
            >
              {soundCopy.list.ownFile}
            </button>
            <p className={styles.note}>{soundCopy.own.staysHere}</p>
            <ul className={styles.rows}>
              {(own ?? []).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={styles.menuItem}
                    aria-pressed={item.id === played}
                    disabled={locked}
                    onClick={() => {
                      close();
                      void setClipSound({ track: { kind: "own", id: item.id } });
                    }}
                    data-testid={`sound-own-track-${item.id}`}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        </ul>
      ) : null}
      <input
        ref={ownImport.input}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          ownImport.take(file);
        }}
        data-testid="sound-own-file"
      />
      {ownImport.note === undefined ? null : (
        <p className={styles.note} role="status" data-testid="sound-own-note">
          {ownImport.note}
        </p>
      )}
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
      {effectsState === undefined ? null : (
        <p className={styles.note} role="status" data-testid="sound-effects-state">
          {effectsState}
        </p>
      )}
    </div>
  );
}
