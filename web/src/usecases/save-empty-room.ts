// V6.11 (D-1195, AC-38, §10.4; P583): "Save my empty room": the picture is made
// beside the paused preview and is a download, never a wall. It goes nowhere by
// itself: the person gives it to ChatGPT, if they want to.

import { type BakeAsk, type BakeFailure, type BakeProgress, runBake } from "../workers/bake/bake-protocol";

export const EMPTY_ROOM_FILE = "offcut-empty-room.png";
/** How long the page keeps the address of the file it handed over, as an export does (TS §31). */
const REVOKE_AFTER_MS = 60_000;

/** Closed by the same events as the still picture, by `signal`. Never rejects. */
export async function saveEmptyRoom(
  ask: Omit<Extract<BakeAsk, { job: "emptyRoom" }>, "job">,
  o: { signal: AbortSignal; onProgress?: (progress: BakeProgress) => void; run?: typeof runBake },
): Promise<"saved" | BakeFailure> {
  const { run = runBake, ...how } = o;
  const made = await run({ job: "emptyRoom", ...ask }, how);
  if ("failed" in made) {
    return made.failed;
  }
  if (made.job !== "emptyRoom") {
    return "failed";
  }
  const url = URL.createObjectURL(made.png);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = EMPTY_ROOM_FILE;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_AFTER_MS);
  return "saved";
}
