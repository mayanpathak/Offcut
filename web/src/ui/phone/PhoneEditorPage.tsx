// App (docs/app §6.3, §8.1; D-990, D-1034): `/app` on a phone: Home, and the clip's screen over it. Both share the address:
// going from one to the other is a slide and one entry of Android's back. What the desktop's frame holds besides its panels
// (the dark theme, the live region, the toasts, the sign-in a toast opens) is held here for Home.

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { holdAwake } from "../../platform/wake-lock";
import { useIntakeStore } from "../../state/phone-intake-store";
import { useShortsStore } from "../../state/shorts-store";
import { oneVideoOpen } from "../../usecases/one-video";
import { goOn, letGo, waitedFor, watchClip, wentOn } from "../../usecases/phone-intake";
import { useStageView } from "../layout/Stage";
import styles from "./home.module.css";
import { IntakeSheets } from "./IntakeSheets";
import { PhoneEditor } from "./PhoneEditor";
import { type ExportView, PhoneExport, useExportView, useReadyScreen } from "./PhoneExport";
import { PhoneHome } from "./PhoneHome";
import { PhoneSays } from "./PhoneSays";
import { PhoneSignIn } from "./PhoneSignIn";
import { PhoneWork } from "./PhoneWork";
import { ScreenLayer } from "./ScreenLayer";
import { useLeave } from "./use-leave";

export function PhoneEditorPage({ accountPath, longPath }: { accountPath: string; longPath?: string }) {
  const navigate = useNavigate();
  const view = useStageView();
  const clipId = useClipStore((s) => s.clipId ?? null);
  const away = useIntakeStore((s) => s.away);
  const step = useIntakeStore((s) => s.step);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  const fromList = useShortsStore((s) => s.open !== null && !oneVideoOpen(s));
  const atHome = view === "empty" || (away !== null && away === clipId);

  const leave = useLeave({ atHome, longPath });

  // An export has the whole screen, over whichever screen it was started from; the editor under it rests, and stays.
  useReadyScreen();
  const now = useExportView();
  const [last, setLast] = useState<Exclude<ExportView, null> | null>(now);
  if (now !== null && (now.state !== last?.state || (now.state === "ready" && last.state === "ready" && now.short !== last.short))) {
    setLast(now);
  }
  const exporting = now !== null;

  // A short of a list that is being opened or made again (D-1038): a single clip is kept awake by its own job.
  const shortWorks = useClipStore((s) => s.short === true && s.status === "processing");
  useEffect(() => {
    if (!shortWorks) return undefined;
    const awake = holdAwake(() => undefined);
    return () => { awake.release(); };
  }, [shortWorks]);

  const goLong = useCallback(() => {
    if (longPath !== undefined) void navigate(longPath);
  }, [navigate, longPath]);
  useEffect(() => {
    if (step === "long") {
      wentOn();
      goLong();
    }
  }, [step, goLong]);
  useEffect(() => {
    void waitedFor();
    return watchClip();
  }, []);
  // Signed in, here or by the mail's link: the video that waited goes on.
  useEffect(() => {
    if (step === "sign_in" && signedIn) void goOn();
  }, [step, signedIn]);

  return (
    <div data-theme="dark" className={styles.screens}>
      <ScreenLayer shown={atHome && !exporting} side="left">
        <PhoneHome
          onAccount={() => { void navigate(accountPath); }}
          onContinue={(to) => {
            if (to === "long") goLong();
            else useIntakeStore.setState({ away: null });
          }}
        />
      </ScreenLayer>
      {view === "empty" ? null : (
        <ScreenLayer shown={!atHome && !exporting} side={atHome ? "right" : "left"} keep>
          {view === "ready" ? <PhoneEditor onBack={leave} toList={fromList} /> : <PhoneWork view={view} />}
        </ScreenLayer>
      )}
      {last === null ? null : (
        <ScreenLayer shown={exporting} side="right"><PhoneExport view={last} shown={exporting} /></ScreenLayer>
      )}
      <PhoneSays view={view} />
      <IntakeSheets />
      <PhoneSignIn open={step === "sign_in" && !signedIn} onClose={letGo} />
    </div>
  );
}
