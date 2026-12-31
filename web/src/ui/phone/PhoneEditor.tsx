// App (docs/app §8.4, D-989, D-1088): the editor on a phone: the video above, two rows under it, and one sheet with the five
// tabs, whose panels are today's. The video's canvas is handed to a worker once and for all, so it is mounted once and
// never moved: the sheet only makes its box smaller, by `transform`.
//
// Copied, because they are private to desktop files (plan §21): the tab's panel and what stands above the tabs from
// `SidePanel.tsx`, without the card that names a price; from `Stage.tsx` (`ReadyStage`) the
// preview's key, in `PhoneVideo.tsx`; its failure stands in the sheet instead of over the small video.

import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { phoneWords } from "../../copy/phone-words";
import { useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { useShortsStore } from "../../state/shorts-store";
import { type Tab, useUiStore } from "../../state/ui-store";
import { oneVideoOpen } from "../../usecases/one-video";
import { CaptionEditor } from "../components/CaptionEditor";
import { CutsList } from "../components/CutsList";
import { ErrorPanel, readyContext } from "../components/ErrorPanel";
import { FramingPanel } from "../components/FramingPanel";
import { LatePlanTrigger } from "../components/LatePlan";
import { PartsList } from "../components/PartsList";
import { BottomSheet, type Detent } from "./BottomSheet";
import styles from "./editor.module.css";
import { PhoneAppBar } from "./PhoneAppBar";
import { KeptShort } from "./PhoneExportButton";
import { ChevronIcon } from "./phone-icons";
import { PhoneStyle } from "./PhoneStyle";
import { PhoneTabs, TAB_PANEL_ID } from "./PhoneTabs";
import { PhoneTransport } from "./PhoneTransport";
import { PhoneVideo } from "./PhoneVideo";
import { PhoneVisuals, useMissingPart } from "./PhoneVisuals";
import { nearWord, PhoneWordSheet, useWordDetent } from "./PhoneWordSheet";
import { useStayOpen } from "./stay-open";
import { fetchLateParts, late } from "./late";
import { useBack } from "./use-back";
import { useRest } from "./use-rest";

// The one B-roll picker (D-1021), over whatever tab is open. Its code is fetched when the editor opens, and asked for
// again if the network missed it (P531).
const loadPicker = late(() => import("../components/BrollPicker"));
const PhoneBrollPicker = FEATURES.layers ? lazy(() => loadPicker().then((file) => ({ default: file.PhoneBrollPicker }))) : null;

const PANELS: Readonly<Record<Tab, () => ReactNode>> = {
  captions: () => <CaptionEditor />,
  style: () => <PhoneStyle />,
  visuals: () => <PhoneVisuals />,
  framing: () => <FramingPanel />,
  cuts: () => <><PartsList /><CutsList /></>,
};

/** What asks for a look: a preview or a change that failed, the finished short, the late AI plan, a part it did not reach. */
function Notices() {
  const failure = useClipStore((s) => s.failure);
  const during = useClipStore((s) => s.failureDuring);
  // In the tab it leads to, it stands over the list.
  const isMissing = useMissingPart();
  const inVisuals = useUiStore((s) => s.tab === "visuals");
  return (
    <div className={styles.notices}>
      {failure === undefined ? null : <ErrorPanel failure={failure} context={readyContext(failure, during)} testId="preview-failed" compact />}
      <KeptShort />
      {FEATURES.finished_look ? <LatePlanTrigger /> : null}
      {isMissing && !inVisuals ? (
        <button type="button" className={styles.kept} onClick={() => { useUiStore.getState().selectTab("visuals"); }} data-testid="one-video-missing-go">
          <span><span>{phoneWords.oneVideo.missing}</span></span>
          <ChevronIcon />
        </button>
      ) : null}
    </div>
  );
}

export function PhoneEditor({ onBack, toList }: { onBack: () => void; /** The clip is a short of a list, which back leads to. */ toList: boolean }) {
  const tab = useUiStore((s) => s.tab);
  const one = useShortsStore(oneVideoOpen);
  const selectTab = useUiStore((s) => s.selectTab);
  const [detent, setDetent] = useState<Detent>("half");
  const video = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const rest = useRest();
  useStayOpen();
  const picking = useBrollStore((s) => s.picking !== null);
  // Its dialog has no entry of its own (D-1250): back would leave the video under it.
  useBack(picking, () => { useBrollStore.getState().pick(null); });
  const height = useWordDetent(detent);
  // The late parts are fetched now, while the network that brought the captions is there (P531, the audit's 4.1).
  useEffect(fetchLateParts, []);
  // A failure that has just come must be seen.
  const news = useClipStore((s) => s.failure?.code ?? "");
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
        <PhoneVideo box={video} />
      </main>
      <BottomSheet
        detent={height}
        onDetent={setDetent}
        label={one ? phoneWords.oneVideo.sheet : phoneWords.editor.sheet}
        follower={video}
        onMoving={rest}
        above={<div className={styles.under}><PhoneTransport /><PhoneWordSheet /></div>}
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
        <div key={tab} role="tabpanel" id={TAB_PANEL_ID} aria-labelledby={`phone-tab-${tab}`} className={styles.panel} data-tab={tab} onClick={tab === "captions" ? nearWord : undefined}>{PANELS[tab]()}</div>
      </BottomSheet>
      {PhoneBrollPicker !== null && picking ? <Suspense fallback={null}><PhoneBrollPicker /></Suspense> : null}
    </div>
  );
}
