// The gate before a long video's work (v6.1implementation §10.2): one reason
// at a time, in order: signed out (Sign in), the cloud being checked or off,
// too little room on the disk, then the line on what is sent and Start. Only
// one primary button is shown at a time. V6.4 (D-591, D-595, F-12 A): with
// `director` on, the month's long video above Start; with none left, V6's
// offers and "Pick shorts without AI" in its place.

import { lazy, Suspense } from "react"; // V6.9 (P442)

import { FEATURES } from "../../config/features"; // V6.9 (P442)
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import { useSourceStore } from "../../state/source-store";
import { startSource } from "../../usecases/import-source";
import { AlertTriangle } from "../icons";
import { AllowanceOffers, AllowanceText } from "./AllowanceLine";
import { PoorSource } from "./PoorRecording"; // V6.11 (P566)
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/components.module.css";

// V6.9 (P442, D-935): with the meter on, the plan's line on the month's requests; a chunk of its own, which no build without the flag asks for.
const GateMeterLine = FEATURES.shorts_control ? lazy(() => import("./MeterLine").then((file) => ({ default: file.GateMeterLine }))) : null;

export function SourceGate({ onSignIn }: { onSignIn: () => void }) {
  const gate = useSourceStore((state) => state.gate);
  const replaces = useSourceStore((state) => state.replaces);
  const allowance = useSourceStore((state) => state.allowance);
  const noneLeft = allowance?.kind === "none";
  const copy = messages.long.gate;
  const reason = gate?.reason ?? "checking";
  return (
    <section className={styles.card} data-testid="source-gate" data-reason={reason}>
      {reason === "checking" ? (
        <p className={styles.cardText}>
          <Spinner /> {copy.checking}
        </p>
      ) : null}
      {reason === "signed_out" ? (
        <>
          <p className={styles.cardText}>{copy.signedOut}</p>
          <div className={styles.cardActions}>
            <Button variant="primary" onClick={onSignIn}>
              {copy.signIn}
            </Button>
          </div>
        </>
      ) : null}
      {reason === "unavailable" ? (
        <p className={styles.cardText} role="alert">
          <span className={styles.cardIconWarn}>
            <AlertTriangle />
          </span>{" "}
          {copy.unavailable}
        </p>
      ) : null}
      {reason === "storage_low" ? (
        <p className={styles.cardText} role="alert">
          {messages.blockers.B_STORAGE_LOW}
        </p>
      ) : null}
      {reason === "ready" ? (
        <>
          <p className={styles.cardText}>{copy.sends}</p>
          {/* V6.4 (D-581, F-11): Start replaces the shorts on this device; it says so first. */}
          {replaces === null ? null : (
            <p className={styles.cardText} data-testid="source-replaces">
              {shortsCopy.replace(replaces.count, replaces.since)}
            </p>
          )}
          <AllowanceText line={allowance} />
          {GateMeterLine === null ? null : (
            <Suspense fallback={null}>
              <GateMeterLine />
            </Suspense>
          )}
          {noneLeft ? <AllowanceOffers /> : null}
          <PoorSource />
          <div className={styles.cardActions}>
            {/* F-12 A: with none left the work goes on with the rules' pick, which uses no grant. */}
            <Button
              variant={noneLeft ? "secondary" : "primary"}
              onClick={() => {
                void startSource();
              }}
              data-testid={noneLeft ? "source-pick-rules" : "source-start"}
            >
              {noneLeft ? shortsCopy.gate.rules : copy.start}
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
