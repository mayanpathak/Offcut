// V6.11 (P584, v6.11implementation D-1192, D-1193, §10.1): the walls to choose from: a picture of the person's own, the
// two ready ones, and the last six own pictures, each with "Remove". No picture leaves the computer.

import { useEffect, useRef, useState } from "react";

import { backgroundNotes, backgroundPanel } from "../../copy/background";
import type { WallRef } from "../../state/background-store";
import { chooseWall, forgetWall } from "../../usecases/still-background";
import { listWalls, openWall, readyWallUrl, removeWall, takeWall } from "../../usecases/wall-intake";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import styles from "../styles/background.module.css";

const copy = backgroundPanel.walls;
const { refused: refusals, small: isSmall } = backgroundPanel;
const READY = ["shelf", "bright"] as const;

function OwnPicture({ sha16 }: { sha16: string }) {
  const [picture, setPicture] = useState<Blob>();
  useEffect(() => {
    let here = true;
    void openWall(sha16).then((found) => {
      if (here && found !== null) {
        setPicture(found);
      }
    });
    return () => {
      here = false;
    };
  }, [sha16]);
  const url = useBlobUrl(picture);
  return url === undefined ? null : <img src={url} alt="" decoding="async" />;
}

export type BackgroundWallsProps = { wall: WallRef | null; disabled: boolean };

export function BackgroundWalls({ wall, disabled }: BackgroundWallsProps) {
  const files = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState<readonly string[]>([]);
  const [reading, setReading] = useState(false);
  /** What is said of the last picture: why it is not taken, or that it is small. */
  const [said, setSaid] = useState<{ text: string; isRefused: boolean }>();
  /** The last file chosen: an older one that is read later says nothing and is not chosen. */
  const last = useRef(0);

  const list = async (): Promise<void> => {
    setOwn(await listWalls().catch(() => []));
  };
  useEffect(() => {
    void list();
    const chosen = last;
    return () => {
      chosen.current = -1;
    };
  }, []);

  const choose = async (file: File): Promise<void> => {
    last.current += 1;
    const mine = last.current;
    setSaid(undefined);
    setReading(true);
    const taken = await takeWall(file);
    if (mine !== last.current) {
      return;
    }
    setReading(false);
    if ("refused" in taken) {
      const { refused } = taken;
      const words = { kind: refusals.kind, heic: refusals.heic, too_big: refusals.tooLarge, unreadable: refusals.unreadable, no_room: backgroundNotes.noRoom(Math.ceil(file.size / 1e6)) };
      setSaid({ text: words[refused], isRefused: true });
      return;
    }
    if (taken.small) {
      setSaid({ text: isSmall, isRefused: false });
    }
    chooseWall({ kind: "own", sha16: taken.sha16 });
    await list();
  };
  const remove = async (sha16: string): Promise<void> => {
    forgetWall(sha16);
    await removeWall(sha16).catch(() => undefined);
    await list();
  };

  const isChosen = (ref: WallRef): boolean => JSON.stringify(ref) === JSON.stringify(wall);
  return (
    <div className={styles.walls} data-testid="background-walls">
      <ul className={styles.tiles}>
        {READY.map((name) => (
          <li key={name}>
            <button type="button" className={styles.tile} aria-pressed={isChosen({ kind: "ready", name })} disabled={disabled} onClick={() => chooseWall({ kind: "ready", name })} data-testid={`background-wall-${name}`}>
              <img src={readyWallUrl(name)} alt="" decoding="async" />
              <span>{copy[name]}</span>
            </button>
          </li>
        ))}
        {own.map((sha16, n) => {
          const named = `${copy.own} ${String(n + 1)}`;
          return (
            <li key={sha16}>
              <button type="button" className={styles.tile} aria-label={named} aria-pressed={isChosen({ kind: "own", sha16 })} disabled={disabled} onClick={() => chooseWall({ kind: "own", sha16 })} data-testid="background-wall-own">
                <OwnPicture sha16={sha16} />
              </button>
              <button type="button" className={styles.textButton} aria-label={`${copy.remove}: ${named}`} disabled={disabled} onClick={() => void remove(sha16)}>
                {copy.remove}
              </button>
            </li>
          );
        })}
      </ul>
      <Button disabled={disabled} busy={reading} onClick={() => files.current?.click()} data-testid="background-own">
        {copy.own}
      </Button>
      {/* Any picture may be picked, so that one that does not open here is told why. */}
      <input
        ref={files}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file !== undefined) {
            void choose(file);
          }
          // The same file can be chosen again: the field keeps nothing.
          event.target.value = "";
        }}
        data-testid="background-own-file"
      />
      <div role="status">{said === undefined ? null : <p className={said.isRefused ? styles.problem : styles.hint}>{said.text}</p>}</div>
    </div>
  );
}
