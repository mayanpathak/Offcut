// V6.5 (P286; v6.5implementation D-647; the founder's S2-A7 wording): one
// line under the stage while the face model and its runtime are fetched for
// the first time. It blocks nothing and is gone when they are in.

import { messages } from "../../copy/messages";
import { useVisionStore } from "../../state/vision-store";
import long from "../styles/long.module.css";

export function FirstRunNote() {
  const on = useVisionStore((state) => state.firstRun);
  return on ? (
    <p className={long.hint} data-testid="vision-first-run">
      {messages.long.vision.firstRun}
    </p>
  ) : null;
}
