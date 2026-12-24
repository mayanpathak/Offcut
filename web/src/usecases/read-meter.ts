// V6.9 (v6.9implementation D-911, D-912, P440): what the page knows of the
// month's meter. It begins with one question: does `/healthz` say the meter
// is on? Only then does a request for shorts carry its own id
// (`X-Offcut-Ask`), so with the meter off a request is today's, header for
// header. Reached only with `shorts_control` on.

import { checkHealth } from "../net/api-client";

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
