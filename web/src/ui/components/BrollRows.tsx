// V6.8 (v6.8implementation §1.4, §12, D-854, D-861; P399): the Visuals tab's
// rows of B-roll, in time order: the clip's picture (a click goes there), the
// words it is shown over, its name, a switch, "Change", how it fills the frame
// and "Remove". A row that is not shown says why, in the words the picker would
// have used; undo brings it back. Nothing for a short without B-roll. Loaded
// only with the `layers` flag.

import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import type { Broll } from "../../gen/domain";
import { type BoxItem, useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { phoneState } from "../../state/phone-store"; // App (P500)
import { usePreviewStore } from "../../state/preview-store";
import { loadBox } from "../../usecases/asset-box";
import { pause, scrub } from "../../usecases/control-preview";
import { changeHere, removeBroll, setBrollFit, SHOW_MS, switchBroll, textOf } from "../../usecases/edit-broll";
import { useBlobUrl } from "../hooks/use-blob-url";
import { type Report, useBrollReport } from "../hooks/use-broll-report";
import { Button } from "../primitives/Button";
import { Switch } from "../primitives/Switch";
import styles from "../styles/broll.module.css";
import panel from "../styles/panel.module.css";

const BrollPicker = lazy(() => import("./BrollPicker").then((file) => ({ default: file.BrollPicker })));
// P407: the AI's suggestions below the rows, only with `stock_broll`; a chunk of their own.
const BrollIdeas = FEATURES.stock_broll ? lazy(() => import("./BrollIdeas").then((file) => ({ default: file.BrollIdeas }))) : null;
// App (P500, D-1024): a phone's row says when it is shown and opens its own sheet; a tab without B-roll has the button. No computer fetches them.
const PhoneBrollRow = FEATURES.phone ? lazy(() => import("../phone/PhoneBrollRow").then((file) => ({ default: file.PhoneBrollRow }))) : null;
const PhoneBrollFirst = FEATURES.phone ? lazy(() => import("../phone/PhoneBrollButton").then((file) => ({ default: file.PhoneBrollFirst }))) : null;

type RowProps = {
  row: Broll;
  /** Its item in the box; `null` when the box was read and has none. */
  item: BoxItem | null | undefined;
  report: Report;
  onRemoved: () => void;
};

function Row({ row, item, report, onRemoved }: RowProps) {
  const locked = usePreviewStore((state) => state.status === "locked");
  const said = useClipStore((state) => state.transcript?.words[row.at.start]?.start_ms) ?? 0;
  const picture = useBlobUrl(item?.thumb);
  const span = report?.placed.find(({ id }) => id === row.id)?.span;
  const refused = report?.refused.find(({ id }) => id === row.id)?.why;
  const on = row.off !== true;
  const words = textOf(row.at);
  // A stock clip says where it is from, in place of its name (D-865).
  const name = item?.origin !== undefined ? broll.fromPixabay : item === null || item === undefined || item.label === "" ? (row.asset.picture ? broll.box.picture : broll.box.video) : item.label;
  const why = item === null ? broll.missing(1) : on && refused !== undefined ? broll.noRoom[refused] : undefined;
  const time = messages.preview.clock(span?.start ?? said);
  const off = { disabled: locked, ...(locked && { disabledReason: messages.editor.availableAfterExport }) };
  const other = row.fit === "cover" ? "whole" : "cover";
  return (
    <li className={styles.row} data-testid="broll-row" data-shown={on && span !== undefined && item !== null}>
      <div className={panel.row}>
        <button
          type="button"
          className={styles.rowPicture}
          aria-label={messages.visuals.goTo(time)}
          onClick={() => {
            void pause().then(() => scrub(span === undefined ? said : span.start + SHOW_MS));
          }}
        >
          {picture === undefined ? null : <img src={picture} alt="" />}
        </button>
        <span className={panel.rowSwitch}>
          <Switch
            checked={on}
            label={broll.rows.title}
            hint={broll.rows.shows(words, name)}
            {...off}
            onChange={(checked) => {
              void switchBroll(row.id, checked);
            }}
          />
        </span>
      </div>
      {PhoneBrollRow === null || !phoneState().phone ? null : (
        <Suspense fallback={null}>
          <PhoneBrollRow row={row} span={on ? span : undefined} off={off} onRemoved={onRemoved} />
        </Suspense>
      )}
      {why === undefined ? null : (
        <p className={styles.why} data-testid="broll-why">
          {why}
        </p>
      )}
      <div className={styles.rowActions} role="group" aria-label={broll.rows.shows(words, name)}>
        <Button variant="ghost" size="sm" {...off} data-testid="broll-change" onClick={() => void changeHere(row.id)}>
          {broll.rows.change}
        </Button>
        <Button variant="ghost" size="sm" {...off} data-testid="broll-fit" onClick={() => void setBrollFit(row.id, other)}>
          {broll.picker[other]}
        </Button>
        <Button variant="ghost" size="sm" {...off} data-testid="broll-remove" onClick={() => void removeBroll(row.id).then(onRemoved)}>
          {broll.rows.remove}
        </Button>
      </div>
    </li>
  );
}

const NONE: readonly Broll[] = [];

export function BrollRows() {
  const rows = useClipStore((state) => state.edit.broll) ?? NONE;
  const items = useBrollStore((state) => state.items);
  // A row's "Change", or a suggestion's "Find a clip on Pixabay" (P407): the picker is this tab's.
  const changing = useBrollStore((state) => state.picking?.changes !== undefined || state.picking?.search !== undefined);
  const report = useBrollReport();
  /** Whether the box was read: until then nothing is called missing. */
  const [read, setRead] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const any = rows.length > 0;
  useEffect(() => {
    if (any) {
      void loadBox().then(setRead);
    }
  }, [any]);
  const ideas =
    BrollIdeas === null ? null : (
      <Suspense fallback={null}>
        <BrollIdeas />
      </Suspense>
    );
  const picker = changing ? (
    <Suspense fallback={null}>
      <BrollPicker />
    </Suspense>
  ) : null;
  if (!any && PhoneBrollFirst !== null && phoneState().phone) {
    return (
      <Suspense fallback={null}>
        <PhoneBrollFirst />
        {ideas}
      </Suspense>
    );
  }
  if (!any) {
    return ideas === null && picker === null ? null : (
      <>
        {ideas}
        {picker}
      </>
    );
  }
  return (
    <>
      <ul ref={list} tabIndex={-1} className={[panel.rows, styles.rows].join(" ")} aria-label={broll.rows.title} data-testid="broll-rows">
        {[...rows]
          .sort((a, b) => a.at.start - b.at.start)
          .map((row) => (
            <Row
              key={row.id}
              row={row}
              item={items.find(({ id }) => id === row.asset.id) ?? (read ? null : undefined)}
              report={report}
              // The button that had the focus is gone with its row.
              onRemoved={() => list.current?.focus()}
            />
          ))}
      </ul>
      {ideas}
      {picker}
    </>
  );
}
