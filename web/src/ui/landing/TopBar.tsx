// Section 0: the top bar (designimplementation §6). The wordmark, the links to
// the page's sections, "Sign in" or "Account" (V6.2 P206a, D-501; kept on a
// phone, where the section links go), "Start creating" (P211a), and the 2 px progress bar of a short
// under it (D-317, M2). Also the playhead down the left gutter (M3).
// V6.5 (D-645): with a `longPath`, "Long → Shorts" between the section links and the account link.

import { useMotionValueEvent, useScroll } from "motion/react";
import { useRef } from "react";
import { Link } from "react-router";

import { messages } from "../../copy/messages";
import { useAuthStore } from "../../state/auth-store";
import styles from "../styles/landing.module.css";
import long from "../styles/landing-long.module.css";
import { accountLinkLabel } from "./account-link";
import { type GsapSetup, useGsap } from "./gsap";
import { CtaLink } from "./parts";

/** The bar shows its hairline once the page has scrolled this far (§6, section 0). */
const SCROLLED_PX = 8;
/** How closely the bar and the playhead follow the scroll (§8.2, M2 and M3). */
const SCRUB_S = 0.3;
const DOT_PX = 10;

/** M2: the progress bar fills as the page scrolls, like a short's. */
const progressSetup: GsapSetup = ({ gsap, trigger }, header) => {
  const bar = header.querySelector("[data-progress]");
  gsap.fromTo(
    bar,
    { scaleX: 0 },
    { scaleX: 1, ease: "none", scrollTrigger: { trigger: document.documentElement, start: 0, end: "max", scrub: SCRUB_S } },
  );
  // Fonts that arrive late move the sections: measure again once they are in.
  void document.fonts.ready.then(() => {
    trigger.refresh();
  });
  return undefined;
};

/** M3: the playhead's dot travels the gutter with the scroll, and lights each section's timecode. */
const playheadSetup: GsapSetup = ({ gsap, trigger }, line) => {
  const dot = line.querySelector("[data-playhead-dot]");
  gsap.to(dot, {
    y: () => line.clientHeight - DOT_PX,
    ease: "none",
    scrollTrigger: { trigger: document.documentElement, start: 0, end: "max", scrub: SCRUB_S, invalidateOnRefresh: true },
  });
  for (const eyebrow of document.querySelectorAll<HTMLElement>("[data-eyebrow]")) {
    trigger.create({
      trigger: eyebrow.closest("section") ?? eyebrow,
      start: "top center",
      end: "bottom center",
      toggleClass: { targets: eyebrow, className: styles.isLive ?? "" },
    });
  }
  return undefined;
};

/** M3: a thin violet line down the left gutter, on wide screens only (D-317). */
export function Playhead() {
  const line = useRef<HTMLDivElement>(null);
  useGsap(line, playheadSetup, "(min-width: 1280px)");
  return (
    <div className={styles.playhead} ref={line} aria-hidden="true">
      <span className={styles.playheadDot} data-playhead-dot />
    </div>
  );
}

/** The label's arrow: it alone moves on hover (F-11). */
const ARROW = "→";

/**
 * V6.5 (D-645): the way to the long page. A spark and the label in a pill whose border a light sweeps
 * round (CSS only: landing.module.css). On a phone the label is hidden from the eye and stays the name.
 */
function LongLink({ to }: { to: string }) {
  const { long: label, longHint } = messages.landing.nav;
  const [before = "", after = ""] = label.split(ARROW);
  return (
    <Link className={long.longLink} to={to} title={longHint} data-testid="landing-long">
      <svg className={long.longSpark} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        <path d="M8 1l1.6 5.4L15 8l-5.4 1.6L8 15l-1.6-5.4L1 8l5.4-1.6z" />
      </svg>
      <span className={long.longLabel}>
        {before}
        <span className={long.longArrow}>{ARROW}</span>
        {after}
      </span>
    </Link>
  );
}

export function TopBar({ appPath, accountPath, longPath }: { appPath: string; accountPath: string; longPath?: string }) {
  const copy = messages.landing;
  const withLong = longPath !== undefined;
  const auth = useAuthStore((state) => state.status);
  const bar = useRef<HTMLElement>(null);
  useGsap(bar, progressSetup);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => {
    bar.current?.toggleAttribute("data-scrolled", y > SCROLLED_PX);
  });
  return (
    <header className={styles.topBar} ref={bar}>
      <div className={[styles.container, styles.topBarInner, ...(withLong ? [long.barWithLong] : [])].join(" ")}>
        <a className={styles.wordmark} href="#top" aria-label={copy.homeLink}>
          <span className={styles.wordmarkO}>{copy.wordmark.slice(0, 1)}</span>
          {copy.wordmark.slice(1)}
        </a>
        <nav className={styles.nav} aria-label={copy.nav.label}>
          <a href="#features">{copy.nav.features}</a>
          <a href="#how">{copy.nav.how}</a>
          <a href="#pricing">{copy.nav.pricing}</a>
          <a href="#soon">{copy.nav.soon}</a>
        </nav>
        {longPath !== undefined && <LongLink to={longPath} />}
        <Link className={[styles.accountLink, ...(withLong ? [long.afterLong] : [])].join(" ")} to={accountPath} data-testid="landing-account">
          {accountLinkLabel(auth)}
        </Link>
        <CtaLink className={styles.topBarCta} variant="primary" size="small" to={appPath}>
          {copy.cta.startFree}
        </CtaLink>
      </div>
      <div className={styles.progress} aria-hidden="true">
        <div className={styles.progressBar} data-progress />
      </div>
    </header>
  );
}
