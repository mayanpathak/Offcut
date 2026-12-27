// App (docs/app §8.1; D-992, D-993, D-1089, AP-25): Home. Record or choose, the one large card with what is really there,
// and the month's counter. A signed-out person may choose; what happens to the video then is `phone-intake.ts`' matter.

import { type ReactNode, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { phoneWords } from "../../copy/phone-words";
import { programLength, useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { useIntakeStore } from "../../state/phone-intake-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { canTake, closedOver, homeShown, recordingBack, recordingLost, recordingOpened, takeSample, takeVideo, workIsKept } from "../../usecases/phone-intake";
import { posterUrl } from "../../usecases/short-poster";
import { MeterLine } from "../components/MeterLine";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import { homeCard } from "./home-card";
import styles from "./home.module.css";
import { PhoneAsk } from "./PhoneAsk";
import { PersonIcon, PictureIcon, VideocamIcon } from "./phone-icons";
import { SampleVideo } from "./SampleVideo";

const words = phoneWords.home;
/** After this long a wait is the server's, and Home says so. */
const SLOW_MS = 4_000;
const AHEAD_MS = 2_000;

/** Drawn again when any of what `canTake` asks about changes. */
function useBusy(): boolean {
  useClipStore((s) => s.status);
  useExportStore((s) => s.status);
  useSourceStore((s) => s.status);
  useShortsStore((s) => s.later);
  useShortsStore((s) => s.exporting?.phase);
  const opening = useIntakeStore((s) => s.step === "opening");
  return opening || canTake() !== null;
}

/** What the page before this one lost, if it did. */
function whatWasLost(): string | undefined {
  const clip = closedOver();
  return recordingLost() ? words.lost : clip === "working" ? words.closedWorking : clip === "open" ? words.closedOpen : undefined;
}

/** The clip behind "Continue" has edits, which another video takes the place of (AP-26). A list's short keeps its own. */
function editsWait(): boolean {
  const { status } = useClipStore.getState();
  return (status === "ready" || status === "updating") && useHistoryStore.getState().canUndo && useShortsStore.getState().open === null;
}

/** The two ways in. Each empties its field after a choice: the same video may be chosen twice. */
function WaysIn() {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [before, setBefore] = useState(whatWasLost);
  const busy = useBusy();
  const again = useIntakeStore((s) => s.step === "again");
  useEffect(() => {
    const field = camera.current;
    // The camera was left without a video. React knows this event only on a dialog.
    field?.addEventListener("cancel", recordingBack);
    return () => { field?.removeEventListener("cancel", recordingBack); };
  }, []);
  const take = (field: HTMLInputElement): void => {
    const file = field.files?.[0];
    field.value = "";
    if (file !== undefined) {
      setBefore(undefined);
      void takeVideo(file);
    }
  };
  // Asked before the chooser opens. A yes lets go of nothing yet: only a video that was really chosen takes the old one's place.
  const [asking, setAsking] = useState<"camera" | "gallery" | null>(null);
  const openField = (which: "camera" | "gallery"): void => {
    if (which === "camera") {
      recordingOpened();
      camera.current?.click();
    } else {
      gallery.current?.click();
    }
  };
  const ask = (which: "camera" | "gallery"): void => {
    if (canTake() !== null) return;
    if (editsWait()) setAsking(which);
    else openField(which);
  };
  const said = again ? words.chooseAgain : before;
  const held = busy ? { disabled: true, disabledReason: words.busy } : {};
  return (
    <div className={styles.ways}>
      {/* No value for `capture`, and video types only, or Chrome passes the camera by (D-993). */}
      <input ref={camera} className={styles.file} type="file" accept="video/*" capture tabIndex={-1} aria-hidden="true" data-testid="record-input" onChange={(e) => { take(e.currentTarget); }} />
      <input ref={gallery} className={styles.file} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" tabIndex={-1} aria-hidden="true" data-testid="choose-input" onChange={(e) => { take(e.currentTarget); }} />
      <Button variant="primary" icon={<VideocamIcon />} {...held} data-testid="record" onClick={() => { ask("camera"); }}>
        {words.record}
      </Button>
      <Button icon={<PictureIcon />} {...held} data-testid="choose" onClick={() => { ask("gallery"); }}>
        {words.choose}
      </Button>
      <p className={said === undefined ? styles.limits : styles.lost} role={said === undefined ? undefined : "status"}>{said ?? words.limits}</p>
      <PhoneAsk question="startOver" open={asking !== null} onNo={() => { setAsking(null); }} onYes={() => { setAsking(null); if (asking !== null) openField(asking); }} />
    </div>
  );
}

function usePosterFile(path: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let live = true;
    let made: string | undefined;
    if (path !== undefined) {
      void posterUrl(path).then((u) => {
        made = u;
        if (live) setUrl(u);
        else if (u !== undefined) URL.revokeObjectURL(u);
      });
    }
    return () => {
      live = false;
      setUrl(undefined);
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [path]);
  return url;
}

function Card({ picture, title, line, working, children, testId }: { picture: string | undefined; title: string; line: string; working: boolean; children?: ReactNode; testId: string }) {
  return (
    <div className={styles.card} data-testid={testId}>
      <span className={styles.poster}>{picture === undefined ? <PictureIcon /> : <img src={picture} alt="" />}</span>
      <div className={styles.about}>
        <h3 className={styles.name}>{title}</h3>
        <p className={styles.line} role={working ? "status" : undefined}>{working ? <Spinner size="sm" /> : null}{line}</p>
        {children}
      </div>
    </div>
  );
}

/** While the chosen video is looked at: its own picture, in the card's place. */
function Opening({ picture }: { picture: string | undefined }) {
  const step = useIntakeStore((s) => s.step);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = window.setTimeout(() => { setSlow(true); }, SLOW_MS);
    return () => { window.clearTimeout(timer); };
  }, [step]);
  const waits = step === "opening";
  return <Card testId="home-opening" picture={picture} title={words.opened} line={waits ? (slow ? words.connecting : words.opening) : words.signIn} working={waits} />;
}

