// App (docs/app §8.4, D-989, D-1088): the editor on a phone: the video above, two rows under it, and one sheet with the five
// tabs, whose panels are today's. The video's canvas is handed to a worker once and for all, so it is mounted once and
// never moved: the sheet only makes its box smaller, by `transform`.
//
// Copied, because they are private to desktop files (plan §21): the tab's panel and what stands above the tabs from
// `SidePanel.tsx`, without the card that names a price; the preview with its key from `Stage.tsx` (`ReadyStage`), its
// failure in the sheet instead of over the small video.

import { type ReactNode, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { usePreviewStore } from "../../state/preview-store";
import { type Tab, useUiStore } from "../../state/ui-store";
import { CaptionEditor } from "../components/CaptionEditor";
import { ExportOutcome } from "../components/ChangeSummary";
import { CutsList } from "../components/CutsList";
import { EnhancePanel } from "../components/EnhancePanel";
import { ErrorPanel, readyContext } from "../components/ErrorPanel";
import { ExportDone, ExportFailure } from "../components/ExportProgress";
import { FramingPanel } from "../components/FramingPanel";
import { LatePlanTrigger } from "../components/LatePlan";
import { PartsList } from "../components/PartsList";
import { PlanItemList } from "../components/PlanItemList";
import { PreviewPlayer, PreviewTransport } from "../components/PreviewPlayer";
import { StylePanel } from "../components/StylePanel";
import { TextExtrasPanel } from "../components/TextExtrasPanel";
import { BottomSheet, type Detent } from "./BottomSheet";
import styles from "./editor.module.css";
import { PhoneAppBar } from "./PhoneAppBar";
import { PhoneTabs, TAB_PANEL_ID } from "./PhoneTabs";
import { PhoneUndo } from "./PhoneUndo";
import { useRest } from "./use-rest";

const PANELS: Readonly<Record<Tab, () => ReactNode>> = {
  captions: () => <CaptionEditor />,
  style: () => <><StylePanel />{FEATURES.motion ? <EnhancePanel /> : null}</>,
  visuals: () => <><PlanItemList /><TextExtrasPanel /></>,
  framing: () => <FramingPanel />,
  cuts: () => <><PartsList /><CutsList /></>,
};

/** What asks for a look: a preview or a change that failed, an export that failed or is done, the late AI plan. */
function Notices() {
  const failure = useClipStore((s) => s.failure);
  const during = useClipStore((s) => s.failureDuring);
  const done = useExportStore((s) => s.status === "done");
  return (
    <div className={styles.notices}>
      {failure === undefined ? null : <ErrorPanel failure={failure} context={readyContext(failure, during)} testId="preview-failed" compact />}
      <ExportFailure />
      {done ? <ExportDone /> : null}
      <ExportOutcome />
      {FEATURES.finished_look ? <LatePlanTrigger /> : null}
    </div>
  );
}

/** Whether one of the notices has just come that must be seen. */
function useNews(): string {
  const failure = useClipStore((s) => s.failure?.code);
  const status = useExportStore((s) => (s.status === "done" || s.status === "failed" ? s.status : ""));
  const gate = useExportStore((s) => s.gateFailure?.code);
  return [failure, status, gate].filter(Boolean).join(" ");
}

export function PhoneEditor({ onBack, toList }: { onBack: () => void; /** The clip is a short of a list, which back leads to. */ toList: boolean }) {
  const tab = useUiStore((s) => s.tab);
  const selectTab = useUiStore((s) => s.selectTab);
  const canvas = usePreviewStore((s) => s.canvas);
  const [detent, setDetent] = useState<Detent>("half");
  const video = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const rest = useRest();
  const news = useNews();
  useEffect(() => {
    if (news !== "") {
      setDetent((now) => (now === "peek" ? "half" : now));
      top.current?.scrollIntoView({ block: "start" });
    }
  }, [news]);

  return (
    <div className={styles.editor} data-testid="editor">
      <PhoneAppBar onBack={onBack} toList={toList} />
      <main className={styles.stage}>
        <div ref={video} className={styles.video}><PreviewPlayer key={canvas} /></div>
      </main>
      <BottomSheet
        detent={detent}
        onDetent={setDetent}
        label={phoneWords.editor.sheet}
        follower={video}
        onMoving={rest}
        above={<div className={styles.under}><PreviewTransport /><PhoneUndo /></div>}
        header={
          <PhoneTabs
            selected={tab}
            onSelect={(next) => {
              selectTab(next);
              if (detent === "peek") setDetent("half");
            }}
          />
        }
      >
        <div ref={top}><Notices /></div>
        <div key={tab} role="tabpanel" id={TAB_PANEL_ID} aria-labelledby={`phone-tab-${tab}`} className={styles.panel} data-tab={tab}>{PANELS[tab]()}</div>
      </BottomSheet>
    </div>
  );
}
