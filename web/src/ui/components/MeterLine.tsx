// V6.9 (v6.9implementation §12, D-935, AB-17, AB-20; P442): the month's meter where a person sees it. On the wish
// card, beside the button: "97 of 100 requests left this month"; with none left, the limit's words; at the money
// stop, that the AI is paused (not that the requests are used). At the gate: the plan's two numbers, where the
// month's long video stood. On the account page: both lines. Each reads the numbers when it is first shown, and
// again when the sign-in changes (after a reload the page is drawn before the session is back).
// **Without numbers nothing is drawn:** the meter off, nobody signed in, or the route failing show no counter,
// and the page blocks nothing. Every word is `copy/control.ts`'. Loaded only with `shorts_control` on.

import { useEffect } from "react";

import { METER_REQUESTS, meterCopy } from "../../copy/control";
import { useAuthStore } from "../../state/auth-store";
import { leftOf, type MeterState, useMeterStore } from "../../state/meter-store";
import { readMeter } from "../../usecases/read-meter";
import components from "../styles/components.module.css";
import control from "../styles/control.module.css";
import pages from "../styles/pages.module.css";

/** The meter's store, read from the server when the component is first shown and when the sign-in changes. */
export function useMeter(): MeterState {
  const state = useMeterStore();
  const status = useAuthStore((auth) => auth.status);
  useEffect(() => {
    void readMeter();
  }, [status]);
  return state;
}

/** The requests' line in words: the money stop, the limit, or what is left. `used` over `limit` reads as 0 left. */
export function meterText(usage: NonNullable<MeterState["usage"]>): { state: "stopped" | "limit" | "left"; text: string } {
  if (usage.stopped) {
    return { state: "stopped", text: meterCopy.stopped };
  }
  const left = leftOf(usage.requests);
  return left === 0 ? { state: "limit", text: meterCopy.limit(usage.requests.limit) } : { state: "left", text: meterCopy.counter(left, usage.requests.limit) };
}

/** On a card, beside its button. */
export function MeterLine() {
  const { usage } = useMeter();
  if (usage === null) {
    return null;
  }
  const line = meterText(usage);
  return (
    <p className={control.line} role="status" data-testid="meter-line" data-state={line.state}>
      {line.text}
    </p>
  );
}

/** At the gate, with the meter on: the plan's line, where today's line on the month's long video stood. */
export function GateMeterLine() {
  const { on } = useMeter();
  return on === true ? (
    <p className={components.cardText} data-testid="gate-meter">
      {meterCopy.gate(METER_REQUESTS.free, METER_REQUESTS.creator)}
    </p>
  ) : null;
}

/** On the account page: the requests and the stylings of the month. */
export function AccountMeterLines() {
  const { usage } = useMeter();
  if (usage === null) {
    return null;
  }
  const line = meterText(usage);
  return (
    <>
      <p className={pages.text} data-testid="account-requests" data-state={line.state}>
        {line.text}
      </p>
      <p className={pages.text} data-testid="account-styling">
        {meterCopy.styling(leftOf(usage.styling), usage.styling.limit)}
      </p>
    </>
  );
}
