// App (docs/app §9.6, D-1077; P505): the list of shorts on a phone: the website's list, whose "Start over" is asked about first.

import { type MouseEvent, useRef, useState } from "react";

import { ShortsPage } from "../pages/ShortsPage";
import styles from "./long-video.module.css";
import { PhoneAsk } from "./PhoneAsk";

export function PhoneShorts({ appPath }: { appPath: string }) {
  const [asking, setAsking] = useState(false);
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
      <div className={styles.list} onClickCapture={caught}><ShortsPage appPath={appPath} /></div>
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
