// V6.8 (v6.8implementation §1.4, §12, D-846; P398): the picker, for the words
// in `broll-store.ts`: first "My clips" (the box itself), then "Where should it
// start?", the clip playing the part that will be shown, in the short's shape
// and with the chosen fit, with a plain slider under it. "Change" on a row
// opens it at the second step, on the clip the row shows. A modal `<dialog>`:
// the focus stays inside, Escape closes it, and the focus goes back to where
// it came from. With `stock_broll` (P403, §10) the first step has a second tab,
// "Stock", which stays as it was left until the picker closes. Loaded only when
// it opens.

import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { broll } from "../../copy/broll";
import type { BrollFit } from "../../gen/domain";
import { type BoxItem, type BrollSpot, useBrollStore } from "../../state/broll-store";
import { phoneState } from "../../state/phone-store"; // App (P498)
import { fileOf, loadBox } from "../../usecases/asset-box";
import { addBroll, changeBroll, defaultFit } from "../../usecases/edit-broll";
import { useBlobUrl } from "../hooks/use-blob-url";
import { X } from "../icons";
import { Button } from "../primitives/Button";
import { IconButton } from "../primitives/IconButton";
import { SegmentedControl } from "../primitives/SegmentedControl";
import { Slider } from "../primitives/Slider";
import { Tabs } from "../primitives/Tabs";
import styles from "../styles/broll.module.css";
import editor from "../styles/editor.module.css";
import { AssetBox } from "./AssetBox";

const StockTab = FEATURES.stock_broll ? lazy(() => import("./StockTab").then((file) => ({ default: file.StockTab }))) : null;
// App (P498, D-1057): the phone's first step, two large choices; no computer fetches it.
const PhoneBrollSources = FEATURES.phone ? lazy(() => import("../phone/PhoneBrollSources").then((file) => ({ default: file.PhoneBrollSources }))) : null;
// App (P499, D-1023): and its second, with the words' start and end.
const PhoneBrollStart = FEATURES.phone ? lazy(() => import("../phone/PhoneBrollStart").then((file) => ({ default: file.PhoneBrollStart }))) : null;

const copy = broll.picker;
const MS = 1_000;
const START_STEP_MS = 100;

/** The part of the clip that will be shown, again and again, as the short will show it. A clip the browser cannot play shows its picture. */
function Part({ item, startMs, lengthMs, fit }: { item: BoxItem; startMs: number; lengthMs: number; fit: BrollFit }) {
  const [file, setFile] = useState<Blob>();
  const [unplayable, setUnplayable] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const url = useBlobUrl(file);
  const picture = useBlobUrl(item.thumb);

  useEffect(() => {
    let live = true;
    void fileOf(item.id).then((read) => {
      if (live) {
        setFile(read);
      }
    });
    return () => {
      live = false;
    };
  }, [item.id]);

  useEffect(() => {
    if (player.current !== null) {
      player.current.currentTime = startMs / MS;
    }
  }, [startMs]);

  const shape = fit === "whole" ? styles.partWhole : styles.part;
  if (item.picture || unplayable || url === undefined) {
    return (
      <div className={shape} data-testid="broll-part" data-shows="picture">
        <img src={item.picture ? (url ?? picture) : picture} alt="" />
      </div>
    );
  }
  return (
    <div className={shape} data-testid="broll-part" data-shows="clip">
      <video
        ref={player}
        src={url}
        muted
        autoPlay
        playsInline
        onLoadedMetadata={(event) => {
          event.currentTarget.currentTime = startMs / MS;
        }}
        onTimeUpdate={(event) => {
          if (event.currentTarget.currentTime * MS >= startMs + lengthMs) {
            event.currentTarget.currentTime = startMs / MS;
          }
        }}
        onEnded={(event) => {
          event.currentTarget.currentTime = startMs / MS;
          void event.currentTarget.play().catch(() => setUnplayable(true));
        }}
        onError={() => setUnplayable(true)}
      />
    </div>
  );
}

type StartProps = { spot: BrollSpot; item: BoxItem; onAnother: () => void; onDone: () => void };

function Start({ spot, item, onAnother, onDone }: StartProps) {
  const changes = spot.changes?.asset.id === item.id ? spot.changes : undefined;
  const lengthMs = spot.span === undefined ? MS : spot.span.end - spot.span.start;
  /** The last place it can start at and still fill its words. */
  const latest = Math.max(0, Math.floor((item.duration - lengthMs) / START_STEP_MS) * START_STEP_MS);
  const [startMs, setStartMs] = useState<number>(Math.min(changes?.asset.start ?? 0, item.duration));
  const [fit, setFit] = useState<BrollFit>(changes?.fit ?? defaultFit(item));
  const actions = useRef<HTMLDivElement>(null);

  // The clip that was chosen had the focus, and is gone: to what comes next.
  useEffect(() => {
    actions.current?.querySelector("button")?.focus();
  }, []);
  if (PhoneBrollStart !== null && phoneState().phone) {
    return <Suspense fallback={null}><PhoneBrollStart spot={spot} item={item} Part={Part} onAnother={onAnother} onDone={onDone} /></Suspense>;
  }

  const done = (): void => {
    onDone();
    void (spot.changes === undefined ? addBroll(spot, item, startMs, fit) : changeBroll(spot.changes.id, item, startMs, fit));
  };

  return (
    <div className={styles.start}>
      <Part item={item} startMs={startMs} lengthMs={lengthMs} fit={fit} />
      <div className={styles.startControls}>
        {item.picture || latest === 0 ? null : (
          <Slider
            label={copy.start}
            min={0}
            max={Math.max(latest, startMs)}
            step={START_STEP_MS}
            value={startMs}
            format={copy.startsAt}
            onInput={setStartMs}
            onCommit={setStartMs}
            data-testid="broll-start"
          />
        )}
        <SegmentedControl
          label={copy.fit}
          value={fit}
          onChange={setFit}
          options={[
            { value: "cover", label: copy.cover },
            { value: "whole", label: copy.whole },
          ]}
        />
        <div className={styles.startActions} ref={actions}>
          <Button variant="primary" onClick={done} data-testid="broll-add">
            {spot.changes === undefined ? copy.add : copy.done}
          </Button>
          <Button variant="ghost" onClick={onAnother} data-testid="broll-another">
            {copy.another}
          </Button>
        </div>
      </div>
    </div>
  );
}

