// App (docs/app §8.2, §12.2; D-994, D-995, D-1089): signing in on a phone: a sheet with one field, over Home with the chosen
// video's picture. It names no price. The answer comes by mail: the link opens the app, or Chrome beside it, and either
// way the sheet's work is done as soon as the page knows of the session.

import { useEffect, useId, useState } from "react";
import { Link } from "react-router";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { ErrorCode } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { type LinkOutcome, requestMagicLink, stopWaitingForLink } from "../../usecases/request-magic-link";
import { linkIsOut, watchReturn } from "../../usecases/phone-signin-return";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import { ModalSheet } from "./ModalSheet";
import styles from "./phone.module.css";

const words = phoneWords.signIn;

/** What the line under the field says of a link that was not sent. */
export function notSentText(outcome: Extract<LinkOutcome, { ok: false }>): string {
  if (outcome.reason === "invalid_email") {
    return messages.notifyMe.invalidEmail;
  }
  if (outcome.code === "E_API_RATE_LIMITED") {
    return messages.notifyMe.rateLimited(outcome.retryAfterSecs);
  }
  const copy: Partial<Record<ErrorCode, { title: string; action: string }>> = messages.errors;
  const said = copy[outcome.code] ?? messages.errors.E_INTERNAL;
  return `${said.title}. ${said.action}`;
}

type Line = { text: string; wrong: boolean };
const NOTHING: Line = { text: "", wrong: false };

/** Sends one link at a time. */
function useSend(): { busy: boolean; line: Line; send: (email: string) => Promise<void>; quiet: () => void } {
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState(NOTHING);
  const send = async (email: string): Promise<void> => {
    const again = useAuthStore.getState().status === "link_sent";
    setBusy(true);
    setLine(NOTHING);
    const outcome = await requestMagicLink(email, () => { setLine({ text: messages.api.waking, wrong: false }); });
    setBusy(false);
    if (outcome.ok) {
      linkIsOut();
      setLine(again ? { text: words.sentAgain, wrong: false } : NOTHING);
    } else {
      setLine({ text: notSentText(outcome), wrong: true });
    }
  };
  return { busy, line, send, quiet: () => { setLine(NOTHING); } };
}

/** The account has it on its own page (§8.7), under another title. */
export function PhoneSignInForm({ title = words.title }: { title?: string }) {
  const sentTo = useAuthStore((s) => (s.status === "link_sent" ? s.email : null));
  const [email, setEmail] = useState("");
  const { busy, line, send, quiet } = useSend();
  const picture = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  const id = useId();
  useEffect(watchReturn, []);
  const said = <p className={line.wrong ? styles.wrong : styles.said} role="status" data-testid="sign-in-status">{line.text}</p>;
  return (
    <div className={styles.ask}>
      <div className={styles.signHead}>
        {picture === undefined ? null : <img className={styles.signPicture} src={picture} alt="" />}
        <div>
          <h2 className={styles.askTitle}>{sentTo === null ? title : words.sentTitle}</h2>
          <p className={styles.askBody}>{sentTo === null ? words.noPassword : words.sent(sentTo)}</p>
        </div>
      </div>
      {sentTo === null ? (
        <form noValidate onSubmit={(event) => { event.preventDefault(); if (!busy) void send(email); }}>
          <label className={styles.label} htmlFor={id}>{messages.signIn.emailLabel}</label>
          <input
            id={id} className={styles.field} type="email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="send"
            aria-invalid={line.wrong} value={email} onChange={(event) => { setEmail(event.target.value); if (line.wrong) quiet(); }} data-testid="sign-in-email"
          />
          {said}
          <div className={styles.actionsNear}>
            <Button variant="primary" busy={busy} onClick={() => { void send(email); }} data-testid="sign-in-send">{words.send}</Button>
          </div>
          <p className={styles.small}>{words.captions} <Link className={styles.quietLink} to="/legal/privacy">{words.privacy}</Link></p>
        </form>
      ) : (
        <div data-testid="sign-in-sent">
          <p className={styles.small}>{messages.signIn.spamHint}</p>
          {said}
          <div className={styles.actionsNear}>
            <Button busy={busy} onClick={() => { void send(sentTo); }} data-testid="sign-in-again">{words.again}</Button>
            <Button variant="ghost" onClick={() => { setEmail(sentTo); quiet(); stopWaitingForLink(); }} data-testid="sign-in-other">{words.other}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PhoneSignIn({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalSheet open={open} onClose={() => { stopWaitingForLink(); onClose(); }} label={words.title} data-testid="phone-sign-in">
      <PhoneSignInForm />
    </ModalSheet>
  );
}
