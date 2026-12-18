// What the link box asks that is not the flow itself (docs/link D-787, D-790, plan section 11).

import { HELPER_CODES } from "../net/helper-types";
import { type HelperSetup, helperSetup } from "../net/helper-setup";
import { browserProbe } from "../platform/capability";
import type { LinkFailure } from "../state/link-store";

/** Whether links work on this system: the helper is a Windows program (D-790). */
export function linksWorkHere(platform = browserProbe.platformHint(), agent = navigator.userAgent): boolean {
  return platform === undefined || platform === "" ? /\bWindows\b/.test(agent) : platform === "Windows";
}

/** Whether the same link may work at the next try; otherwise another link, or the file, is the way on. */
export function canRetry(code: LinkFailure["code"]): boolean {
  if (code === "permission" || code === "absent" || code === "protocol" || code === "storage") {
    return true;
  }
  const action = HELPER_CODES[code];
  return action !== "pick_another" && action !== "drop_file";
}

/** The helper's setup file; `null` when it cannot be read now. */
export async function findSetup(signal: AbortSignal): Promise<HelperSetup | null> {
  return (await helperSetup(signal).catch(() => undefined)) ?? null;
}
