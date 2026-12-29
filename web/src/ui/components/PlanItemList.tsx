// The Visuals tab (v4implementation D-187, D-154): the plan's suggested
// visuals in time order, each a row with its kind's icon, its friendly
// label, its figure, its time (a seek) and a switch; "N of M visuals on" over
// them. With none, the sentence of PS §10 J7 and what Offcut looks for. The
// figure is the detector's own display text (INV-22): nothing is parsed here.
// V6.2 (P194): the five plan kinds' own icons, and "Regenerate plan" under the
// list with `ai_plan` and the settings switch on (§8.3).

import { type ReactNode, useState } from "react";
import { lazy, Suspense } from "react"; // V6.8 (P399)

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
// V6.6b (P292): a row's first label, for catalog 4's kinds.
import { planFirstLabel } from "../../copy/plan";
import type { EventKind, PlanItem, Word } from "../../gen/domain";
import { listedItems, useClipStore } from "../../state/clip-store";
import { phoneState } from "../../state/phone-store"; // App (P518c, D-1262)
import { usePlanStore } from "../../state/plan-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { pause, scrub } from "../../usecases/control-preview";
import { regeneratePlan } from "../../usecases/regenerate-plan";
import { toggleEvent } from "../../usecases/toggle-event";
import { ArrowRight, Hash, Heading, Highlighter, List, RefreshCw, Shapes, Smile, Zap, ZoomIn } from "../icons";
import { Button } from "../primitives/Button";
import { PanelSection } from "../primitives/PanelSection";
import { Switch } from "../primitives/Switch";
import styles from "../styles/panel.module.css";
import { CutsSection } from "./CutsSection";
// V6.6b (Entry 303): with the finished look, the late plan's line and the toast's reasons.
import { RegeneratePlanLook } from "./LatePlan";
// V6.9 (P447, D-932): "Improve with AI" on a hand-picked short, for a build without the finished look.
import { useImprove } from "./LatePlan";
// V6.7 QT14 (item 19): the row of the hook title the scene adds to a short planned by the rules.
import { RulesHookRow } from "./RulesHookRow";

// V6.8 (v6.8implementation §1.4, P399): the short's B-rolls; a chunk of its own, which no build without the flag asks for.
const BrollRows = FEATURES.layers ? lazy(() => import("./BrollRows").then((file) => ({ default: file.BrollRows }))) : null;
const brollRows =
  BrollRows === null ? null : (
    <Suspense fallback={null}>
      <BrollRows />
    </Suspense>
  );

// V6.11 (P601, v6.11implementation D-1204): the opening title behind the person; a chunk of its own, asked for only with the flag.
const TitleBehind = FEATURES.words_behind ? lazy(() => import("./TitleBehind").then((file) => ({ default: file.TitleBehind }))) : null;
const titleBehind =
  TitleBehind === null ? null : (
    <Suspense fallback={null}>
      <TitleBehind place="visuals" />
    </Suspense>
  );

const KIND_ICON: Record<EventKind, ReactNode> = {
  number_reveal: <Hash />,
  list_reveal: <List />,
  from_to: <ArrowRight />,
  keyword_pop: <Zap />,
  // V6.2 (D-446, P194): each kind its own Lucide icon.
  emphasis: <Highlighter />,
  icon_pop: <Shapes />,
  punch_in: <ZoomIn />,
  emoji: <Smile />,
  hook_title: <Heading />,
  // V6.6b (D-661): catalog 4's kinds, on the icons in hand.
  list_builder: <List />,
  number_moment: <Hash />,
  quote_card: <Heading />,
  versus: <ArrowRight />,
  definition_card: <Heading />,
  step_tracker: <List />,
  timeline: <List />,
  checklist: <List />,
  shape_frame: <Shapes />,
  transition: <Shapes />,
  end_card: <Heading />,
  kinetic_moment: <Heading />,
};

/**
 * "Regenerate plan" (§8.3): one request; a plan that keeps an item replaces
 * the clip's, and anything else leaves it and says why in a toast.
 */
function RegeneratePlan() {
  const switchOn = usePlanStore((state) => state.switchOn);
  const ready = useClipStore((state) => state.status === "ready");
  const locked = usePreviewStore((state) => state.status === "locked");
  const [busy, setBusy] = useState(false);
  // V6.9 (P447, D-932)
  const improve = useImprove();
  if (!FEATURES.ai_plan || !switchOn) {
    return null;
  }
  if (FEATURES.finished_look) {
    return <RegeneratePlanLook />;
  }
  const copy = messages.plan;
  return (
    <div className={styles.regenerate}>
      <Button
        variant="secondary"
        size="sm"
        icon={<RefreshCw size={16} />}
        busy={busy}
        disabled={!ready || locked}
        {...(locked ? { disabledReason: messages.editor.availableAfterExport } : {})}
        data-testid="regenerate-plan"
        onClick={() => {
          setBusy(true);
          void regeneratePlan().then((result) => {
            setBusy(false);
            if (!result.ok) {
              useUiStore.getState().pushToast({ id: "plan-regenerate", message: copy.regenerateLine(result.why) });
            }
          });
        }}
      >
        {improve?.label ?? copy.regenerate}
      </Button>
      {improve === null ? null : (
        <p className={styles.note} data-testid="improve-hint">
          {improve.hint}
        </p>
      )}
    </div>
  );
}