/** The large card: the clip or the long video that is here, or for a new person one finished sample. */
function TheCard({ onContinue }: { onContinue: (to: "clip" | "long") => void }) {
  const clip = useClipStore((s) => s.status);
  const clipMs = useClipStore((s) => (s.cuts === undefined || s.timeMap === undefined ? s.clipInfo?.duration : programLength(s.timeMap)));
  const source = useSourceStore((s) => s.status);
  const resumable = useSourceStore((s) => s.resumable !== null);
  const rows = useShortsStore((s) => s.rows);
  const step = useIntakeStore((s) => s.step);
  const picture = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  const card = homeCard({ clip, clipMs, source, resumable, rows });
  const poster = usePosterFile(card?.posterPath);
  // Kept work is read a moment after the start: until then its place stays free, and no sample jumps in and out.
  const [kept, setKept] = useState(true);
  useEffect(() => {
    let live = true;
    void workIsKept().then((is) => { if (live) setKept(is); });
    return () => { live = false; };
  }, [source, clip]);

  if (step === "opening" || step === "sign_in" || step === "no_captions" || step === "long") {
    return <><h2 className={styles.head}>{words.yours}</h2><Opening picture={picture} /></>;
  }
  if (card !== null) {
    return (
      <>
        <h2 className={styles.head}>{words.yours}</h2>
        <Card testId="home-card" picture={card.to === "clip" ? picture : poster} title={card.title} line={card.line} working={card.working}>
          <Button size="sm" onClick={() => { onContinue(card.to); }} data-testid="home-continue">{words.continue}</Button>
        </Card>
      </>
    );
  }
  if (kept) {
    return <div className={styles.quiet} aria-hidden="true" />;
  }
  return (
    <>
      <h2 className={styles.head}>{words.sampleHead}</h2>
      <div className={styles.card} data-testid="home-sample">
        <SampleVideo className={styles.sample} />
        <div className={styles.about}>
          <h3 className={styles.name}>{words.sampleTitle}</h3>
          <p className={styles.line}>{words.sampleBody}</p>
          <Button size="sm" onClick={() => { void takeSample(); }} data-testid="try-sample">{words.sample}</Button>
        </div>
      </div>
    </>
  );
}

export function PhoneHome({ onAccount, onContinue }: { onAccount: () => void; onContinue: (to: "clip" | "long") => void }) {
  const clip = useClipStore((s) => s.status);
  useEffect(() => {
    if (clip === "idle") void homeShown();
  }, [clip]);
  // The account's screen is a file of its own: fetched when Home has settled, so that the first tap finds it there.
  useEffect(() => {
    const timer = window.setTimeout(() => { void import("./PhoneAccount").catch(() => undefined); }, AHEAD_MS);
    return () => { window.clearTimeout(timer); };
  }, []);
  return (
    <main className={styles.home} data-testid="phone-home">
      <header className={styles.bar}>
        <h1 className={styles.title}>{words.title}</h1>
        <button type="button" className={styles.person} aria-label={words.account} onClick={onAccount} data-testid="home-account"><PersonIcon /></button>
      </header>
      <WaysIn />
      <TheCard onContinue={onContinue} />
      {FEATURES.shorts_control ? <div className={styles.meter}><MeterLine /></div> : null}
    </main>
  );
}
