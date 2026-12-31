// App (docs/app D-1015, §6.8b; P513): what the render worker's `pickOneVideo` takes. `protocol.ts` is near its size limit,
// so it holds the method's one line and this file the type. The answer is a pick's (`PickCheck`): the spec, or why there is none.

import type { DurMs, Transcript } from "../gen/domain";

/** The master transcript, the source's length and the id the row takes. */
export type OneVideoInput = { transcript: Transcript; duration: DurMs; id: number };
