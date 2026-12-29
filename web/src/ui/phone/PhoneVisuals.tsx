// App (docs/app §9.4, D-1034, D-1077; P487): the Visuals tab on a phone: today's two panels. "Regenerate plan" spends one of
// the month's plans and replaces what was chosen, and a thumb slips: the tap is caught on its way to the button, the phone
// asks, and a yes lets one tap through, so today's own code runs. P524: on one video it says how many stylings a new plan
// takes, and that the AI did not reach a part, for as long as that is so.

import { type MouseEvent, useRef, useState } from "react";

import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useShortsStore } from "../../state/shorts-store";
import { oneVideoOpen } from "../../usecases/one-video";
import { missingParts, stylingsFor } from "../../usecases/one-video-plan";
import { PlanItemList } from "../components/PlanItemList";
import { TextExtrasPanel } from "../components/TextExtrasPanel";
import styles from "./editor.module.css";
import { PhoneAsk } from "./PhoneAsk";

/** One video whose AI plan lacks a part (D-1018). Read with every plan that comes: the count is written before the plan is handed on. The rules' plan covers all of it. */
export function useMissingPart(): boolean {
  const one = useShortsStore(oneVideoOpen);
  return useClipStore((s) => s.plan?.source.kind === "model") && one && missingParts() > 0;
}

export function PhoneVisuals() {
  const [asked, setAsked] = useState<HTMLButtonElement | null>(null);
  const through = useRef(false);
  const one = useShortsStore(oneVideoOpen);
  const spokenMs = useClipStore((s) => s.transcript?.words.at(-1)?.end_ms) ?? 0;
  const isMissing = useMissingPart();
  const { title, body } = phoneWords.ask.newPlan;
  const caught = (e: MouseEvent): void => {
    const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-testid="regenerate-plan"]') : null;
    // Switched off, it says why by itself.
    if (button === null || through.current || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    e.preventDefault();
    e.stopPropagation();
    setAsked(button);
  };
  return (
    <>
      {isMissing ? <p className={styles.lineWords} role="status" data-testid="one-video-missing">{phoneWords.oneVideo.missing}</p> : null}
      <div onClickCapture={caught}><PlanItemList /><TextExtrasPanel /></div>
      <PhoneAsk
        question="newPlan"
        {...(one && { says: { title, body: `${body} ${phoneWords.oneVideo.newPlanUses(stylingsFor(spokenMs))}` } })}
        open={asked !== null}
        onNo={() => { setAsked(null); }}
        onYes={() => {
          through.current = true;
          // Drawn again meanwhile, the button of now is the one to press.
          (asked?.isConnected === true ? asked : document.querySelector<HTMLButtonElement>('[data-testid="regenerate-plan"]'))?.click();
          through.current = false;
          setAsked(null);
        }}
      />
    </>
  );
}
