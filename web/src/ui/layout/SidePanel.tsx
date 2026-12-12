// The side panel (v4implementation D-178, §17.3): a failed export's card
// (D-190; the progress is the top bar's pill, D-189) or a finished one's outcome
// (v5implementation D-232), then four tabs, Captions · Style · Visuals · Framing, the choice
// kept in the interface store. While the clip is on its way the tabs are
// disabled and hold a placeholder. On a ready clip each tab has one job:
// the transcript editor (D-182), the style cards (D-186), the suggested
// visuals and the framing (D-187). V6.3 (P237): with `cuts` on, a fifth,
// Cuts: the cuts list and the filler switch (the founder's P237-Q1).

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { type Tab, useUiStore } from "../../state/ui-store";
import { CaptionEditor } from "../components/CaptionEditor";
import { EnhancePanel } from "../components/EnhancePanel";
import { ExportOutcome } from "../components/ChangeSummary";
import { ExportFailure } from "../components/ExportProgress";
import { FramingPanel } from "../components/FramingPanel";
// V6.6b (Entry 303): the AI plan asked for again once a clip is ready, with the finished look.
import { LatePlanTrigger } from "../components/LatePlan";
import { PlanItemList } from "../components/PlanItemList";
import { StylePanel } from "../components/StylePanel";
import { TextExtrasPanel } from "../components/TextExtrasPanel";
import { UpgradePrompt } from "../components/UpgradePrompt";
// V6.3 (P237): the Cuts tab.
import { CutsList } from "../components/CutsList";
import { PartsList } from "../components/PartsList";
import { Crop, Palette, Scissors, Sparkles, Type } from "../icons";
import { Skeleton } from "../primitives/Skeleton";
import { Tabs } from "../primitives/Tabs";
import styles from "../styles/panel.module.css";

const TABS = [
  { id: "captions", label: messages.panel.captions, icon: <Type /> },
  { id: "style", label: messages.panel.style, icon: <Palette /> },
  { id: "visuals", label: messages.panel.visuals, icon: <Sparkles /> },
  { id: "framing", label: messages.panel.framing, icon: <Crop /> },
  // V6.3 (P237): with `cuts` on.
  ...(FEATURES.cuts ? [{ id: "cuts" as const, label: messages.cuts.title, icon: <Scissors /> }] : []),
] as const;

function assertNever(value: never): never {
  void value;
  throw new Error("a tab this build does not know");
}

function TabContent({ tab }: { tab: Tab }) {
  switch (tab) {
    case "captions":
      return <CaptionEditor />;
    case "style":
      // V6.2 (P208, §11): the Enhance switches under the cards, with `motion` on.
      return (
        <>
          <StylePanel />
          {FEATURES.motion ? <EnhancePanel /> : null}
        </>
      );
    case "visuals":
      // V6.2 (P194): the text extras of an AI plan under its visuals.
      return (
        <>
          <PlanItemList />
          <TextExtrasPanel />
        </>
      );
    case "framing":
      return <FramingPanel />;
    case "cuts":
      // V6.4 (D-587, the founder's B6 Q10): a short's parts above its cuts.
      return (
        <>
          <PartsList />
          <CutsList />
        </>
      );
    default:
      return assertNever(tab);
  }
}

/** `ready`: the clip can be edited; otherwise the tabs wait for it. */
export function SidePanel({ ready }: { ready: boolean }) {
  const tab = useUiStore((state) => state.tab);
  const selectTab = useUiStore((state) => state.selectTab);
  return (
    <div className={styles.panel}>
      <div className={styles.export}>
        <ExportFailure />
        <ExportOutcome />
        <UpgradePrompt />
        {FEATURES.finished_look ? <LatePlanTrigger /> : null}
      </div>
      <div className={styles.tabs}>
        <Tabs tabs={TABS} selected={tab} onSelect={selectTab} label={messages.panel.label} disabled={!ready}>
          {ready ? (
            <TabContent tab={tab} />
          ) : (
            <div className={styles.waiting}>
              <Skeleton size="short" />
              <Skeleton />
              <Skeleton />
              <Skeleton size="block" />
            </div>
          )}
        </Tabs>
      </div>
    </div>
  );
}
