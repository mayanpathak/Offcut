// App (docs/app §7, D-1088): how a press is answered, for every control on a phone's screen, the reused ones too: a tint
// of the control's own colour that grows from the finger, from the moment the finger is down and not when it is lifted.
// In a list that scrolls it waits 100 ms, so that a scroll does not light the row under the finger; a quick tap shows it
// all the same. The looks are in `phone-shell.css`; this file writes `data-press` and the finger's place, and no more.
// And a long press opens no browser menu, but in fields.

const CONTROLS = 'button, a[href], summary, [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="option"]';
const OFF = ':disabled, [aria-disabled="true"], [data-press-none]';
const FIELDS = 'input, textarea, [contenteditable="true"], [data-editable]';
/** As long as Compose waits before a press in a scrolling list, and as long as a tint is seen at least (D-1088). */
const SCROLL_WAIT_MS = 100;
const SEEN_MS = 150;
const OUT_MS = 150;

function scrolls(el: Element | null): boolean {
  for (let at = el; at !== null && at !== document.body; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) {
      return true;
    }
  }
  return false;
}

/** Listens on `page`; the answer stops it. */
export function answerPresses(page: Document): () => void {
  let now: { el: HTMLElement; id: number; x: number; y: number; since: number | undefined; wait: number } | undefined;

  const show = (): void => {
    if (now === undefined || now.since !== undefined) {
      return;
    }
    const { el, x, y } = now;
    now.since = performance.now();
    const box = el.getBoundingClientRect();
    el.style.setProperty("--press-x", `${(x - box.left).toFixed(1)}px`);
    el.style.setProperty("--press-y", `${(y - box.top).toFixed(1)}px`);
    // To the farthest corner.
    const across = Math.max(x - box.left, box.right - x);
    const down = Math.max(y - box.top, box.bottom - y);
    el.style.setProperty("--press-r", `${String(Math.ceil(Math.hypot(across, down)))}px`);
    // The circle is a pseudo-element: where the control has one of its own, or could not hold it, the tint is flat.
    const free = getComputedStyle(el, "::after").content === "none" && getComputedStyle(el).position !== "static";
    el.dataset["press"] = free ? "on" : "flat";
  };
  const end = (tapped: boolean): void => {
    if (now === undefined) {
      return;
    }
    window.clearTimeout(now.wait);
    if (tapped) {
      show();
    }
    const { el, since } = now;
    now = undefined;
    if (since === undefined) {
      return;
    }
    const seen = performance.now() - since;
    window.setTimeout(() => {
      if (now?.el === el) {
        return;
      }
      el.dataset["press"] = `${el.dataset["press"] === "flat" ? "flat" : "on"}-out`;
      window.setTimeout(() => {
        if (el.dataset["press"]?.endsWith("-out") === true) {
          delete el.dataset["press"];
        }
      }, OUT_MS);
    }, Math.max(0, tapped ? SEEN_MS - seen : 0));
  };

  const down = (e: PointerEvent): void => {
    end(false);
    const el = e.isPrimary && e.target instanceof Element ? e.target.closest<HTMLElement>(CONTROLS) : null;
    if (el === null || el.matches(OFF)) {
      return;
    }
    now = { el, id: e.pointerId, x: e.clientX, y: e.clientY, since: undefined, wait: 0 };
    if (scrolls(el)) {
      now.wait = window.setTimeout(show, SCROLL_WAIT_MS);
    } else {
      show();
    }
  };
  const move = (e: PointerEvent): void => {
    if (now?.id === e.pointerId && Math.hypot(e.clientX - now.x, e.clientY - now.y) > 16) {
      end(false);
    }
  };
  const up = (e: PointerEvent): void => {
    if (now?.id === e.pointerId) {
      end(e.type === "pointerup");
    }
  };
  const menu = (e: Event): void => {
    if (e.target instanceof Element && e.target.closest(FIELDS) === null) {
      e.preventDefault();
    }
  };

  const quiet = { capture: true, passive: true };
  page.addEventListener("pointerdown", down, quiet);
  page.addEventListener("pointermove", move, quiet);
  page.addEventListener("pointerup", up, quiet);
  page.addEventListener("pointercancel", up, quiet);
  page.addEventListener("contextmenu", menu);
  return () => {
    end(false);
    page.removeEventListener("pointerdown", down, quiet);
    page.removeEventListener("pointermove", move, quiet);
    page.removeEventListener("pointerup", up, quiet);
    page.removeEventListener("pointercancel", up, quiet);
    page.removeEventListener("contextmenu", menu);
  };
}
