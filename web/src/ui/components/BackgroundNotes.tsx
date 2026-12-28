// V6.11 (P588, v6.11implementation D-1190, D-1191, §10.2): why a short gets no new background, and what may look weak
// in one that does. The person decides about the second. Loaded only with `new_background` on.

import { backgroundNotes as copy } from "../../copy/background";
import type { Refusal, Still } from "../../state/background-store";
import { useClipStore } from "../../state/clip-store";
import styles from "../styles/background.module.css";

export function refusalWords(refused: Refusal): string {
  switch (refused) {
    case "split":
      return copy.split;
    case "two_people":
      return copy.twoPeople;
    case "head_cut":
      return copy.headCut;
    case "nobody":
      return copy.nobody;
  }
}

/** First what the still picture cannot show, then what a look at it shows too. */
const WARNED = [
  ["camera_moves", copy.movingCamera],
  ["camera_changes", copy.anotherCamera],
  ["captions", copy.captionsMoved],
  ["desk", copy.desk],
  ["far", copy.farBack],
  ["blurry", copy.blurry],
] as const;
/** So many are said at once; the rest stands under "More". */
const AT_ONCE = 2;
/** Where captions stand that nobody moved: only from there does Offcut keep them off the face by itself (D-1175). */
const CAPTIONS_AT_FIRST = 1;

/** Beside the still picture. */
export function BackgroundNotes({ facts }: Pick<Still, "facts">) {
  const captionsMoved = useClipStore((state) => state.edit.caption_position !== CAPTIONS_AT_FIRST);
  const said = WARNED.filter(([what]) => (what === "captions" ? captionsMoved : facts.includes(what)));
  if (said.length === 0) {
    return null;
  }
  const list = (some: typeof said) => (
    <ul className={styles.notes}>
      {some.map(([what, words]) => (
        <li key={what}>{words}</li>
      ))}
    </ul>
  );
  return (
    <div data-testid="background-notes">
      {list(said.slice(0, AT_ONCE))}
      {said.length > AT_ONCE ? (
        <details className={styles.more}>
          <summary>{copy.more}</summary>
          {list(said.slice(AT_ONCE))}
        </details>
      ) : null}
    </div>
  );
}
