// V6.4 (v6.4implementation D-591, D-595, D-600, F-12 A): the line on the
// month's long video, at the gate above Start and on the transcript screen
// above "Make shorts from it". With none left, V6's two checkout offers
// (the founder's B7 Q1: no new words) sit beside "Pick shorts without AI".

import { useState } from "react";

import { PRICES_USD } from "../../config/pricing";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import type { Offer } from "../../gen/api";
import type { ErrorCode } from "../../gen/domain";
import type { AllowanceLine } from "../../state/source-store";
import { startCheckout } from "../../usecases/start-checkout";
import { Button } from "../primitives/Button";
import styles from "../styles/components.module.css";
import { pricesHidden } from "../../usecases/start-phone"; // App (P492, D-1029)
import { lazy, Suspense } from "react"; // App (P525c)
import { FEATURES } from "../../config/features"; // App (P525c)
import { phoneState } from "../../state/phone-store"; // App (P525c)

// App (P525c, D-1239): what a phone says where the two offers stand; a file no computer fetches.
const PlansHere = FEATURES.phone ? lazy(() => import("../phone/SeePlans").then((file) => ({ default: file.PlansHere }))) : null;

/** The line's words, or `null` when there is none (Creator, not read yet, or unreadable). */
export function allowanceText(line: AllowanceLine | null): string | null {
  if (line === null) {
    return null;
  }
  switch (line.kind) {
    case "free":
      return shortsCopy.gate.free(line.left);
    case "counted":
      return shortsCopy.gate.counted;
    case "none":
      return shortsCopy.gate.none;
    case "switch_off":
      return shortsCopy.gate.switchOff;
  }
}

export function AllowanceText({ line }: { line: AllowanceLine | null }) {
  const text = allowanceText(line);
  return text === null ? null : (
    <p className={styles.cardText} data-testid="source-allowance" data-kind={line?.kind}>
      {text}
    </p>
  );
}

type Status = { kind: "idle" } | { kind: "opening"; offer: Offer } | { kind: "failed"; code: ErrorCode };

function statusText(status: Status): string {
  if (status.kind === "idle") {
    return "";
  }
  if (status.kind === "opening") {
    return messages.upgrade.opening;
  }
  const copy: Partial<Record<ErrorCode, { title: string; action: string }>> = messages.errors;
  const words = copy[status.code];
  return words === undefined ? messages.editor.failedStub : `${words.title}. ${words.action}`;
}

/** F-12 A's "Upgrade": V6's two offers, each to the merchant's checkout, counted as at the limit. */
export function AllowanceOffers() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  if (pricesHidden()) return PlansHere === null || !phoneState().phone ? null : <Suspense fallback={null}><PlansHere /></Suspense>; // App (D-1029, D-1239)
  const { monthly, annual } = messages.upgrade;
  const choose = (offer: Offer) => {
    if (status.kind === "opening") {
      return;
    }
    setStatus({ kind: "opening", offer });
    void startCheckout(offer, "limit_reached").then((outcome) => {
      if (!outcome.ok) {
        setStatus({ kind: "failed", code: outcome.code });
      }
    });
  };
  const opening = (offer: Offer) => status.kind === "opening" && status.offer === offer;
  return (
    <>
      <div className={styles.cardActions} data-testid="source-offers">
        <Button
          variant="primary"
          size="sm"
          busy={opening("creator_monthly")}
          onClick={() => {
            choose("creator_monthly");
          }}
        >
          {monthly(PRICES_USD.creatorMonthly)}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          busy={opening("creator_annual")}
          onClick={() => {
            choose("creator_annual");
          }}
        >
          {annual(PRICES_USD.creatorAnnual)}
        </Button>
      </div>
      <p className={styles.cardHint} role="status">
        {statusText(status)}
      </p>
    </>
  );
}
