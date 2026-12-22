// V6.8 (v6.8implementation §1.4, §12, D-856 to D-862; P397): "Your clips and
// pictures", under the long page's drop zone, and in the picker's "My clips"
// (`onChoose`: a picture is then a button that chooses it). Loaded only with
// `layers` on. A file is dropped anywhere on the box, or chosen with "Add
// clips"; its name is never read (PS §17). What is typed into "What is this?"
// is kept as it is typed. A deletion asks only when a short shows the item.

import { type DragEvent, useEffect, useId, useRef, useState } from "react";

import { broll } from "../../copy/broll";
import { type BoxItem, useBrollStore } from "../../state/broll-store";
import { addToBox, cancelAdding, deleteItem, loadBox, NAME_CHARS, nameItem, shortsUsing } from "../../usecases/asset-box";
import { ASK_BROLL } from "../../usecases/broll-ask";
import { useBlobUrl } from "../hooks/use-blob-url";
import { X } from "../icons";
import { Button } from "../primitives/Button";
import { IconButton } from "../primitives/IconButton";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/broll.module.css";

const copy = broll.box;

/** What the file chooser offers first: a hint to the browser. `import-asset.ts` decides by the file's first bytes. */
const PICKER_ACCEPT = "video/mp4,video/quicktime,.mp4,.mov,image/jpeg,image/png,image/webp";

/** What an item is called aloud: its name, or what it is. */
function nameOf(item: BoxItem): string {
  return item.label.trim() || (item.picture ? copy.picture : `${copy.video}, ${copy.length(item.duration)}`);
}

/** An item's picture, with a clip's length on it. */
export function ItemPicture({ item }: { item: { thumb: Blob | undefined; picture: boolean; duration: number } }) {
  const url = useBlobUrl(item.thumb);
  return (
    <span className={styles.picture}>
      {url === undefined ? null : <img src={url} alt="" draggable={false} />}
      {item.picture ? null : <span className={styles.length}>{copy.length(item.duration)}</span>}
    </span>
  );
}

type ItemProps = { item: BoxItem; asked: boolean; onDelete: () => void; onChoose: ((item: BoxItem) => void) | undefined };

function Item({ item, asked, onDelete, onChoose }: ItemProps) {
  return (
    <li className={asked ? styles.itemAsked : styles.item} data-testid="asset-item" data-id={item.id}>
      {onChoose === undefined ? (
        <ItemPicture item={item} />
      ) : (
        <button type="button" className={styles.choose} aria-label={nameOf(item)} onClick={() => onChoose(item)} data-testid="asset-choose">
          <ItemPicture item={item} />
        </button>
      )}
      <span className={styles.delete}>
        <IconButton icon={<X />} size="sm" label={copy.deleteItem(nameOf(item))} onClick={onDelete} data-testid="asset-delete" />
      </span>
      <input
        className={styles.name}
        type="text"
        autoComplete="off"
        maxLength={NAME_CHARS}
        placeholder={copy.label}
        aria-label={`${copy.label} ${item.picture ? copy.picture : `${copy.video}, ${copy.length(item.duration)}`}`}
        value={item.label}
        onChange={(event) => {
          void nameItem(item.id, event.target.value).catch(() => undefined);
        }}
        data-testid="asset-name"
      />
      {item.origin === undefined ? null : <span className={styles.from}>{broll.fromPixabay}</span>}
    </li>
  );
}

export type AssetBoxProps = {
  /** The picker's: the person chose this item. The box then has no title of its own. */
  onChoose?: (item: BoxItem) => void;
};

