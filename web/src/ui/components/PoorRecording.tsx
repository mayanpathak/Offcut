// V6.11 (P566; v6.11implementation D-1167, DC-91, AC-37): one quiet line while a very poor recording starts. It
// blocks nothing. On the clip page it stands in the processing card, on the long page above Start.

import { useEffect, useState } from "react";

import { poorRecording } from "../../copy/control";
import { useClipStore } from "../../state/clip-store";
import { useSourceStore } from "../../state/source-store";
import { poorDrop } from "../../usecases/poor-recording";
import long from "../styles/long.module.css";

function Line() {
  return (
    <p className={long.hint} data-testid="poor-recording">
      {poorRecording}
    </p>
  );
}

/** The long page: the file was measured when it was dropped (`import-source.ts`). */
export function PoorSource() {
  return useSourceStore((state) => state.poor) ? <Line /> : null;
}

/** The clip page: the dropped clip's record is asked once its facts are known. */
export function PoorDrop() {
  const clipId = useClipStore((state) => state.clipId);
  const info = useClipStore((state) => state.clipInfo);
  const [poor, setPoor] = useState<typeof clipId>(undefined);
  useEffect(() => {
    if (clipId === undefined || info === undefined) {
      return undefined;
    }
    let here = true;
    void poorDrop(clipId, info).then((is) => {
      if (here && is) {
        setPoor(clipId);
      }
    });
    return () => {
      here = false;
    };
  }, [clipId, info]);
  return clipId !== undefined && poor === clipId ? <Line /> : null;
}
