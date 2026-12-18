// V6.7 part T (P361, F3; the founder's B6-Q5: "crop above it"): the render worker's read of a clip's cut
// above the subtitles burnt into its source, `clips/<clipId>/text.json` (written by
// `persistence/text-store.ts` after the look's vision pass, as `{ v: 1, top }`). A file that cannot be
// read, or is not this shape, is no cut: the clip is shown whole, as before.

import type { ClipId } from "../../gen/domain";
import { paths, readText } from "../../persistence/opfs";

/** The version of the file's shape this read takes. */
export const TEXT_FILE_VERSION = 1;

/** The cuts taken: below this the picture would be enlarged too much (`text-line.ts` `TEXT_CUT_MIN`). */
const CUT_RANGE: readonly [number, number] = [0.87, 1];

/** The cut a file's text holds, or `undefined` when it is not one of this version. */
export function parsedTop(text: string | undefined): number | undefined {
  if (text === undefined) {
    return undefined;
  }
  let file: { v?: unknown; top?: unknown };
  try {
    file = JSON.parse(text) as { v?: unknown; top?: unknown };
  } catch {
    return undefined;
  }
  const top = file.top;
  if (file.v !== TEXT_FILE_VERSION || typeof top !== "number" || !Number.isFinite(top)) {
    return undefined;
  }
  return top >= CUT_RANGE[0] && top < CUT_RANGE[1] ? top : undefined;
}

/** The clip's cut, or `undefined` when it has none or its file cannot be read. */
export async function readTop(clipId: ClipId): Promise<number | undefined> {
  try {
    return parsedTop(await readText(paths.clipText(clipId)));
  } catch {
    return undefined;
  }
}
