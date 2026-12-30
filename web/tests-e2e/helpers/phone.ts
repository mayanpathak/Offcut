// App (docs/app P481; §7, §12.4, §12.5): what every phone screen is held to, read from the page as it is drawn: nothing
// wider than the screen, nothing to tap under 48 px, no word that belongs to a computer, no price. The words of the
// person's own video are left out: they may say "click" or "$5".

import type { Page } from "@playwright/test";

import { KEEPS_ITS_WORDS, PHONE_BANNED } from "../../src/copy/phone-banned";
import { phoneWords } from "../../src/copy/phone-words";

/**
 * Known to be smaller, each with the prompt that ends it. One that is never met again fails the spec: it must go. None since
 * P483. A caption's word is not one of them: it stands in running text, as wide as it is and as tall as its line, and a tap
 * beside it takes the nearest (`PhoneWordSheet.tsx`, held by its own test).
 */
export const SMALL_FOR_NOW: readonly { what: string; selector: string; until: string }[] = [];

/** A price, or a way to pay (D-1029). An underscore is a letter here: `upgrade_prompt` is a name in the list of events. */
const PAYING = String.raw`[$€£₹]\s?\d|\d\s?(USD|EUR|INR)\b|\/\s?(month|year)\b|(^|[^a-z_])(upgrade|buy|subscribe)([^a-z_]|$)`;
/** The app's two sentences on where plans are managed (D-1239, P525c): words alone. In a link or a button they are a way to pay. */
const MAY_SAY: readonly string[] = [phoneWords.account.managed, phoneWords.usedUp.goOn];
const OWN = '[data-word], [data-testid="caption-editor"], [data-testid="home-card"], [data-testid="source-sentences"], [data-testid="picker-list"], [data-testid="picker-places"]';

export type Faults = { wide: string[]; small: string[]; words: string[]; prices: string[]; excused: string[] };

/** `left`: a selector of what is not read, for a screen that says why (P492). */
export function faultsOf(page: Page, left?: string): Promise<Faults> {
  return page.evaluate(
    ({ words, own, excuses, paying, keeps, maySay }) => {
      const seen = (e: Element): boolean => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && e.closest("[inert]") === null && getComputedStyle(e).visibility !== "hidden";
      };
      const name = (e: Element): string => `${e.getAttribute("data-testid") ?? e.getAttribute("aria-label") ?? e.textContent.trim().slice(0, 24)}`;
      /** Whether something around it scrolls sideways: what is outside there is reached with the finger. */
      const slides = (e: Element): boolean => { for (let p = e.parentElement; p !== null; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; } return false; };

      const wide = document.documentElement.scrollWidth > innerWidth ? ["the page"] : [];
      for (const e of document.querySelectorAll("button, a, p, h1, h2, h3, span, label, input, img")) {
        const r = e.getBoundingClientRect();
        // One px is what assistive technology alone reads.
        if (seen(e) && r.width > 1 && (r.right > innerWidth + 1 || r.left < -1) && !slides(e)) wide.push(name(e));
      }

      const small: string[] = [];
      const excused = new Set<string>();
      for (const e of document.querySelectorAll('button:not([data-word]), a[href], select, input:not([type="file"]), [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="slider"]')) {
        if (!seen(e) || e.getBoundingClientRect().width <= 1) continue;
        // A field inside its label is hit through the label; a control may reach farther by its ::before.
        const box = (e.closest("label") ?? e).getBoundingClientRect();
        const more = getComputedStyle(e, "::before");
        const px = (v: string): number => (more.content !== "none" && more.position === "absolute" ? Math.max(0, -Number.parseFloat(v) || 0) : 0);
        const [w, h] = [box.width + px(more.left) + px(more.right), box.height + px(more.top) + px(more.bottom)];
        if (w >= 47.5 && h >= 47.5) continue;
        const excuse = excuses.find((one) => e.matches(one.selector));
        if (excuse === undefined) small.push(`${name(e)} ${String(Math.round(w))}x${String(Math.round(h))}`);
        else excused.add(excuse.what);
      }

      /** A text without the two sentences, where nothing around it or in it can be tapped. */
      const plain = (text: string, e: Element): string => (e.closest("a, button") === null && e.querySelector("a, button") === null ? maySay.reduce((left, one) => left.replaceAll(one, ""), text) : text);
      const said: string[] = [];
      const kept = new Set<string>();
      // A price can stand in two pieces, "$" and "15": the element's text as one, too.
      const whole = new Set<string>();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n !== null; n = walk.nextNode()) {
        const at = n.parentElement;
        if (at === null || at.closest(`script, style, [inert], ${own}`) !== null || at.getClientRects().length === 0) continue;
        said.push(plain(n.textContent ?? "", at));
        // The section about the program on a computer keeps its words (docs/app §6.9); a price is not one of them.
        if (at.closest("section")?.querySelector("h2")?.textContent === keeps) kept.add(n.textContent ?? "");
        const around = at.parentElement;
        for (const e of around === null || around === document.body ? [at] : [at, around]) {
          if (e.childNodes.length > 1 && e.textContent.length < 80 && e.querySelector(own) === null) whole.add(plain(e.textContent, e));
        }
      }
      for (const e of document.querySelectorAll("[aria-label], [placeholder], [title]")) {
        if (e.closest(`[inert], ${own}`) === null) said.push(e.getAttribute("aria-label") ?? "", e.getAttribute("placeholder") ?? "", e.getAttribute("title") ?? "");
      }
      const text = said.filter((s) => s.trim() !== "");
      const money = new RegExp(paying, "i");
      const inOne = text.filter((s) => money.test(s));
      const prices = [...inOne, ...[...whole].filter((s) => money.test(s) && !inOne.some((one) => s.includes(one)))];
      const found = text.filter((s) => !kept.has(s)).flatMap((s) => words.filter((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`, "i").test(s)).map((w) => `"${w}" in "${s.trim().slice(0, 60)}"`));
      return { wide, small: [...new Set(small)], words: found, prices: prices.map((s) => s.trim()), excused: [...excused] };
    },
    { words: PHONE_BANNED, keeps: KEEPS_ITS_WORDS, maySay: MAY_SAY, own: left === undefined ? OWN : `${OWN}, ${left}`, paying: PAYING, excuses: SMALL_FOR_NOW.map(({ what, selector }) => ({ what, selector })) },
  );
}
