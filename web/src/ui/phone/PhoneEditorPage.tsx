// App (docs/app §6.3, §8.1; D-990, D-1034): `/app` on a phone: Home, and the clip's screen over it. Both share the address:
// going from one to the other is a slide and one entry of Android's back. What the desktop's frame holds besides its panels
// (the dark theme, the live region, the toasts, the sign-in a toast opens) is held here for Home.

import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router";

import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { pause } from "../../usecases/control-preview";
import { goOn, letGo, waitedFor, watchClip, wentOn } from "../../usecases/phone-intake";
import { EditorLayout } from "../layout/EditorLayout";
import { useStageView } from "../layout/Stage";
import styles from "./home.module.css";
import { IntakeSheets } from "./IntakeSheets";
import { PhoneHome } from "./PhoneHome";
import { PhoneSays } from "./PhoneSays";
import { PhoneSignIn } from "./PhoneSignIn";
import { PhoneWork } from "./PhoneWork";
import { ScreenLayer } from "./ScreenLayer";
import { useBack } from "./use-back";

export function PhoneEditorPage({ accountPath, longPath }: { accountPath: string; longPath?: string }) {
  const navigate = useNavigate();
  const view = useStageView();
  const clipId = useClipStore((s) => s.clipId ?? null);
  const away = useIntakeStore((s) => s.away);
  const step = useIntakeStore((s) => s.step);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  const fromList = useShortsStore((s) => s.open !== null);
  const atHome = view === "empty" || (away !== null && away === clipId);

  const goHome = useCallback(() => {
    if (usePreviewStore.getState().status === "playing") {
      void pause();
    }
    useIntakeStore.setState({ away: useClipStore.getState().clipId ?? null });
  }, []);
  // A short of a list has the list behind it, by the router's own entry.
  useBack(!atHome && !fromList, goHome);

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
      <ScreenLayer shown={atHome} side="left">
        <PhoneHome
          onAccount={() => { void navigate(accountPath); }}
          onContinue={(to) => {
            if (to === "long") goLong();
            else useIntakeStore.setState({ away: null });
          }}
        />
      </ScreenLayer>
      {view === "empty" ? null : (
        <ScreenLayer shown={!atHome} side="right" keep>
          {view === "ready" ? <EditorLayout view={view} accountPath={accountPath} {...(longPath === undefined ? {} : { longPath })} /> : <PhoneWork view={view} />}
        </ScreenLayer>
      )}
      {view === "ready" ? null : <PhoneSays view={view} />}
      <IntakeSheets />
      <PhoneSignIn open={step === "sign_in" && !signedIn} onClose={letGo} />
    </div>
  );
}
