// App (docs/app §9.6, D-1077; P505): the list of shorts on a phone: the website's list, whose "Start over" is asked about
// first, and the kept ones' own way out.

import { type MouseEvent, useRef, useState } from "react";

import { useShortsStore } from "../../state/shorts-store";
import { ShortsPage } from "../pages/ShortsPage";
import styles from "./long-video.module.css";
import { PhoneAsk } from "./PhoneAsk";
import { PhoneExportShorts } from "./PhoneExportShorts";

export function PhoneShorts({ appPath }: { appPath: string }) {
  const [asking, setAsking] = useState(false);
  // The kept ones are made on a screen of their own, over the list.
  const covered = useShortsStore((s) => s.exporting !== null && s.exporting.phase !== "confirm");
  const button = useRef<HTMLButtonElement | null>(null);
  // The website's own tap, once it was answered "yes".
  const through = useRef(false);
  const caught = (event: MouseEvent<HTMLElement>): void => {
    const hit = (event.target as Element).closest<HTMLButtonElement>('[data-testid="shorts-start-over"]');
    if (hit === null || through.current) return;
    event.preventDefault();
    event.stopPropagation();
    button.current = hit;
    setAsking(true);
  };
  return (
    <>
      <div className={styles.list} inert={covered} onClickCapture={caught}><ShortsPage appPath={appPath} /></div>
      <PhoneExportShorts />
      <PhoneAsk
        question="leaveList"
        open={asking}
        onNo={() => { setAsking(false); }}
        onYes={() => {
          setAsking(false);
          through.current = true;
          button.current?.click();
          through.current = false;
        }}
      />
    </>
  );
}
