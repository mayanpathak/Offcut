// App (docs/app §9.4, D-1034, D-1077; P487): the Visuals tab on a phone: today's two panels. "Regenerate plan" spends one of
// the month's plans and replaces what was chosen, and a thumb slips: the tap is caught on its way to the button, the phone
// asks, and a yes lets one tap through, so today's own code runs.

import { type MouseEvent, useRef, useState } from "react";

import { PlanItemList } from "../components/PlanItemList";
import { TextExtrasPanel } from "../components/TextExtrasPanel";
import { PhoneAsk } from "./PhoneAsk";

export function PhoneVisuals() {
  const [asked, setAsked] = useState<HTMLButtonElement | null>(null);
  const through = useRef(false);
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
      <div onClickCapture={caught}><PlanItemList /><TextExtrasPanel /></div>
      <PhoneAsk
        question="newPlan"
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
