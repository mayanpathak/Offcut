// What the link box turns into while a link is worked on (docs/link section 10): the helper's five cards, the
// video's details with Start, and the download. The title and the channel are drawn as text only: in no
// attribute, so in nothing that a log or a tool reads.

import { type ReactNode, useEffect, useRef, useState } from "react";

import { HELPER_START_LINK } from "../../config/helper-hosts";
import { lengthText, linkCopy, linkFailures } from "../../copy/link";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import { forSource } from "../../state/blockers";
import { useCapabilityStore } from "../../state/capability-store";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { type LinkFailure, type LinkHeight, type LinkProgress, useLinkStore } from "../../state/link-store";
import { cancelLink, retryLink, startLink, updateHelper, waitForHelper } from "../../usecases/import-link";
import { findSetup } from "../../usecases/link-page";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import components from "../styles/components.module.css";
import styles from "../styles/link.module.css";
import primitives from "../styles/primitives.module.css";

/** How long the page looks for a helper that is being downloaded and set up. */
const SETUP_WAIT_MS = 30 * 60_000;

/** A card takes the focus when it replaces another, so that a person on the keyboard is where the page is. */
function Card({ id, title, children }: { id: string; title?: string; children: ReactNode }) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    card.current?.focus();
  }, []);
  return (
    <section ref={card} className={styles.box} tabIndex={-1} data-testid={id}>
      {title === undefined ? null : <h2 className={styles.title}>{title}</h2>}
      {children}
    </section>
  );
}

function Cancel() {
  return (
    <Button variant="secondary" onClick={() => void cancelLink()} data-testid="link-cancel">
      {linkCopy.details.cancel}
    </Button>
  );
}

// --- The helper's cards --------------------------------------------------------------

type Setup = Awaited<ReturnType<typeof findSetup>>;

/** D-786, D-787: the steps, with the address from the helper's own list; the page goes on looking meanwhile. */
function GetCard({ onBlocked, onMissing }: { onBlocked: () => void; onMissing: () => void }) {
  const copy = linkCopy.cards.get;
  const [setup, setSetup] = useState<Setup | "reading">("reading");
  useEffect(() => {
    const stop = new AbortController();
    void findSetup(stop.signal).then((found) => {
      if (!stop.signal.aborted) {
        setSetup(found);
      }
    });
    void waitForHelper(SETUP_WAIT_MS).then((outcome) => {
      if (outcome === "missing") {
        onMissing();
      }
    });
    return () => stop.abort();
    // Once, for as long as the card is there.
  }, []);
  return (
    <Card key="get" id="link-card-get" title={copy.title}>
      {setup === null ? (
        <p className={styles.problem} role="alert">
          {copy.unavailable}
        </p>
      ) : (
        <ol className={styles.steps}>
          {copy.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      <p className={styles.hint} role="status">
        <Spinner size="sm" /> {copy.waiting}
      </p>
      <div className={styles.actions}>
        {setup === null || setup === "reading" ? null : (
          <a className={[primitives.button, primitives.primary, primitives.md, styles.download].join(" ")} href={setup.url} data-testid="link-setup">
            {copy.download(setup.bytes)}
          </a>
        )}
        <Cancel />
        <Button variant="ghost" onClick={onBlocked} data-testid="link-blocked">
          {copy.blocked}
        </Button>
      </div>
    </Card>
  );
}

const openHelper = (): void => window.location.assign(HELPER_START_LINK);

/** No helper answered: open it, get it, or what to do where Windows blocks it (D-786, D-789). */
export function AbsentCards({ open = openHelper }: { open?: () => void }) {
  const [card, setCard] = useState<"open" | "get" | "blocked">("open");
  const [waiting, setWaiting] = useState(false);
  if (card === "get") {
    return (
      <GetCard
        onBlocked={() => setCard("blocked")}
        onMissing={() => {
          setCard("open");
          setWaiting(false);
        }}
      />
    );
  }
  if (card === "blocked") {
    const copy = linkCopy.cards.blocked;
    return (
      <Card key="blocked" id="link-card-blocked" title={copy.title}>
        <p className={styles.text}>{copy.text}</p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => setCard("get")} data-testid="link-back">
            {copy.back}
          </Button>
        </div>
      </Card>
    );
  }
  const copy = linkCopy.cards.open;
  const start = (): void => {
    // Inside the click, as the browser asks of a link to a program.
    open();
    setWaiting(true);
    void waitForHelper().then((outcome) => {
      if (outcome === "missing") {
        setCard("get");
      }
    });
  };
  return (
    <Card key="open" id="link-card-open" title={copy.title}>
      <p className={styles.text}>{copy.text}</p>
      <p className={styles.hint} role="status">
        {waiting ? (
          <>
            <Spinner size="sm" /> {copy.waiting}
          </>
        ) : null}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" onClick={start} data-testid="link-open-helper">
          {copy.open}
        </Button>
        <Button variant="secondary" onClick={() => setCard("get")} data-testid="link-get-helper">
          {copy.missing}
        </Button>
        <Cancel />
      </div>
    </Card>
  );
}

/** D-788. */
export function AllowCard() {
  const copy = linkCopy.cards.allow;
  return (
    <Card id="link-card-allow" title={copy.title}>
      <p className={styles.text}>{copy.text}</p>
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => void retryLink()} data-testid="link-retry">
          {copy.retry}
        </Button>
        <Cancel />
      </div>
    </Card>
  );
}

/** D-785: the update starts by itself, once; after it the same link goes on. */
export function UpdateCard({ failure }: { failure: LinkFailure | null }) {
  const copy = linkCopy.cards.update;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void updateHelper().then((outcome) => setFailed(outcome === "failed"));
  }, []);
  return (
    <Card id="link-card-update" title={copy.title}>
      {failure === null ? null : <p className={styles.text}>{linkFailures[failure.code](failure.detail)}</p>}
      <p className={failed ? styles.problem : styles.text} role="status">
        {failed ? (
          copy.failed
        ) : (
          <>
            <Spinner size="sm" /> {copy.text}
          </>
        )}
      </p>
      <div className={styles.actions}>
        {failed ? (
          <Button variant="primary" onClick={() => void retryLink()} data-testid="link-retry">
            {copy.retry}
          </Button>
        ) : null}
        <Cancel />
      </div>
    </Card>
  );
}

