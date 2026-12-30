// App (docs/app P525b, §6.8c; D-1235, D-1236, D-1238, D-1243): `/plans`, the one page where a person who has only a phone
// becomes Creator, and cancels: in the phone's own browser, whether it can run Offcut or not. Inside the app, and on
// anything that is no Android phone, it is the account's address before a word of it is drawn.

import { useEffect, useState } from "react";
import { Navigate } from "react-router";

import { PRICES_USD } from "../../config/pricing";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { MeResponse, Offer } from "../../gen/api";
import type { ErrorCode } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { readAccount } from "../../usecases/confirm-checkout";
import { openBillingPortal } from "../../usecases/open-billing-portal";
import { watchFront } from "../../usecases/phone-front";
import { watchReturn } from "../../usecases/phone-signin-return";
import { inIndia, openPaying, plansHere } from "../../usecases/plans-page";
import { startCheckout } from "../../usecases/start-checkout";
import { SignInForm } from "../components/SignInDialog";
import pages from "../styles/pages.module.css";
import styles from "../styles/plans.module.css";

const words = phoneWords.plans;

/** An error's title and what to do, on one line. */
function errorText(code: ErrorCode): string {
  const copy: Partial<Record<ErrorCode, { title: string; action: string }>> = messages.errors;
  const said = copy[code] ?? messages.errors.E_INTERNAL;
  return `${said.title}. ${said.action}`;
}

type Line = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "failed"; code: ErrorCode };

/** One way out to the merchant at a time. On success the page is leaving, and the line says so until it has. */
function useWayOut(): { line: Line; leave: (busy: string, go: () => Promise<{ ok: true } | { ok: false; code: ErrorCode }>) => void } {
  const [line, setLine] = useState<Line>({ kind: "idle" });
  useEffect(() => {
    // Back from the merchant's page the browser may show this one as it was left: with its buttons held.
    const shown = (event: PageTransitionEvent): void => { if (event.persisted) setLine({ kind: "idle" }); };
    window.addEventListener("pageshow", shown);
    return () => { window.removeEventListener("pageshow", shown); };
  }, []);
  return {
    line,
    leave: (busy, go) => {
      if (line.kind === "busy") return;
      setLine({ kind: "busy", text: busy });
      void go().then((outcome) => { if (!outcome.ok) setLine({ kind: "failed", code: outcome.code }); });
    },
  };
}

function Said({ line }: { line: Line }) {
  const text = line.kind === "idle" ? "" : line.kind === "busy" ? line.text : errorText(line.code);
  return <p className={line.kind === "failed" ? styles.wrong : styles.said} role="status" data-testid="plans-status">{text}</p>;
}

/** The two offers. Without a session they are read, and not yet tapped. */
function Offers({ held }: { held: boolean }) {
  const { line, leave } = useWayOut();
  const offer = (one: Offer, name: string, look: string | undefined) => (
    <button className={look} type="button" disabled={held || line.kind === "busy"} onClick={() => { leave(messages.upgrade.opening, () => startCheckout(one)); }} data-testid={`offer-${one}`}>{name}</button>
  );
  return (
    <section className={styles.card} data-testid="plans-offers">
      <h2 className={styles.name}>{words.creator}</h2>
      <p className={styles.line}>{words.holds}</p>
      {inIndia() ? <p className={styles.line} data-testid="plans-upi">{words.upi}</p> : null}
      <div className={styles.offers}>
        {offer("creator_monthly", messages.upgrade.monthly(PRICES_USD.creatorMonthly), styles.main)}
        {offer("creator_annual", messages.upgrade.annual(PRICES_USD.creatorAnnual), styles.second)}
      </div>
      <Said line={line} />
    </section>
  );
}

/** What is paid for, until when, and the merchant's own page to change or end it. */
function Paid({ me }: { me: MeResponse }) {
  const { line, leave } = useWayOut();
  const { subscription } = me;
  if (subscription === null) {
    return null;
  }
  const date = messages.account.date(subscription.current_period_end);
  const { interval, term, pastDue, ends, renews } = messages.account;
  const when = subscription.status === "past_due" ? pastDue : subscription.cancel_at_period_end ? ends(date) : renews(date);
  return (
    <section className={styles.card} data-testid="plans-paid">
      <p className={styles.line} data-testid="plans-period">{term(interval[subscription.interval], when)}</p>
      <button className={styles.second} type="button" disabled={line.kind === "busy"} onClick={() => { leave(messages.account.opening, openBillingPortal); }} data-testid="plans-manage">{words.manage}</button>
      <Said line={line} />
    </section>
  );
}

type Read = { kind: "reading" } | { kind: "read"; me: MeResponse } | { kind: "failed"; code: ErrorCode };

function SignedIn() {
  const [read, setRead] = useState<Read>({ kind: "reading" });
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let here = true;
    void readAccount().then((now) => { if (here) setRead(now.ok ? { kind: "read", me: now.me } : { kind: "failed", code: now.code }); });
    return () => { here = false; };
  }, [asked]);
  // Paid or cancelled on another page meanwhile.
  useEffect(() => watchFront((me) => { setRead({ kind: "read", me }); }), []);
  if (read.kind === "reading") {
    return <p className={styles.said} role="status">{words.reading}</p>;
  }
  if (read.kind === "failed") {
    return (
      <div className={styles.card}>
        <p className={styles.wrong} role="status" data-testid="plans-unread">{errorText(read.code)}</p>
        <button className={styles.second} type="button" onClick={() => { setRead({ kind: "reading" }); setAsked(asked + 1); }} data-testid="plans-again">{words.again}</button>
      </div>
    );
  }
  const { me } = read;
  // As the server's own rule (D-300): who is still billed gets no second subscription, whatever the plan says today.
  const billed = me.subscription !== null && me.subscription.status !== "canceled";
  return (
    <>
      <p className={styles.plan} data-testid="plans-plan">{me.plan === "free" ? phoneWords.account.free : phoneWords.account.creator}</p>
      {billed ? <Paid me={me} /> : me.plan === "free" ? <Offers held={false} /> : null}
    </>
  );
}

function SignedOut() {
  const sent = useAuthStore((s) => s.status === "link_sent");
  // The mail's link may open beside this page: it asks for the session when it comes back to the front.
  useEffect(watchReturn, []);
  return (
    <>
      <Offers held />
      <p className={styles.line} data-testid="plans-first">{sent ? words.comeBack : words.first}</p>
      <SignInForm />
    </>
  );
}

function Plans() {
  const status = useAuthStore((s) => s.status);
  useEffect(openPaying, []);
  return (
    <main className={`${pages.page} ${styles.plans}`} data-theme="dark" data-testid="plans">
      <div className={pages.section}>
        <h1 className={styles.title}>{words.title}</h1>
        {status === "signed_in" ? <SignedIn /> : status === "unknown" ? <p className={styles.said} role="status">{words.reading}</p> : <SignedOut />}
      </div>
    </main>
  );
}

export function PlansPage({ accountPath }: { accountPath: string }) {
  // Before anything is drawn: inside the app there is no price here, not for one frame.
  return plansHere() ? <Plans /> : <Navigate to={accountPath} replace />;
}