/** The words of a range, as the transcript editor shows them (an edit in place of what was heard). */
function wordsOf(words: readonly Word[], edits: Readonly<Record<number, string>>, from: number, to: number): string {
  const shown: string[] = [];
  for (let i = from; i < to; i += 1) {
    const text = edits[i] ?? words[i]?.text ?? "";
    if (text !== "") {
      shown.push(text);
    }
  }
  return shown.join(" ");
}

/**
 * What a row says the visual shows: the detector's display text, or the
 * item's words. V6.2 (P211a, D-506): the hook title's is the hook's own
 * text, as drawn; its words are the whole clip.
 */
function figureOf(item: PlanItem, words: readonly Word[], edits: Readonly<Record<number, string>>, hook: string | null): string {
  const own = (): string => wordsOf(words, edits, item.anchors.start, item.anchors.end);
  if (item.kind === "hook_title" && hook !== null) {
    return hook;
  }
  // V6.6b (P292): a kind of catalog 4 shows its first label; one without a label, its words.
  const label = planFirstLabel(item.params);
  if (label !== undefined) {
    return label;
  }
  if (item.params.kind !== "detected") {
    // A plan of a model (V6.2) points at words.
    return own();
  }
  const params = item.params.params;
  switch (params.kind) {
    case "number_reveal":
      return params.value.display;
    case "from_to":
      return messages.visuals.fromTo(params.from.display, params.to.display);
    case "list_reveal":
      return params.header === "" ? messages.visuals.points(params.count) : params.header;
    case "keyword_pop":
      return wordsOf(words, edits, params.word, params.word + 1);
    // V6.2's kinds (D-446) come from a model as word pointers, never as the detector's reading.
    case "emphasis":
    case "icon_pop":
    case "punch_in":
    case "emoji":
    case "hook_title":
      return own();
    // V6.6b's kinds (D-661): a model's too, never the detector's reading.
    case "list_builder":
    case "number_moment":
    case "quote_card":
    case "versus":
    case "definition_card":
    case "step_tracker":
    case "timeline":
    case "checklist":
    case "shape_frame":
    case "transition":
    case "end_card":
    case "kinetic_moment":
      return own();
    default:
      return own();
  }
}

export function PlanItemList() {
  const plan = useClipStore((state) => state.plan);
  // V6.2 (P211a, D-504): with `ai_plan` on, only the items the scene kept.
  const kept = useClipStore((state) => state.planKept);
  const hook = useClipStore((state) => state.planExtras?.hook) ?? null;
  const words = useClipStore((state) => state.transcript?.words) ?? [];
  const edits = useClipStore((state) => state.edit.word_edits);
  const overrides = useClipStore((state) => state.edit.event_overrides);
  const locked = usePreviewStore((state) => state.status === "locked");
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  // In time order; every V4 item is shown until the user says otherwise (D-145).
  const items = [...listedItems(plan, kept, FEATURES.ai_plan)].sort((a, b) => a.anchors.start - b.anchors.start);
  const on = items.filter((item) => overrides[item.id] ?? true).length;

  if (items.length === 0) {
    return (
      <PanelSection title={messages.panel.visuals}>
        <RulesHookRow />
        {phoneState().phone ? null : <>
        {titleBehind}
        </>}
        <p className={styles.empty} data-testid="no-events-found">
          {messages.visuals.noEventsFound}
        </p>
        <p className={styles.note}>{messages.visuals.whatWeLookFor}</p>
        {brollRows}
        <RegeneratePlan />
        <CutsSection />
      </PanelSection>
    );
  }
  return (
    <PanelSection title={messages.panel.visuals} hint={messages.visuals.count(on, items.length)}>
      <RulesHookRow />
      <ul className={styles.rows} data-testid="plan-items">
        {items.map((item) => {
          const startMs = words[item.anchors.start]?.start_ms ?? 0;
          const time = messages.preview.clock(startMs);
          return (
            <li key={item.id} className={styles.row} data-kind={item.kind}>
              <span className={styles.rowIcon} aria-hidden="true">
                {KIND_ICON[item.kind]}
              </span>
              <button
                type="button"
                className={styles.rowTime}
                aria-label={messages.visuals.goTo(time)}
                onClick={() => {
                  // Program time is the recording's in V4 (D-164); the preview stays paused there.
                  void pause().then(() => scrub(startMs));
                }}
              >
                {time}
              </button>
              <span className={styles.rowSwitch}>
                <Switch
                  checked={overrides[item.id] ?? true}
                  label={messages.visuals.kind[item.kind]}
                  hint={figureOf(item, words, edits, hook)}
                  disabled={locked}
                  {...reason}
                  onChange={(checked) => {
                    void toggleEvent(item.id, checked);
                  }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      {phoneState().phone ? null : <>
      {titleBehind}
      </>}
      {brollRows}
      <RegeneratePlan />
      <CutsSection />
    </PanelSection>
  );
}
