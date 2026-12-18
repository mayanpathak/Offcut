// V6.7 (v6.7implementation §12, D-761, D-762; P353): the Music list's "Your
// own music file…": the hidden file input it opens, the import on this
// computer (`import-music.ts`: only the file's contents are read, never its
// name), the track chosen once taken, or the refusal's words.

import { type RefObject, useRef, useState } from "react";

import { refusalWords } from "../components/sound-rows";
import { useClipStore } from "../../state/clip-store";
import { importMusic } from "../../usecases/import-music";
import { setClipSound } from "../../usecases/set-sound";

/**
 * "Your own music file…": the file picker, the import on this computer and
 * the track chosen, or the refusal's words (§12). Only the file's contents
 * are read (`import-music.ts`), never its name.
 */
export function useOwnImport(onTaken: () => void): { pick: () => void; input: RefObject<HTMLInputElement | null>; take: (file: File | undefined) => void; busy: boolean; note: string | undefined } {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  return {
    input,
    busy,
    note,
    pick: () => {
      setNote(undefined);
      input.current?.click();
    },
    take: (file) => {
      if (file === undefined) {
        return;
      }
      setBusy(true);
      // V6.7 QT6: the clip the file was picked for; a clip opened while it is read takes the track into its list only.
      const pickedFor = useClipStore.getState().clipId;
      void importMusic(file)
        .then(async (outcome) => {
          if (outcome === undefined) {
            return;
          }
          if ("refused" in outcome) {
            setNote(refusalWords(outcome.refused));
            return;
          }
          onTaken();
          await setClipSound({ track: { kind: "own", id: outcome.track.id } }, pickedFor === undefined ? {} : { onlyFor: pickedFor });
        })
        .catch(() => {
          setNote(refusalWords("unreadable"));
        })
        .finally(() => {
          setBusy(false);
        });
    },
  };
}