type ChooseProps = { words: string; onChoose: (item: BoxItem) => void };

/** P407: opened from an AI's suggestion, the picker starts on "Stock", searching its words. */
type SearchProps = { search: string | undefined; clicked: BrollSpot["clicked"] };

/** The first step where stock can be searched: the box, and "Stock" beside it. */
function Sources({ words, search, clicked, onChoose, Stock }: ChooseProps & SearchProps & { Stock: NonNullable<typeof StockTab> }) {
  const [tab, setTab] = useState<"own" | "stock">(search === undefined ? "own" : "stock");
  // Opened once, it stays: its results are there again after "Choose another", without another search.
  const [opened, setOpened] = useState(search !== undefined);
  if (PhoneBrollSources !== null && phoneState().phone) {
    return <Suspense fallback={null}><PhoneBrollSources words={words} search={search} clicked={clicked} onChoose={onChoose} Stock={Stock} /></Suspense>;
  }
  return (
    <Tabs
      label={copy.tabs}
      tabs={[
        { id: "own", label: copy.myClips },
        { id: "stock", label: copy.stock },
      ]}
      selected={tab}
      onSelect={(id) => {
        setTab(id);
        setOpened(opened || id === "stock");
      }}
    >
      <div className={styles.source}>
        {tab === "own" ? <AssetBox onChoose={onChoose} /> : null}
        {opened ? (
          <div hidden={tab !== "stock"}>
            <Suspense fallback={null}>
              <Stock words={words} onChoose={onChoose} {...(search !== undefined && { suggested: search })} {...(clicked !== undefined && { clicked })} />
            </Suspense>
          </div>
        ) : null}
      </div>
    </Tabs>
  );
}

function Picker({ spot }: { spot: BrollSpot }) {
  const items = useBrollStore((state) => state.items);
  const [chosen, setChosen] = useState<string | undefined>(spot.changes?.asset.id);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const item = items.find(({ id }) => id === chosen);
  const close = (): void => useBrollStore.getState().pick(null);

  // Closed by the dialog itself before it goes, so the browser gives the focus back.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.focus();
    return () => element?.close();
  }, []);
  useEffect(() => {
    void loadBox();
  }, []);

  const another = (): void => {
    setChosen(undefined);
    dialog.current?.focus();
  };

  return (
    <dialog
      ref={dialog}
      className={[editor.sheet, styles.picker].join(" ")}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-testid="broll-picker"
      onCancel={close}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself; its content fills it, so a click there does not.
        if (event.target === event.currentTarget) {
          close();
        }
      }}
    >
      <div className={editor.sheetBody}>
        <div className={editor.sheetHead}>
          <h2 id={titleId} className={[editor.sheetTitle, styles.pickerTitle].join(" ")}>
            {copy.title(spot.words)}
          </h2>
          <IconButton icon={<X />} label={copy.close} size="sm" onClick={close} />
        </div>
        {StockTab === null ? null : (
          <div hidden={item !== undefined}>
            <Sources words={spot.words} search={spot.search} clicked={spot.clicked} onChoose={({ id }) => setChosen(id)} Stock={StockTab} />
          </div>
        )}
        {item === undefined ? (
          StockTab === null ? <AssetBox onChoose={({ id }) => setChosen(id)} /> : null
        ) : (
          <Start key={item.id} spot={spot} item={item} onAnother={another} onDone={close} />
        )}
      </div>
    </dialog>
  );
}

/** The picker while the store has words for it. */
export function BrollPicker() {
  const spot = useBrollStore((state) => state.picking);
  if (phoneState().phone) return null; // App (P498, D-1021): a phone has one picker, below, whatever tab is open.
  return spot === null ? null : <Picker key={spot.changes?.id ?? "new"} spot={spot} />;
}

/** App (P498, D-1021): the one picker of a phone, mounted once by `PhoneEditor`; nothing anywhere else. */
export function PhoneBrollPicker() {
  const spot = useBrollStore((state) => state.picking);
  return spot === null || !phoneState().phone ? null : <Picker key={spot.changes?.id ?? "new"} spot={spot} />;
}
