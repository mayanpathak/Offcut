// @vitest-environment jsdom
// App (docs/app P504, P506; D-1049): a time holds ":", which a phone's number keys do not have, so a phone is asked for its
// text keys there. On a computer the time fields stay as they were; the seconds field asks for numbers everywhere.

import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";

import { newDraft, shownWish, useWishStore } from "../../state/wish-store";

const on = vi.hoisted(() => ({ phone: true }));
vi.mock("../../state/phone-store", async (real) => ({ ...(await real<object>()), phoneState: () => on }));

import { useSourceStore } from "../../state/source-store";
import { TranscriptPicker } from "./TranscriptPicker";
import { Tell } from "./WishCard";

async function drawn(card: ReactElement): Promise<HTMLElement> {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  await act(() => Promise.resolve(createRoot(host).render(card)));
  return host;
}
const field = (host: HTMLElement, id: string): HTMLInputElement => {
  const found = host.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
  if (found === null) throw new Error(`no ${id}`);
  return found;
};
const tell = (): ReactElement => createElement(Tell, { sourceId: "s", draft: { ...newDraft(), way: "tell", length: { kind: "about", seconds: 45 } }, durationMs: 720_000, tooShort: false });

beforeEach(() => { useWishStore.setState({ sourceId: null, saved: null, waiting: null }); });

it.each([[true, "text"], [false, "numeric"]] as const)("the card's times, on a phone: %s", async (phone, keys) => {
  on.phone = phone;
  const host = await drawn(tell());
  expect(field(host, "wish-from").inputMode).toBe(keys);
  expect(field(host, "wish-to").inputMode).toBe(keys);
  expect(field(host, "wish-seconds").inputMode).toBe("numeric");
});

it.each([[true, "text"], [false, "numeric"]] as const)("the picker's times, on a phone: %s", async (phone, keys) => {
  on.phone = phone;
  useSourceStore.setState({ transcript: { words: [], sentences: [], numbers: [], model_version: "test" } });
  const host = await drawn(createElement(TranscriptPicker, { held: false, onClose: vi.fn() }));
  expect(field(host, "picker-from").inputMode).toBe(keys);
  expect(field(host, "picker-to").inputMode).toBe(keys);
});

it("2:10 typed key by key is the part's start", async () => {
  on.phone = true;
  const from = field(await drawn(tell()), "wish-from");
  for (const typed of ["2", "2:", "2:1", "2:10"]) {
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(from, typed);
      from.dispatchEvent(new Event("input", { bubbles: true }));
      return Promise.resolve();
    });
    expect(from.value).toBe(typed);
  }
  expect(shownWish(useWishStore.getState(), "s")?.draft.part).toEqual({ fromMs: 130_000, toMs: 720_000 });
});