export function AssetBox({ onChoose }: AssetBoxProps) {
  const items = useBrollStore((state) => state.items);
  const waiting = useBrollStore((state) => state.waiting);
  const refused = useBrollStore((state) => state.refused);
  const lasting = useBrollStore((state) => state.lasting);
  const [over, setOver] = useState(false);
  /** The item whose deletion waits for an answer, and how many shorts show it. */
  const [asking, setAsking] = useState<{ id: string; shorts: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    void loadBox();
  }, []);

  useEffect(() => {
    question.current?.querySelector("button")?.focus();
  }, [asking]);

  const add = (list: FileList | null): void => {
    // Read at once: the browser empties the field's list when the field is emptied.
    const files = [...(list ?? [])];
    if (files.length > 0) {
      void addToBox(files).then(([item]) => {
        // One clip added from the picker is the one the person wants: no second click.
        if (files.length === 1 && item !== undefined) {
          onChoose?.(item);
        }
      });
    }
  };
  // The button that had the focus goes with its item: the focus stays in the box.
  const remove = (id: string): void => {
    setAsking(null);
    box.current?.focus();
    void deleteItem(id).catch(() => undefined);
  };
  const ask = (id: string): void => {
    void shortsUsing(id).then((shorts) => {
      if (shorts.length === 0) {
        remove(id);
      } else {
        setAsking({ id, shorts: shorts.length });
      }
    });
  };

  // Without the first and the last, the browser would open the dropped file in the tab.
  const dropHandlers = {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
        setOver(false);
      }
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setOver(false);
      add(event.dataTransfer.files);
    },
  };

  return (
    <section
      ref={box}
      className={[onChoose === undefined ? styles.box : styles.boxInPicker, over ? styles.over : undefined].filter(Boolean).join(" ")}
      tabIndex={-1}
      aria-labelledby={onChoose === undefined ? titleId : undefined}
      aria-label={onChoose === undefined ? undefined : copy.title}
      data-testid="asset-box"
      {...dropHandlers}
    >
      <div className={styles.head}>
        {onChoose === undefined ? (
          <div className={styles.words}>
            <h2 className={styles.title} id={titleId}>
              {copy.title}
            </h2>
            <p className={styles.hint}>{ASK_BROLL ? copy.hintAsk : copy.hint}</p>
          </div>
        ) : null}
        <Button variant="secondary" onClick={() => picker.current?.click()} data-testid="asset-add">
          {copy.add}
        </Button>
        <input
          ref={picker}
          type="file"
          accept={PICKER_ACCEPT}
          multiple
          hidden
          tabIndex={-1}
          onChange={(event) => {
            add(event.target.files);
            // The same file can be chosen again: the field keeps nothing.
            event.target.value = "";
          }}
          data-testid="asset-files"
        />
      </div>
      {items.length === 0 ? null : (
        <ul className={styles.items}>
          {items.map((item) => (
            <Item key={item.id} item={item} asked={asking?.id === item.id} onDelete={() => ask(item.id)} onChoose={onChoose} />
          ))}
        </ul>
      )}
      {asking === null ? null : (
        <div ref={question} className={styles.question} role="group" aria-label={copy.delete} data-testid="asset-question">
          <p className={styles.text} role="alert">
            {copy.used(asking.shorts)}
          </p>
          <Button size="sm" variant="secondary" onClick={() => setAsking(null)} data-testid="asset-keep">
            {copy.keep}
          </Button>
          <Button size="sm" variant="danger" onClick={() => remove(asking.id)} data-testid="asset-delete-used">
            {copy.delete}
          </Button>
        </div>
      )}
      <div className={styles.work}>
        <div className={styles.line} role="status" data-testid="asset-line">
          {waiting === 0 ? null : (
            <>
              <Spinner size="sm" />
              <span>{copy.adding(waiting)}</span>
            </>
          )}
        </div>
        {waiting === 0 ? null : (
          <Button size="sm" variant="secondary" onClick={cancelAdding} data-testid="asset-cancel">
            {copy.cancel}
          </Button>
        )}
      </div>
      {refused === null ? null : (
        <p className={styles.problem} role="alert" data-testid="asset-refused" data-code={refused}>
          {copy.refused[refused]}
        </p>
      )}
      {items.length > 0 && lasting === false ? <p className={styles.hint}>{copy.notLasting}</p> : null}
    </section>
  );
}
