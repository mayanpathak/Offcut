// App (docs/app §9.8): what the desktop's frame says without being asked, for the phone's screens: the one live region with
// the steps as they change and a finished export's outcome, the toasts, and the sign-in a toast opens.

import { useEffect } from "react";

import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useUiStore } from "../../state/ui-store";
import { outcomeAnnouncement } from "../components/ChangeSummary";
import { usePlanFallbackToast } from "../components/ProcessingCard";
import { shownSteps, stepLabel } from "../components/processing-steps";
import { ToastHost } from "../components/ToastHost";
import type { StageView } from "../layout/Stage";
import styles from "./home.module.css";
import { PhoneSignIn } from "./PhoneSignIn";

function Announcement({ view }: { view: StageView }) {
  const stage = useClipStore((s) => s.stage);
  const feed = useClipStore((s) => s.feed);
  const planning = useClipStore((s) => s.planning);
  const exported = useExportStore((s) => s.status);
  const summary = useExportStore((s) => s.summary);
  const answered = useExportStore((s) => s.answered);
  let text = "";
  if (view === "processing") {
    text = shownSteps(stage, feed, planning).filter(({ state }) => state === "running").map(({ step }) => stepLabel(step)).join(", ");
  } else if (exported === "done" && summary !== undefined) {
    text = outcomeAnnouncement(summary, answered);
  }
  return <span className={styles.unseen}>{text}</span>;
}

export function PhoneSays({ view }: { view: StageView }) {
  usePlanFallbackToast();
  const asked = useUiStore((s) => s.signIn);
  const show = useUiStore((s) => s.showSignIn);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  useEffect(() => {
    if (asked && signedIn) show(false);
  }, [asked, signedIn, show]);
  return (
    <>
      <div className={styles.says} aria-live="polite">
        <Announcement view={view} />
        <ToastHost />
      </div>
      <PhoneSignIn open={asked && !signedIn} onClose={() => { show(false); }} />
    </>
  );
}
