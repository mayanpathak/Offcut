// `/app/long` (v6.1implementation §10.1, D-422): "Make shorts from a long
// video". What the page shows is where the source is: the drop zone (with
// "Continue your video" when a reload left one), the gate, the work, a
// refusal, a failure, or the transcript. A file of at most 90 s goes to `/app`.
// V6.4 (D-582, D-600, DECLARED CHANGE): with `director` on, the Director's
// stages and, when no short could be made, `shorts.empty`; the list itself
// replaces the transcript screen in P264.

import { useEffect, useState } from "react";
import { lazy, Suspense } from "react"; // Link release (docs/link D-783): the box is fetched only with its flag on
import { useLocation, useNavigate } from "react-router";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { longErrors, longPageDuration, longStorageLowTitle } from "../../copy/long";
import { audioQuotaCard } from "../../copy/meter"; // V6.9 (D-917)
import { shortsCopy } from "../../copy/shorts";
import { useShortsStore } from "../../state/shorts-store";
import { useAuthStore } from "../../state/auth-store";
import { useSourceStore } from "../../state/source-store";
import { continueSource, resumeSource } from "../../usecases/continue-source";
import { dropSource, recheckGate, takeHandOff } from "../../usecases/import-source";
import { cancelSource } from "../../usecases/run-source-pipeline";
import { DropZone } from "../components/DropZone";
import { SignInDialog } from "../components/SignInDialog";
import { SourceGate } from "../components/SourceGate";
import { FirstRunNote } from "../components/FirstRunNote";
import { SourceProgress } from "../components/SourceProgress";
import { ShortsPage } from "./ShortsPage";
import { SourceTranscript } from "../components/SourceTranscript";
import { AlertTriangle } from "../icons";
import { LongLayout } from "../layout/LongLayout";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import { phoneState } from "../../state/phone-store"; // App (P503)
import { PhoneBoundary } from "../phone/PhoneBoundary"; // App (P503)
import styles from "../styles/components.module.css";
import long from "../styles/long.module.css";

// Link release (docs/link D-783, D-790): a chunk of its own, which no build without the flag asks for.
const LinkBox = FEATURES.link_source ? lazy(() => import("../components/LinkBox").then((file) => ({ default: file.LinkBox }))) : null;
const LinkResume = FEATURES.link_source ? lazy(() => import("../components/LinkResume").then((file) => ({ default: file.LinkResume }))) : null;

// V6.8 (P397, D-856): the box of the person's own clips, a chunk of its own, which no build without the flag asks for.
const AssetBox = FEATURES.layers ? lazy(() => import("../components/AssetBox").then((file) => ({ default: file.AssetBox }))) : null;

// App (docs/app D-990): a phone's own frame, a chunk no build without the flag asks for and no computer fetches.
const PhoneLongPage = FEATURES.phone ? lazy(() => import("../phone/PhoneLongPage").then((file) => ({ default: file.PhoneLongPage }))) : null;

type Card = { title: string; body: string; action: string };

function errorCard(code: string): Card | undefined {
  if (code === "E_SOURCE_READ" || code === "E_SOURCE_AUDIO") {
    return longErrors[code];
  }
  // V6.4 (D-593, P259): the copying stage's disk check, in V6.1's gate words.
  if (code === "B_STORAGE_LOW") {
    return { title: longStorageLowTitle, body: messages.blockers.B_STORAGE_LOW, action: "" };
  }
  const errors: Partial<Record<string, Card>> = messages.errors;
  const rejections: Partial<Record<string, Card>> = messages.rejections;
  return errors[code] ?? rejections[code];
}