// --- The video -----------------------------------------------------------------------

/** Why Start does not go on yet (D-795), in the gate's words. */
function CheckLine({ smaller, onSignIn }: { smaller: boolean; onSignIn: () => void }) {
  const check = useLinkStore((state) => state.check);
  const gate = messages.long.gate;
  if (check === null) {
    return null;
  }
  if (check.reason === "checking") {
    return (
      <p className={styles.hint} role="status" data-testid="link-check" data-reason={check.reason}>
        <Spinner size="sm" /> {gate.checking}
      </p>
    );
  }
  const text = { signed_out: gate.signedOut, unavailable: gate.unavailable, storage_low: linkCopy.details.noRoom(check.neededBytes ?? 0, smaller) }[check.reason];
  return (
    <>
      <p className={styles.problem} role="alert" data-testid="link-check" data-reason={check.reason}>
        {text}
      </p>
      {check.reason === "signed_out" ? (
        <div className={styles.actions}>
          <Button variant="primary" onClick={onSignIn} data-testid="link-sign-in">
            {gate.signIn}
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function DetailsCard({ onSignIn, onClip }: { onSignIn: () => void; onClip: () => void }) {
  const copy = linkCopy.details;
  const link = useLinkStore();
  const { details, thumbnail, freeBytes, check, replaces, height } = link;
  // Read so that the card is drawn again when what `forSource()` asks about changes.
  useCapabilityStore((state) => state.status);
  useClipStore((state) => state.status);
  useExportStore((state) => state.status);
  const blocker = forSource();
  const chosen = details?.heights.find((size) => size.height === height) ?? details?.heights[0];
  if (details === null || chosen === undefined) {
    return null;
  }
  const choose = (next: LinkHeight): void => {
    link.chooseHeight(next);
    // The room was counted for the other size.
    if (check?.reason === "storage_low") {
      link.patch({ check: null });
    }
  };
  const start = (): void => {
    void startLink(chosen.height).then((outcome) => {
      if (outcome === "clip") {
        onClip();
      }
    });
  };
  const words: Partial<Record<string, string>> = messages.blockers;
  return (
    <Card id="link-details">
      <div className={styles.video}>
        {/* P609: its room is kept until it is there, so that Start does not move under the pointer. */}
        {thumbnail === null ? <span className={styles.picture} aria-hidden="true" /> : <img className={styles.picture} src={thumbnail} alt="" />}
        <div>
          <h2 className={styles.title} data-testid="link-title">
            {details.title}
          </h2>
          <p className={styles.hint}>
            {details.channel} · {lengthText(details.durationMs)}
          </p>
        </div>
      </div>
      {details.trimmed ? (
        <p className={styles.text} data-testid="link-trim">
          {copy.trim(details.durationMs, details.limitMs)}
        </p>
      ) : null}
      <fieldset className={styles.sizes}>
        <legend>{copy.quality}</legend>
        {details.heights.map((size) => (
          <label key={size.height} className={styles.size}>
            <input
              type="radio"
              name="link-height"
              value={size.height}
              checked={size.height === chosen.height}
              onChange={() => choose(size.height)}
              data-testid={`link-height-${String(size.height)}`}
            />
            <span>
              {copy.heights[size.height].name} · {copy.size(size.bytes)}
            </span>
            <span className={styles.hint}>{copy.heights[size.height].note}</span>
          </label>
        ))}
      </fieldset>
      {freeBytes === null ? null : <p className={styles.hint}>{copy.free(freeBytes)}</p>}
      {replaces === null ? null : (
        <p className={styles.text} data-testid="link-replaces">
          {shortsCopy.replace(replaces.count, replaces.since)}
        </p>
      )}
      <CheckLine smaller={chosen.height === 1080 && details.heights.length > 1} onSignIn={onSignIn} />
      {blocker === null ? null : (
        <p className={styles.problem} role="status">
          {words[blocker] ?? ""}
        </p>
      )}
      <div className={styles.actions}>
        {check?.reason === "storage_low" ? (
          <Button variant="secondary" onClick={start} data-testid="link-check-again">
            {linkCopy.failure.retry}
          </Button>
        ) : null}
        <Button variant="primary" disabled={check !== null || blocker !== null} onClick={start} data-testid="link-start">
          {copy.start}
        </Button>
        <Cancel />
      </div>
    </Card>
  );
}

const percentOf = ({ done, total }: LinkProgress): number => (total <= 0 ? 0 : Math.min(100, Math.floor((done / total) * 100)));

function Meter({ percent, label }: { percent: number; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bar.current?.style.setProperty("--progress", `${String(percent)}%`);
  }, [percent]);
  return (
    <div className={components.meter} role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div ref={bar} className={components.meterBar} />
    </div>
  );
}

/** The download, the copy into the browser's storage, and the hand-over. Only the stage's name is spoken; the numbers are not. */
export function WorkCard({ status }: { status: "downloading" | "storing" | "handing" }) {
  const copy = linkCopy.downloading;
  const title = useLinkStore((state) => state.details?.title);
  const progress = useLinkStore((state) => state.progress);
  const stage = { downloading: copy.title, storing: linkCopy.storing, handing: linkCopy.handing }[status];
  const percent = progress === null ? 0 : percentOf(progress);
  const figures = [copy.percent(percent)];
  if (status === "downloading" && progress !== null && progress.speedBps > 0) {
    figures.push(copy.speed(progress.speedBps));
    if (progress.etaMs !== null) {
      figures.push(copy.left(progress.etaMs));
    }
  }
  return (
    <Card id="link-work">
      <p className={styles.text} role="status" data-testid="link-stage" data-stage={status}>
        {status === "handing" ? <Spinner size="sm" /> : null} {stage}
      </p>
      <p className={styles.hint}>{title}</p>
      {status === "handing" ? null : (
        <>
          <Meter percent={percent} label={stage} />
          <p className={styles.figures} data-testid="link-figures">
            {figures.join(" · ")}
          </p>
        </>
      )}
      <div className={styles.actions}>
        <Cancel />
      </div>
    </Card>
  );
}
