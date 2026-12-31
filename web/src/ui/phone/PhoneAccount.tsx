// App (docs/app §8.7, §12.4; D-996, D-1230): the account on a phone: who is signed in, the plan as a word, the month's
// numbers, and the person's data. No price and no way to pay: inside the app one sentence says where a plan is managed, in
// Chrome a link leads there (P525c). `AccountPage` has
// read the account already and hands it on: nothing here asks for it a second time.

import { type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { MeResponse } from "../../gen/api";
import { type ErrorCode, LIMITS } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { effectiveNow } from "../../state/blockers";
import { useEntitlementStore } from "../../state/entitlement-store";
import { phoneState } from "../../state/phone-store";
import type { ConfirmOutcome } from "../../usecases/confirm-checkout";
import { deleteAccount } from "../../usecases/delete-account";
import { exportAccountData } from "../../usecases/export-account-data";
import { watchFront } from "../../usecases/phone-front";
import { signOut } from "../../usecases/sign-out";
import { AccountMeterLines } from "../components/MeterLine";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "./account.module.css";
import { ModalSheet } from "./ModalSheet";
import phone from "./phone.module.css";
import { ChevronIcon, PersonIcon } from "./phone-icons";
import { PhoneSignInForm } from "./PhoneSignIn";
import { SeePlans } from "./SeePlans";

const words = phoneWords.account;

/** An error's title and what to do, on one line. */
function errorText(code: ErrorCode): string {
  const copy: Partial<Record<ErrorCode, { title: string; action: string }>> = messages.errors;
  const said = copy[code] ?? messages.errors.E_INTERNAL;
  return `${said.title}. ${said.action}`;
}

/** The end of the period, or that a payment failed: the fact alone, and nowhere to go with it. */
function periodText({ subscription }: MeResponse): string | null {
  if (subscription === null) {
    return null;
  }
  const date = messages.account.date(subscription.current_period_end);
  if (subscription.status === "past_due") {
    return words.pastDue;
  }
  return subscription.status === "canceled" || subscription.cancel_at_period_end ? messages.account.ends(date) : messages.account.renews(date);
}

function Plan({ me }: { me: MeResponse | null }) {
  // Read so that the plan is drawn again when the token or the outbox changes.
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
  const now = effectiveNow();
  const period = me === null ? null : periodText(me);
  const free = now?.plan === "free";
  return (
    <section className={styles.card} data-testid="account-plan">
      <h2 className={styles.plan} data-testid="account-plan-line">{now === null ? messages.account.planHeading : free ? words.free : words.creator}</h2>
      {period === null ? null : <p className={styles.line} data-testid="account-subscription">{period}</p>}
      <div className={styles.numbers}>
        {free ? <p data-testid="account-exports">{words.exportsLeft(now.freeExportsRemaining, LIMITS.FREE_EXPORTS_PER_MONTH)}</p> : null}
        {FEATURES.shorts_control ? <AccountMeterLines /> : null}
      </div>
      {free ? <p className={styles.line}>{words.watermark}</p> : null}
      {phoneState().inApp ? <p className={styles.line} data-testid="account-managed">{words.managed}</p> : <SeePlans className={styles.plansRow}><ChevronIcon /></SeePlans>}
    </section>
  );
}

/** The return from the merchant's page (D-1238), as `AccountPage` has read and confirmed it: in the app or in the browser. */
export type Returned = { notice: { kind: "none" } | { kind: "confirming" } | ConfirmOutcome; again: () => void };

function Return({ notice, again }: Returned) {
  switch (notice.kind) {
    case "none":
      return null;
    case "confirming":
      return <p className={styles.wait} role="status" data-testid="checkout-notice"><Spinner size="sm" />{messages.account.confirming}</p>;
    case "active":
      return <p className={styles.told} role="status" data-testid="checkout-notice">{phoneState().inApp ? words.nowCreator : `${words.nowCreator} ${words.goBack}`}</p>;
    case "cancelled":
      return <p className={styles.told} role="status" data-testid="checkout-notice">{messages.account.cancelled}</p>;
    case "failed":
      return <p className={styles.told} role="status" data-testid="checkout-notice">{errorText(notice.code)}</p>;
    case "pending": {
      const { title, body, action } = messages.errors.E_BILLING_PENDING;
      return (
        <div className={styles.card} role="status" data-testid="checkout-notice" data-code="E_BILLING_PENDING">
          <h2 className={styles.plan}>{title}</h2>
          <p className={styles.line}>{body} {action}</p>
          <Button onClick={again} data-testid="checkout-again">{messages.account.checkAgain}</Button>
        </div>
      );
    }
  }
}

function Row({ to, children }: { to: string; children: ReactNode }) {
  return <Link className={styles.row} to={to}><span>{children}</span><ChevronIcon /></Link>;
}

/** What goes with the account, and what stays. The safe answer comes first; beside the sheet, a pull down and back mean it too. */
function DeleteSheet({ open, onClose, onDeleted }: { open: boolean; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<ErrorCode | null>(null);
  const remove = async (): Promise<void> => {
    setBusy(true);
    setFailed(null);
    const outcome = await deleteAccount();
    setBusy(false);
    if (outcome.ok) onDeleted();
    else setFailed(outcome.code);
  };
  const close = (): void => {
    setFailed(null);
    onClose();
  };
  return (
    <ModalSheet open={open} onClose={close} label={words.ask.title} data-testid="delete-dialog">
      <div className={phone.ask}>
        <h2 className={phone.askTitle}>{words.ask.title}</h2>
        <p className={phone.askBody}>{words.ask.body}</p>
        <p className={phone.wrong} role="status" data-testid="delete-status">{failed === null ? "" : errorText(failed)}</p>
        <div className={phone.actionsNear}>
          <Button onClick={close} data-testid="delete-keep">{words.ask.no}</Button>
          <Button variant="danger" busy={busy} onClick={() => { void remove(); }} data-testid="delete-yes">{words.ask.yes}</Button>
        </div>
      </div>
    </ModalSheet>
  );
}

/** What the line under the person's data says. */
type Said = { text: string; wrong: boolean };
const NOTHING: Said = { text: "", wrong: false };

function Data({ onDelete }: { onDelete: () => void }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(NOTHING);
  const run = async (waiting: string, act: () => Promise<Said>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setSaid({ text: waiting, wrong: false });
    setSaid(await act());
    setBusy(false);
  };
  const download = async (): Promise<Said> => {
    const outcome = await exportAccountData();
    return outcome.ok ? { text: words.dataReady, wrong: false } : { text: errorText(outcome.code), wrong: true };
  };
  const leave = async (): Promise<Said> => {
    const outcome = await signOut();
    return outcome.ok ? NOTHING : { text: errorText(outcome.code), wrong: true };
  };
  return (
    <section data-testid="account-data">
      <div className={styles.list}>
        <button type="button" className={styles.row} onClick={() => { void run(messages.account.preparing, download); }} data-testid="account-download">{words.download}</button>
        <button type="button" className={styles.row} onClick={() => { void run("", leave); }} data-testid="account-sign-out">{messages.account.signOut}</button>
        <button type="button" className={styles.rowDanger} onClick={onDelete} data-testid="account-delete">{words.remove}</button>
      </div>
      <p className={said.wrong ? phone.wrong : phone.said} role="status" data-testid="data-status">{said.text}</p>
    </section>
  );
}

/** `onRead`: the account was read again, as the page came back to the front. */
export function PhoneAccount({ me, read, returned, onRead }: { me: MeResponse | null; read: ErrorCode | null; returned: Returned; onRead: (me: MeResponse) => void }) {
  const status = useAuthStore((s) => s.status);
  const email = useAuthStore((s) => s.email);
  const [asking, setAsking] = useState(false);
  // Kept here, above what is drawn only for a person who is signed in: after a deletion nobody is.
  const [deleted, setDeleted] = useState(false);
  const signedIn = status === "signed_in";
  useEffect(() => watchFront(onRead), [onRead]);
  return (
    <main className={styles.account} data-theme="dark" data-testid="phone-account">
      <Return {...returned} />
      {deleted && !signedIn ? <p className={styles.told} role="status" data-testid="account-deleted">{words.deleted}</p> : null}
      {signedIn ? (
        <div className={styles.parts} data-testid="account-signed-in">
          <p className={styles.who}><PersonIcon /><span>{email ?? messages.account.signedIn}</span></p>
          {read === null ? null : <p className={styles.told} role="status" data-testid="account-status">{errorText(read)}</p>}
          <Plan me={me} />
        </div>
      ) : status === "unknown" ? (
        <p className={styles.wait} role="status"><Spinner size="sm" />{phoneWords.home.connecting}</p>
      ) : (
        <div className={styles.signIn}><PhoneSignInForm title={words.signIn} /></div>
      )}
      <nav className={styles.list} aria-label={messages.account.title}>
        <Row to="/settings">{messages.settings.title}</Row>
        <Row to="/legal/privacy">{messages.legal.docs.privacy.linkLabel}</Row>
        <Row to="/legal/terms">{messages.legal.docs.terms.linkLabel}</Row>
      </nav>
      {signedIn ? <Data onDelete={() => { setAsking(true); }} /> : null}
      <DeleteSheet open={asking} onClose={() => { setAsking(false); }} onDeleted={() => { setDeleted(true); setAsking(false); }} />
    </main>
  );
}
