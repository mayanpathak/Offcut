// "Or paste a YouTube link", under the long page's drop zone (docs/link D-790, D-791, section 10): the box, and in
// its place the card of what the link is at. Loaded only with `link_source` on. The pasted text stays in this
// field and goes to the use-case; the browser is told not to remember it and not to check its spelling, which can
// send a field's text away.

import { useEffect, useId, useState } from "react";

import { FEATURES } from "../../config/features";
import { linkCopy, linkFailures } from "../../copy/link";
import { SOURCE_LIMITS } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { useLinkStore } from "../../state/link-store";
import { cancelLink, linkLimitMs, pasteLink, retryLink } from "../../usecases/import-link";
import { canRetry, linksWorkHere } from "../../usecases/link-page";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/link.module.css";
import { AbsentCards, AllowCard, DetailsCard, UpdateCard, WorkCard } from "./LinkCards";
import { WishCardSlot } from "./WishCardSlot";

export type LinkBoxProps = {
  onSignIn: () => void;
  /** The video was short and went to the clip page (D-421). */
  onClip: () => void;
  /** Whether links work on this computer: Windows only, for now. */
  works?: boolean;
};

export function LinkBox({ onSignIn, onClip, works = linksWorkHere() }: LinkBoxProps) {
  const id = useId();
  const [text, setText] = useState("");
  const status = useLinkStore((state) => state.status);
  const failure = useLinkStore((state) => state.failure);
  const check = useLinkStore((state) => state.check);
  const signedIn = useAuthStore((state) => state.status === "signed_in");
  // A dropped file's limit until the server says that it takes more (D-809).
  const [limitMs, setLimitMs] = useState<number>(SOURCE_LIMITS.MAX_SOURCE_DURATION);
  useEffect(() => {
    let here = true;
    void linkLimitMs().then((limit) => {
      if (here) {
        setLimitMs(limit);
      }
    });
    return () => {
      here = false;
    };
  }, []);

  // After a sign-in, Start is there again.
  useEffect(() => {
    if (signedIn && check?.reason === "signed_out") {
      useLinkStore.getState().patch({ check: null });
    }
  }, [signedIn, check]);

  // V6.9 (D-937): a link that ends without a source (it failed, was cancelled or was reset), and a new link, have no
  // waiting wish: the next video never takes another one's.
  useEffect(() => {
    if (FEATURES.shorts_control && (status === "idle" || status === "failed" || status === "finding")) {
      void import("../../state/wish-store").then((wish) => wish.clearWaitingWish()).catch(() => undefined);
    }
  }, [status]);

  const again = failure !== null && canRetry(failure.code);
  // A link that cannot work leaves the field, for another one.
  useEffect(() => {
    if (status === "failed" && !again) {
      setText("");
    }
  }, [status, again]);

  // V6.9 (D-923, D-937): while a link's video downloads, the card asks what the person wants; its draft waits in memory.
  if (FEATURES.shorts_control && (status === "downloading" || status === "storing" || status === "handing")) {
    return (
      <>
        <WorkCard status={status} />
        <WishCardSlot place="downloading" />
      </>
    );
  }

  switch (status) {
    case "absent":
      return <AbsentCards />;
    case "denied":
      return <AllowCard />;
    case "outdated":
      return <UpdateCard failure={failure} />;
    case "details":
      return <DetailsCard onSignIn={onSignIn} onClip={onClip} />;
    case "downloading":
    case "storing":
    case "handing":
      return <WorkCard status={status} />;
    case "idle":
    case "finding":
    case "probing":
    case "handed":
    case "failed":
      break;
  }

  const looking = status === "finding" || status === "probing";
  const find = (): void => {
    if (works && !looking) {
      void pasteLink(text);
    }
  };
  return (
    <section className={styles.box} data-testid="link-box" data-status={status}>
      <form
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          find();
        }}
      >
        <div className={styles.row}>
          <label className={styles.label} htmlFor={id}>
            {linkCopy.box.label}
          </label>
          <input
            id={id}
            className={styles.input}
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={linkCopy.box.placeholder}
            aria-describedby={`${id}-help`}
            value={text}
            disabled={!works || looking}
            onChange={(event) => setText(event.target.value)}
            data-testid="link-input"
          />
          <Button variant="secondary" disabled={!works || looking || text.trim() === ""} onClick={find} data-testid="link-find">
            {linkCopy.box.find}
          </Button>
        </div>
      </form>
      {status === "failed" && failure !== null ? (
        <p className={styles.problem} role="alert" data-testid="link-failure" data-code={failure.code}>
          {linkFailures[failure.code](failure.detail)}
        </p>
      ) : null}
      {status === "failed" && again ? (
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => void retryLink()} data-testid="link-retry">
            {linkCopy.failure.retry}
          </Button>
        </div>
      ) : null}
      <p className={styles.hint} role="status" data-testid="link-line">
        {status === "finding" ? (
          <>
            <Spinner size="sm" /> {linkCopy.finding} {linkCopy.findingAllow}
          </>
        ) : null}
        {status === "probing" ? (
          <>
            <Spinner size="sm" /> {linkCopy.probing}
          </>
        ) : null}
      </p>
      {looking ? (
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => void cancelLink()} data-testid="link-cancel">
            {linkCopy.details.cancel}
          </Button>
        </div>
      ) : null}
      <p className={styles.hint} id={`${id}-help`}>
        {works ? linkCopy.box.help(limitMs) : linkCopy.box.windowsOnly}
      </p>
    </section>
  );
}
