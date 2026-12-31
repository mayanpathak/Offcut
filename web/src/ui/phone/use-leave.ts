// App (docs/app §9.1, D-991, AP-26): back from a clip, by the bar's arrow and by Android's back alike. To Home at once, with
// the clip and its edits kept behind "Continue"; a short of a list goes back to its list, and one video has none. An
// export that runs has a screen of its own over this one, and back is that screen's. `backToShorts()` is what `TopBar.tsx`
// calls for the same (plan §21).

import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router";

import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { pause } from "../../usecases/control-preview";
import { oneVideoOpen } from "../../usecases/one-video";
import { backToShorts } from "../../usecases/open-short";
import { exportRunning } from "../components/ExportProgress";
import { useBack } from "./use-back";

function goHome(): void {
  if (usePreviewStore.getState().status === "playing") {
    void pause();
  }
  useIntakeStore.setState({ away: useClipStore.getState().clipId ?? null });
}

export function useLeave({ atHome, longPath }: { atHome: boolean; longPath: string | undefined }): () => void {
  const navigate = useNavigate();
  const fromList = useShortsStore((s) => s.open !== null && !oneVideoOpen(s));

  const leave = useCallback((): void => {
    if (exportRunning(useExportStore.getState().status)) {
      return;
    }
    const shorts = useShortsStore.getState();
    if (shorts.open !== null && !oneVideoOpen(shorts)) {
      // The list is the entry before this one: it opened the short.
      void navigate(-1);
    } else {
      goHome();
    }
  }, [navigate]);
  // A short of a list has the list behind it, by the router's own entry.
  useBack(!atHome && !fromList, leave);

  // Back at the list, by whichever way: the short is let go of, and the preparing goes on.
  useEffect(() => () => {
    if (longPath !== undefined && window.location.pathname === longPath && useShortsStore.getState().open !== null) {
      void backToShorts();
    }
  }, [longPath]);

  return leave;
}
