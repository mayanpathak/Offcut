// The Style tab (v4implementation D-186): the four cards, drawn from the
// clip at the preview's position, and the Highlight numbers switch (D-169).
// The cards are drawn when the tab opens and again, debounced, when what the
// frame shows changes: the position, the words, the placement, the framing,
// the visuals or the highlight. While an export runs they cannot be chosen
// (TS §12.4).

import { lazy, Suspense, useEffect, useRef } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { useBrandStore } from "../../state/brand-store";
import { useClipStore } from "../../state/clip-store";
import { phoneState } from "../../state/phone-store"; // App (P518c, D-1262)
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { setHighlightNumbers } from "../../usecases/set-highlight-numbers";
import { setProgressBar } from "../../usecases/set-look";
import { setStyle } from "../../usecases/set-style";
import { forgetThumbnails, refreshThumbnails } from "../../usecases/style-thumbnails";
import { PanelSection } from "../primitives/PanelSection";
import { Switch } from "../primitives/Switch";
import { StylePicker } from "./StylePicker";

// V6.10 (P548, D-1129): the brand's switch and form, fetched only with the flag.
const BrandSwitch = FEATURES.brand_kit ? lazy(() => import("./BrandSwitch").then((file) => ({ default: file.BrandSwitch }))) : null;
const BrandForm = FEATURES.brand_kit ? lazy(() => import("./BrandForm").then((file) => ({ default: file.BrandForm }))) : null;
// V6.11 (P584, D-1206): the new background, the same way.
const BackgroundPanel = FEATURES.new_background ? lazy(() => import("./BackgroundPanel").then((file) => ({ default: file.BackgroundPanel }))) : null;

export function StylePanel() {
  const edit = useClipStore((state) => state.edit);
  const clip = useClipStore((state) => state.status);
  const position = usePreviewStore((state) => state.position);
  const preview = usePreviewStore((state) => state.status);
  const seekBusy = usePreviewStore((state) => state.seekBusy);
  const thumbnails = useUiStore((state) => state.thumbnails);
  // V6.10 (D-1128): a card shows the brand as the frame does; always `null` with the flag off.
  const drawnBrand = useBrandStore((state) => state.drawn);
  const locked = preview === "locked";
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};

  // Drawn at once when the tab opens; let go when it closes.
  useEffect(() => {
    refreshThumbnails(true);
    return forgetThumbnails;
  }, []);

  // Again when the frame would look different, or when a paused, ready clip can be drawn again;
  // not for the values the tab opened with, which the opening's draw shows.
  const { word_edits, event_overrides, caption_position, crop_offset, highlight_numbers, brand_off } = edit;
  const shown = JSON.stringify([position, word_edits, event_overrides, caption_position, crop_offset, highlight_numbers, drawnBrand, brand_off]);
  const state = `${clip} ${preview} ${String(seekBusy)} ${shown}`;
  const drawnFor = useRef(state);
  useEffect(() => {
    if (drawnFor.current !== state) {
      drawnFor.current = state;
      refreshThumbnails();
    }
  }, [state]);

  return (
    <PanelSection title={messages.panel.style}>
      <StylePicker
        value={edit.style}
        thumbnails={thumbnails}
        onChoose={(style) => {
          void setStyle(style);
        }}
        {...reason}
      />
      {/* V6.6b (P313, F-2, D-673): the progress bar, under the cards, with the flag only. */}
      {FEATURES.finished_look ? (
        <Switch
          checked={edit.look?.progress_bar ?? false}
          label={messages.look.progressBar.label}
          hint={messages.look.progressBar.hint}
          disabled={locked}
          {...reason}
          onChange={(on) => {
            void setProgressBar(on);
          }}
          data-testid="progress-bar"
        />
      ) : null}
      <Switch
        checked={edit.highlight_numbers}
        label={messages.style.highlightNumbers}
        hint={messages.style.highlightNumbersHint}
        disabled={locked}
        {...reason}
        onChange={(on) => {
          void setHighlightNumbers(on);
        }}
        data-testid="highlight-numbers"
      />
      {BrandSwitch === null || BrandForm === null ? null : (
        <Suspense fallback={null}>
          <BrandSwitch />
          <BrandForm />
        </Suspense>
      )}
      {phoneState().phone ? null : <>
      {BackgroundPanel === null ? null : (
        <Suspense fallback={null}>
          <BackgroundPanel />
        </Suspense>
      )}
      </>}
    </PanelSection>
  );
}
