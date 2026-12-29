// App (docs/app §8.6, D-1038, D-1070; P503): `/app/long` on a phone: a long video from its gate to its list. The screens are
// the website's own, on the page's ground under the phone's bar (`PhoneChrome`). Copied, because they are private to
// `LongPage.tsx`: the page's problem cards, the choosing of the shorts, no shorts, and what is said of each stage. There is no
// place here to choose a video: that is Home's, and a page with nothing to show leads there.

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { FEATURES } from "../../config/features";
import { longErrors, longPageDuration, longStorageLowTitle } from "../../copy/long";
import { messages } from "../../copy/messages";
import { audioQuotaCard } from "../../copy/meter";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { holdAwake } from "../../platform/wake-lock";
import { useAuthStore } from "../../state/auth-store";
import type { SourceStatus } from "../../state/machines/source-machine";
import { useIntakeStore } from "../../state/phone-intake-store";
import { type ListedShort, useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { continueSource, restoreSource, resumeSource } from "../../usecases/continue-source";
import { longLeft } from "../../usecases/phone-intake";
import { isOneVideo } from "../../usecases/one-video";
import { cancelSource } from "../../usecases/run-source-pipeline";
import { FirstRunNote } from "../components/FirstRunNote";
import { SourceProgress } from "../components/SourceProgress";
import { SourceTranscript } from "../components/SourceTranscript";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import shared from "../styles/components.module.css";
import long from "../styles/long.module.css";
import styles from "./long-video.module.css";
import { cameFromOurs } from "./PhoneChrome";
import { PhoneGate } from "./PhoneChoice";
import { PhoneOneVideo } from "./PhoneOneVideo";
import { PhoneSays } from "./PhoneSays";
import { PhoneShorts } from "./PhoneShorts";
import { PhoneSignIn } from "./PhoneSignIn";
import { PictureIcon } from "./phone-icons";

type Card = { title: string; body: string; action: string };

/** `errorCard()` of `LongPage.tsx`. */
function errorCard(code: string): Card | undefined {
  if (code === "E_SOURCE_READ" || code === "E_SOURCE_AUDIO") {
    return longErrors[code];
  }
  if (code === "B_STORAGE_LOW") {
    return { title: longStorageLowTitle, body: messages.blockers.B_STORAGE_LOW, action: "" };
  }
  const errors: Partial<Record<string, Card>> = messages.errors;
  const rejections: Partial<Record<string, Card>> = messages.rejections;
  return errors[code] ?? rejections[code];
}

function startOver(): void {
  void cancelSource().finally(() => { useSourceStore.getState().clear(); });
}

/** A refusal or a failure: its words, Continue where that can help, and the way out. */
function Problem({ card, code, retry }: { card: Card | undefined; code: string; retry: boolean }) {
  return (
    <section role="alert" data-testid="source-problem" data-code={code}>
      {card === undefined ? null : (
        <>
          <h2 className={shared.cardTitle}>{card.title}</h2>
          {card.body.replace(/\.$/, "") === card.title ? null : <p className={shared.cardText}>{card.body}</p>}
          {card.action === "" ? null : <p className={shared.cardHint}>{card.action}</p>}
        </>
      )}
      <div className={shared.cardActions}>
        {retry ? <Button variant="primary" onClick={() => { void continueSource(); }} data-testid="source-again">{messages.long.continue}</Button> : null}
        <Button variant={retry ? "secondary" : "primary"} onClick={startOver} data-testid="source-over">{messages.editor.startOver}</Button>
      </div>
    </section>
  );
}

/** While the AI chooses. From the copying on, the list stands here. */
function Directing() {
  return (
    <section data-testid="source-directing" data-status="directing">
      <p className={shared.cardText} role="status"><Spinner /> {messages.long.stage.directing}</p>
      <FirstRunNote />
      <p className={long.hint}>{messages.long.keepOpen}</p>
      <div className={shared.cardActions}><Button onClick={startOver} data-testid="source-over">{messages.editor.startOver}</Button></div>
    </section>
  );
}

function NoShorts() {
  return (
    <section data-testid="shorts-empty">
      <p className={shared.cardText}>{shortsCopy.empty}</p>
      <div className={shared.cardActions}><Button variant="primary" onClick={() => { useSourceStore.getState().clear(); }} data-testid="source-over">{messages.editor.startOver}</Button></div>
    </section>
  );
}

/** A page that was closed over a long video's sound or captions: it goes on when it is asked to. */
function Waiting() {
  return (
    <section data-testid="source-waiting">
      <div className={shared.cardActions}><Button variant="primary" onClick={() => { void resumeSource(); }} data-testid="source-resume">{messages.long.continueVideo}</Button></div>
    </section>
  );
}

/** `announcement()` of `LongPage.tsx`. One video is ready when its row is (P525): copied is not ready, and one that failed says so in its own alert. */
function announcement(status: SourceStatus, paused: string | undefined, one: boolean, row: ListedShort["state"] | undefined): string {
  const { stage, done } = messages.long;
  const { making, ready } = phoneWords.oneVideo;
  const said: Partial<Record<SourceStatus, string | undefined>> = {
    extracting_audio: stage.audio,
    paused,
    transcribed: done.title,
    directing: one ? making : stage.directing,
    copying_parts: one ? making : stage.copying,
    shorts_ready: one ? { ready, failed: "" }[String(row)] ?? making : shortsCopy.title,
  };
  return said[status] ?? "";
}

/** The video itself, as it was chosen, and how long it is. The list has pictures of its own. */
function Video() {
  const url = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  const info = useSourceStore((s) => s.info);
  return (
    <div className={styles.video}>
      <span className={styles.picture}>{url === undefined ? <PictureIcon /> : <img src={url} alt="" />}</span>
      {info === null ? null : <span className={styles.length}>{messages.preview.clock(info.duration)}</span>}
    </div>
  );
}

const beingMade = (row: ListedShort): boolean => row.state === "copied" || row.state === "preparing";

/** D-1038: the job keeps the screen awake itself; what the finished list still does (more shorts, one made again) is kept awake here. */
function useAwakeForMore(): void {
  const more = useShortsStore((s) => s.later === true || (s.queue === "running" && s.rows.some(beingMade)));
  const listed = useSourceStore((s) => s.status === "shorts_ready");
  const works = more && listed;
  useEffect(() => {
    if (!works) return undefined;
    const awake = holdAwake(() => undefined);
    return () => { awake.release(); };
  }, [works]);
}

/** Nothing is here: the page was opened without a video, or its video was let go of. */
function useHomeWhenEmpty(empty: boolean, appPath: string): void {
  const navigate = useNavigate();
  const had = useRef(false);
  const goHome = useCallback(() => {
    // Home is the entry before this one, unless the page was opened by its address.
    if (cameFromOurs()) void navigate(-1);
    else void navigate(appPath, { replace: true });
  }, [navigate, appPath]);
  useEffect(() => {
    if (!empty) {
      had.current = true;
      return undefined;
    }
    if (had.current) {
      longLeft();
      goHome();
      return undefined;
    }
    // A page that was loaded again reads its video from the phone first.
    let live = true;
    void restoreSource().finally(() => {
      const { status, resumable, sourceId } = useSourceStore.getState();
      if (live && status === "idle" && resumable === null && sourceId === null) goHome();
    });
    return () => { live = false; };
  }, [empty, goHome]);
}

export function PhoneLongPage({ appPath }: { appPath: string }) {
  const status = useSourceStore((s) => s.status);
  const rejected = useSourceStore((s) => s.rejected);
  const failure = useSourceStore((s) => s.failure);
  const paused = useSourceStore((s) => s.paused);
  const resumable = useSourceStore((s) => s.resumable !== null);
  const known = useSourceStore((s) => s.sourceId !== null);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  const noShort = useShortsStore((s) => s.rows.length === 0);
  const rows = useShortsStore((s) => s.rows);
  const one = useSourceStore((s) => isOneVideo(s.sourceId, rows));
  const [signingIn, setSigningIn] = useState(false);
  const signIn = (): void => { setSigningIn(true); };

  useAwakeForMore();
  // `resumeSource()` lets go of `resumable` a moment before the stage is set: the video is known by its id then.
  useHomeWhenEmpty(status === "idle" && !resumable && !known, appPath);
  // "Continue" was tapped on Home: the video goes on, and is not asked about a second time.
  useEffect(() => { void resumeSource(); }, []);

  let content;
  let listed = false;
  switch (status) {
    case "probing":
    case "gated":
      content = <PhoneGate onSignIn={signIn} />;
      break;
    case "extracting_audio":
    case "transcribing":
    case "paused":
    case "awaiting_file":
      content = <SourceProgress onSignIn={signIn} />;
      break;
    case "transcribed":
      content = <SourceTranscript />;
      break;
    case "directing":
      content = one ? <PhoneOneVideo appPath={appPath} onOver={startOver} /> : <Directing />;
      break;
    case "copying_parts":
    case "preparing_shorts":
    case "shorts_ready":
      if (one) {
        content = <PhoneOneVideo appPath={appPath} onOver={startOver} />;
        break;
      }
      listed = status !== "shorts_ready" || !noShort || FEATURES.shorts_control;
      content = listed ? <PhoneShorts appPath={appPath} /> : <NoShorts />;
      break;
    case "rejected":
      content = <Problem card={rejected === "REJECT_DURATION" ? longPageDuration : errorCard(rejected ?? "E_INTERNAL")} code={rejected ?? "E_INTERNAL"} retry={false} />;
      break;
    case "failed": {
      const code = failure?.code ?? "E_INTERNAL";
      // The month's sound is used up: going on would be refused again.
      const over = code === "AUDIO_QUOTA";
      content = <Problem card={over ? audioQuotaCard : errorCard(code)} code={code} retry={!over && code !== "REJECT_NO_SPEECH"} />;
      break;
    }
    case "idle":
    case "cancelled":
      content = resumable ? <Waiting /> : null;
      break;
  }

  return (
    <main className={styles.page} data-theme="dark" data-phone-long="" data-one-video={one ? "" : undefined} data-testid="phone-long" data-status={status} aria-label={one ? phoneWords.home.opened : phoneWords.home.longTitle}>
      {listed || content === null ? null : <Video />}
      {content}
      <p className={styles.unseen} aria-live="polite">{announcement(status, paused === null ? undefined : messages.long.paused[paused.reason], one, rows[0]?.state)}</p>
      <PhoneSays view="empty" />
      <PhoneSignIn open={signingIn && !signedIn} onClose={() => { setSigningIn(false); }} />
    </main>
  );
}
