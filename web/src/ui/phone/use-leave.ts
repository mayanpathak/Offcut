// App (docs/app §9.1, D-991, D-1034): back from a clip, by the bar's arrow and by Android's back alike. To Home at once, with
// the clip kept behind "Continue"; when it has edits, "Start over?" first; a short of a list goes back to its list; while an
// export runs nobody leaves. `backToShorts()` is what `TopBar.tsx` calls for the same (plan §21).

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";
import { pause } from "../../usecases/control-preview";
import { dismissClip } from "../../usecases/import-clip";
import { backToShorts } from "../../usecases/open-short";
import { exportRunning } from "../components/ExportProgress";
import { useBack } from "./use-back";

function goHome(): void {
  if (usePreviewStore.getState().status === "playing") {
    void pause();
  }
  useIntakeStore.setState({ away: useClipStore.getState().clipId ?? null });
}

export function useLeave({ atHome, edited, longPath }: { atHome: boolean; /** The clip can have edits. */ edited: boolean; longPath: string | undefined }) {
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const fromList = useShortsStore((s) => s.open !== null);
  const exporting = useExportStore((s) => exportRunning(s.status));

  const leave = useCallback((): void => {
    if (exportRunning(useExportStore.getState().status)) {
      useUiStore.getState().pushToast({ id: "phone-leave", message: messages.editor.availableAfterExport });
    } else if (useShortsStore.getState().open !== null) {
      // The list is the entry before this one: it opened the short.
      void navigate(-1);
    } else if (edited && useHistoryStore.getState().canUndo) {
      setAsking(true);
    } else {
      goHome();
    }
  }, [edited, navigate]);
  // A short of a list has the list behind it, by the router's own entry; an export that runs must be held all the same.
  useBack(!atHome && (!fromList || exporting), leave);

  // Back at the list, by whichever way: the short is let go of, and the preparing goes on.
  useEffect(() => () => {
    if (longPath !== undefined && window.location.pathname === longPath && useShortsStore.getState().open !== null) {
      void backToShorts();
    }
  }, [longPath]);

  const answer = useCallback((yes: boolean): void => {
    setAsking(false);
    if (yes) void dismissClip();
  }, []);
  return { leave, asking, answer };
}
