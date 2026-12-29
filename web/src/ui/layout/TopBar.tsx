// The editor's top bar (v4implementation D-178): the product's mark and the
// clip's length on the left; on the right the save state, undo and redo, a
// way to start over, the shortcuts sheet's button, and Export, the one
// primary action, which turns into the export's progress pill while an
// export runs and offers "Download again" after it (D-189). Undo and redo are enabled by the history (D-184) while the
// clip is ready and no export has the preview; their tooltips name their
// shortcuts (D-185). The save state is the interface store's, "Saving…"
// while an edit is written to the device. "Account" opens the account page in
// a tab of its own: leaving this page would let go of the clip (v6implementation §13).

import { useNavigate } from "react-router";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import { useBackgroundStore } from "../../state/background-store";
import { type BlockerCode, forImport } from "../../state/blockers";
import { programLength, useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { useShortsStore } from "../../state/shorts-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { dismissClip } from "../../usecases/import-clip";
import { backToShorts } from "../../usecases/open-short";
import { ExportButton } from "../components/ExportButton";
import { ExportDone, ExportProgress, exportRunning } from "../components/ExportProgress";
import { stepHistory } from "../components/ToastHost";
import { Check, Keyboard, Redo, Undo } from "../icons";
import { Button } from "../primitives/Button";
import { IconButton } from "../primitives/IconButton";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/editor.module.css";
import primitives from "../styles/primitives.module.css";
import type { StageView } from "./Stage";

/** Why the clip cannot be let go now. While an export runs, the words of §17.2. */
function waitText(code: BlockerCode): string | undefined {
  // V6.11 (P585, D-1179): the same words while a new background is made.
  if (useBackgroundStore.getState().bake !== null) {
    return messages.editor.availableAfterExport;
  }
  if (code === "B_EXPORT_IN_PROGRESS") {
    return messages.editor.availableAfterExport;
  }
  const copy: Partial<Record<BlockerCode, string>> = messages.blockers;
  return copy[code];
}

/** Lets go of the clip and brings the drop zone back. It waits for an export that runs. */
function StartOver() {
  // Read so that the button is drawn again when an export starts and when it ends.
  useExportStore((state) => state.status);
  useBackgroundStore((state) => state.bake !== null);
  const blocker = forImport();
  const reason = blocker === null ? undefined : waitText(blocker);
  return (
    <Button
      variant="ghost"
      disabled={blocker !== null}
      {...(reason === undefined ? {} : { disabledReason: reason })}
      onClick={() => {
        void dismissClip();
      }}
    >
      {messages.editor.startOver}
    </Button>
  );
}

/**
 * V6.4 (§12, F-5 A, P263): a short opened from the list goes back to it: its
 * session and audio let go of, the queue resumed, the long page shown. In
 * place of Start over, which would leave the list behind.
 */
function BackToShorts({ longPath }: { longPath: string }) {
  const navigate = useNavigate();
  useBackgroundStore((state) => state.bake !== null);
  const blocker = forImport();
  const reason = blocker === null ? undefined : waitText(blocker);
  return (
    <Button
      variant="ghost"
      disabled={blocker !== null}
      {...(reason === undefined ? {} : { disabledReason: reason })}
      onClick={() => {
        void navigate(longPath);
        void backToShorts();
      }}
      data-testid="shorts-back"
    >
      {shortsCopy.back}
    </Button>
  );
}

/** Undo and redo (D-184): each enabled when the history has a step and the clip can take a change. */
function UndoRedo({ ready }: { ready: boolean }) {
  const canUndo = useHistoryStore((state) => state.canUndo);
  const canRedo = useHistoryStore((state) => state.canRedo);
  const locked = usePreviewStore((state) => state.status === "locked");
  const usable = ready && !locked;
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  return (
    <span className={styles.group}>
      <IconButton
        icon={<Undo />}
        label={messages.editor.undo}
        disabled={!usable || !canUndo}
        {...reason}
        shortcut={{ keys: [messages.keys.z], mod: true }}
        onClick={() => {
          void stepHistory("undo");
        }}
        data-testid="undo"
      />
      <IconButton
        icon={<Redo />}
        label={messages.editor.redo}
        disabled={!usable || !canRedo}
        {...reason}
        shortcut={{ keys: [messages.keys.shift, messages.keys.z], mod: true }}
        onClick={() => {
          void stepHistory("redo");
        }}
        data-testid="redo"
      />
    </span>
  );
}

/** Export, the pill while an export runs, and the success state beside Export once one is done. */
function ExportControl() {
  const status = useExportStore((state) => state.status);
  if (exportRunning(status)) {
    return <ExportProgress />;
  }
  return (
    <>
      {status === "done" ? <ExportDone /> : null}
      <ExportButton />
    </>
  );
}

function SaveState() {
  const save = useUiStore((state) => state.save);
  return (
    <span className={styles.save}>
      {save === "saving" ? <Spinner size="sm" /> : <Check size={16} />}
      {save === "saving" ? messages.editor.saving : messages.editor.saved}
    </span>
  );
}

/** A link, drawn as the bar's quiet buttons are. */
function AccountLink({ path }: { path: string }) {
  return (
    <a className={[primitives.button, primitives.ghost, primitives.md, styles.barLink].join(" ")} href={path} target="_blank" rel="noopener" data-testid="account-link">
      {messages.editor.account}
      <span className={styles.srOnly}> {messages.editor.newTab}</span>
    </a>
  );
}

export function TopBar({ view, accountPath, longPath }: { view: StageView; accountPath: string; longPath?: string }) {
  // V6.4 (P263): the clip on screen is a short of the list (opened from it).
  const fromList = useShortsStore((state) => state.open !== null);
  const shortOfList = FEATURES.director && fromList && longPath !== undefined;
  // V6.3 (P237a, the founder's CP 3 answer): on the cuts path, the cut video's length.
  const lengthMs = useClipStore((state) =>
    state.cuts === undefined || state.timeMap === undefined ? state.clipInfo?.duration : programLength(state.timeMap),
  );
  const showShortcuts = useUiStore((state) => state.showShortcuts);
  const ready = view === "ready";
  // A clip is on its way or ready: the controls that act on it are shown, disabled until they can.
  const working = ready || view === "processing" || view === "download" || view === "cancelled";
  return (
    <header className={styles.topBar}>
      <span className={styles.mark}>{messages.editor.mark}</span>
      {lengthMs === undefined ? null : (
        <span className={styles.length}>
          <span className={styles.srOnly}>{messages.editor.lengthLabel(lengthMs)}</span>
          <span aria-hidden="true">{messages.preview.clock(lengthMs)}</span>
        </span>
      )}
      <span className={styles.spacer} />
      {ready ? <SaveState /> : null}
      {working ? <UndoRedo ready={ready} /> : null}
      {shortOfList ? <BackToShorts longPath={longPath} /> : ready ? <StartOver /> : null}
      <IconButton
        icon={<Keyboard />}
        label={messages.shortcuts.open}
        shortcut={{ keys: [messages.keys.question] }}
        onClick={() => {
          showShortcuts(true);
        }}
        data-testid="shortcuts-open"
      />
      <AccountLink path={accountPath} />
      <ExportControl />
    </header>
  );
}
