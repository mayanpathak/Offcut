// App (docs/app §8.4; P480): the video in the editor: today's preview, and the clip's first picture until the video has drawn
// its own. The fingers on it are `PhonePreviewTouch.tsx`', inside the preview (P484).

import type { RefObject } from "react";

import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { PreviewPlayer } from "../components/PreviewPlayer";
import { useBlobUrl } from "../hooks/use-blob-url";
import styles from "./editor.module.css";

export function PhoneVideo({ box }: { /** What the sheet makes smaller. */ box: RefObject<HTMLDivElement | null> }) {
  const canvas = usePreviewStore((s) => s.canvas);
  // A preview that was loaded again after a fault starts without the first picture: the clip was seen already.
  const empty = usePreviewStore((s) => s.status === "detached" && s.canvas === 0);
  const fromList = useShortsStore((s) => s.open !== null);
  const first = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);

  return (
    <div ref={box} className={styles.video} data-testid="phone-video">
      <PreviewPlayer key={canvas} />
      {first === undefined || fromList ? null : <img className={styles.first} src={first} alt="" data-gone={empty ? undefined : ""} />}
    </div>
  );
}