/** A refusal or a failure: its words and what to do; Continue where a failure allows it. */
function Problem({ card, code, retry }: { card: Card | undefined; code: string; retry: boolean }) {
  return (
    <section className={styles.card} role="alert" data-testid="source-problem" data-code={code}>
      <span className={styles.cardIconWarn}>
        <AlertTriangle />
      </span>
      {card === undefined ? null : (
        <>
          <h2 className={styles.cardTitle}>{card.title}</h2>
          {/* A body that only repeats the title, with its full stop, is not said twice. */}
          {card.body.replace(/\.$/, "") === card.title ? null : <p className={styles.cardText}>{card.body}</p>}
          {card.action === "" ? null : <p className={styles.cardHint}>{card.action}</p>}
        </>
      )}
      <div className={styles.cardActions}>
        {retry ? (
          <Button
            variant="primary"
            onClick={() => {
              void continueSource();
            }}
          >
            {messages.long.continue}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          onClick={() => {
            void cancelSource().finally(() => {
              useSourceStore.getState().clear();
            });
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}

/** V6.4 (D-582): the Director's working stages, as one line; Start over cancels the source. (P263) The list replaces it from copying on. */
function DirectorWork({ status, done, total }: { status: "directing" | "copying_parts" | "preparing_shorts"; done: number; total: number }) {
  const stage = messages.long.stage;
  const line = status === "directing" ? stage.directing : status === "copying_parts" ? stage.copying : stage.preparing(done, total);
  return (
    <section className={styles.card} data-testid="source-directing" data-status={status}>
      <p className={styles.cardText} role="status">
        <Spinner /> {line}
      </p>
      <FirstRunNote />
      {/* P263 (PS L3, A-35): until preparing ends. */}
      <p className={long.hint}>{messages.long.keepOpen}</p>
      <div className={styles.cardActions}>
        <Button
          variant="secondary"
          onClick={() => {
            void cancelSource().finally(() => {
              useSourceStore.getState().clear();
            });
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}

/** V6.4 (P258): no short could be made from the video. */
function NoShorts() {
  return (
    <section className={styles.card} data-testid="shorts-empty">
      <p className={styles.cardText}>{shortsCopy.empty}</p>
      <div className={styles.cardActions}>
        <Button
          variant="secondary"
          onClick={() => {
            useSourceStore.getState().clear();
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}

function announcement(status: string, paused: string | undefined): string {
  if (status === "extracting_audio") {
    return messages.long.stage.audio;
  }
  if (status === "paused" && paused !== undefined) {
    return paused;
  }
  if (status === "transcribed") {
    return messages.long.done.title;
  }
  if (status === "directing") {
    return messages.long.stage.directing;
  }
  if (status === "copying_parts") {
    return messages.long.stage.copying;
  }
  if (status === "shorts_ready") {
    return shortsCopy.title;
  }
  return "";
}

/** Whether the clip page's "Make shorts from it" led here (its navigation state). */
function handedOver(state: unknown): boolean {
  return typeof state === "object" && state !== null && "handOver" in state && state.handOver === true;
}

export function LongPage({ appPath, accountPath }: { appPath: string; accountPath: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const status = useSourceStore((state) => state.status);
  const rejected = useSourceStore((state) => state.rejected);
  const failure = useSourceStore((state) => state.failure);
  const resumable = useSourceStore((state) => state.resumable);
  const paused = useSourceStore((state) => state.paused);
  const signedIn = useAuthStore((state) => state.status === "signed_in");
  const shortRows = useShortsStore((state) => state.rows);
  const [signingIn, setSigningIn] = useState(false);

  const take = (file: File): void => {
    void dropSource(file).then((outcome) => {
      if (outcome === "handed_over") {
        void navigate(appPath);
      }
    });
  };

  // A file handed over by the clip page's "Make shorts from it" (D-421), taken
  // only when that button brought the person here: a file left by a refusal
  // the person dismissed is let go, never started on.
  useEffect(() => {
    const file = takeHandOff("long");
    if (file !== undefined && handedOver(location.state)) {
      take(file);
    }
    // Once, on arrival.
  }, []);

  // A cancelled source leaves the drop zone.
  useEffect(() => {
    if (status === "cancelled") {
      useSourceStore.getState().clear();
    }
  }, [status]);

  // A sign-in that completes while the gate waits for it lets the gate ask
  // again: only from `signed_out`, whose answer is never `signed_out` again
  // once signed in, so asking cannot repeat itself.
  const waitsForSignIn = useSourceStore((state) => state.status === "gated" && state.gate?.reason === "signed_out");
  useEffect(() => {
    if (signedIn && waitsForSignIn) {
      void recheckGate();
    }
  }, [signedIn, waitsForSignIn]);

  if (PhoneLongPage !== null && phoneState().phone) {
    return <PhoneBoundary><Suspense fallback={null}><PhoneLongPage appPath={appPath} /></Suspense></PhoneBoundary>;
  }

  let content;
  if (status === "gated" || status === "probing") {
    content = <SourceGate onSignIn={() => setSigningIn(true)} />;
  } else if (status === "rejected" && rejected !== null) {
    content = <Problem card={rejected === "REJECT_DURATION" ? longPageDuration : errorCard(rejected)} code={rejected} retry={false} />;
  } else if (status === "failed" && failure?.code === "AUDIO_QUOTA") {
    // V6.9 (D-917): "Start over" only, also with the flag off.
    content = <Problem card={audioQuotaCard} code={failure.code} retry={false} />;
  } else if (status === "failed") {
    const code = failure?.code ?? "E_INTERNAL";
    content = <Problem card={errorCard(code)} code={code} retry={code !== "REJECT_NO_SPEECH"} />;
  } else if (status === "extracting_audio" || status === "transcribing" || status === "paused" || status === "awaiting_file") {
    content = <SourceProgress onSignIn={() => setSigningIn(true)} />;
  } else if (status === "transcribed") {
    content = <SourceTranscript />;
  } else if (status === "directing") {
    const ready = shortRows.filter((row) => row.state === "ready").length;
    content = <DirectorWork status={status} done={ready} total={shortRows.length} />;
  } else if (status === "copying_parts" || status === "preparing_shorts") {
    // P263 (§1.3 steps 3-5): the list as it comes, with the stage's line.
    content = <ShortsPage appPath={appPath} />;
  } else if (status === "shorts_ready") {
    // P263: the list replaces the transcript; with no short, the empty line.
    // V6.9 (P441, D-939): with the control on, a ready list with no short is the list page with its note and its buttons.
    content = shortRows.length === 0 && !FEATURES.shorts_control ? <NoShorts /> : <ShortsPage appPath={appPath} />;
  } else {
    content = (
      <>
        {resumable === null ? null : (
          <div className={long.resume}>
            <Button
              variant="primary"
              onClick={() => {
                void resumeSource();
              }}
              data-testid="source-resume"
            >
              {messages.long.continueVideo}
            </Button>
          </div>
        )}
        <div className={long.stageSlot}>
          <DropZone variant="stage" kind="long" onFile={take} />
        </div>
        {LinkBox === null ? null : (
          <Suspense fallback={null}>
            <LinkBox onSignIn={() => setSigningIn(true)} onClip={() => void navigate(appPath)} />
          </Suspense>
        )}
        {AssetBox === null ? null : (
          <Suspense fallback={null}>
            <AssetBox />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <LongLayout accountPath={accountPath} announcement={announcement(status, paused === null ? undefined : messages.long.paused[paused.reason])}>
      {LinkResume === null ? null : <Suspense fallback={null}><LinkResume /></Suspense>}
      {content}
      {signingIn ? (
        <SignInDialog
          onClose={() => {
            setSigningIn(false);
          }}
        />
      ) : null}
    </LongLayout>
  );
}
