// V6.8 (v6.8implementation D-852, §15.5; P399): what the scene makes of the open
// short's B-rolls: where each is shown, and why one is not. Asked again after
// every change of the edit, so an undo that gives a B-roll its words back is
// seen at once. A short without B-roll asks nothing.

import { useEffect, useState } from "react";

import { FEATURES } from "../../config/features";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { brollReport } from "../../usecases/edit-broll";

export type Report = Awaited<ReturnType<typeof brollReport>>;

/** `null` while nobody can say. */
export function useBrollReport(): Report {
  const edit = useClipStore((state) => state.edit);
  const ready = useClipStore((state) => state.status === "ready");
  const any = FEATURES.layers && (edit.broll?.length ?? 0) > 0;
  const [report, setReport] = useState<Report>(null);
  useEffect(() => {
    if (!any || !ready) {
      return undefined;
    }
    let live = true;
    const show = (answer: Report): void => {
      if (live) {
        setReport(answer);
      }
    };
    void brollReport().then(show, () => show(null));
    return () => {
      live = false;
    };
  }, [any, ready, edit]);
  return any ? report : null;
}

/** Whether a B-roll hides the speaker where the preview stands: there is then no picture of theirs to drag (§12). */
export function useSpeakerHidden(): boolean {
  const report = useBrollReport();
  const at = usePreviewStore((state) => state.position);
  return at !== undefined && report?.placed.some(({ span }) => span.start <= at && at < span.end) === true;
}
