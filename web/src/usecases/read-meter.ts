// V6.9 (v6.9implementation D-911, D-912, P440): what the page knows of the
// month's meter. It begins with one question: does `/healthz` say the meter
// is on? Only then does a request for shorts carry its own id
// (`X-Offcut-Ask`), so with the meter off a request is today's, header for
// header. P442 (D-935): and the month's numbers, read from `GET /ai/usage`
// only while the meter is on and somebody is signed in. Reached only with
// `shorts_control` on.

import type { AiUsageResponse } from "../gen/api";
import { checkHealth, getAiUsage } from "../net/api-client";
import { useAuthStore } from "../state/auth-store";
import { setMeter } from "../state/meter-store";

/** What `/healthz` said this page load; `undefined` until it answers. */
let answered: boolean | undefined;

/**
 * Whether the server counts requests by the meter (`ai_meter` in `/healthz`,
 * left out of the body while it is off). Asked once a page load. An API that
 * does not answer reads as off, and is asked again the next time: a request
 * without its id is still counted, under an id of the server's own.
 */
export async function meterOn(): Promise<boolean> {
  if (answered === undefined) {
    const health = await checkHealth().catch(() => undefined);
    if (health === undefined || !health.ok) {
      return false;
    }
    answered = health.data.ai_meter === true;
  }
  return answered;
}

function isLine(value: unknown): value is { used: number; limit: number } {
  return typeof value === "object" && value !== null && "used" in value && typeof value.used === "number" && "limit" in value && typeof value.limit === "number";
}

function isUsage(data: unknown): data is AiUsageResponse {
  return (
    typeof data === "object" &&
    data !== null &&
    "requests" in data &&
    isLine(data.requests) &&
    "styling" in data &&
    isLine(data.styling) &&
    "stopped" in data &&
    typeof data.stopped === "boolean"
  );
}

/**
 * Reads the month's numbers into the meter's store, and gives them back. The
 * meter off or nobody signed in: no request, and no numbers. **A route that
 * fails or answers something else gives no numbers either: no counter is
 * shown and the page blocks nothing** (plan §15.5). Never rejects.
 */
export async function readMeter(): Promise<AiUsageResponse | null> {
  const on = await meterOn();
  if (!on || useAuthStore.getState().status !== "signed_in") {
    setMeter(on, null);
    return null;
  }
  const read = await getAiUsage().catch(() => undefined);
  const usage = read !== undefined && read.ok && isUsage(read.data) ? read.data : null;
  setMeter(true, usage);
  return usage;
}
