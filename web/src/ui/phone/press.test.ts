// @vitest-environment jsdom
// App (docs/app P470, D-1088): when a press is answered.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { answerPresses } from "./press";

let stop: () => void;
let button: HTMLButtonElement;
const send = (type: string, el: Element = button, x = 5, y = 5) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true } });
  el.dispatchEvent(e);
  return e;
};
const press = () => button.dataset["press"];

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="list"><button>one</button></div><input id="field">';
  button = document.querySelector("button") as HTMLButtonElement;
  stop = answerPresses(document);
});
afterEach(() => { stop(); vi.useRealTimers(); });

it("is answered when the finger comes down, and gone after it was lifted", () => {
  send("pointerdown");
  expect(press()).toBe("flat");
  send("pointerup");
  vi.advanceTimersByTime(160);
  expect(press()).toBe("flat-out");
  vi.advanceTimersByTime(160);
  expect(press()).toBeUndefined();
});

it("in a list that scrolls it waits, a scroll shows nothing, a quick tap shows it all the same", () => {
  const list = document.getElementById("list") as HTMLElement;
  list.style.overflowY = "auto";
  Object.defineProperties(list, { scrollHeight: { value: 900 }, clientHeight: { value: 100 } });
  send("pointerdown");
  expect(press()).toBeUndefined();
  send("pointercancel");
  vi.advanceTimersByTime(200);
  expect(press()).toBeUndefined();
  send("pointerdown");
  vi.advanceTimersByTime(110);
  expect(press()).toBe("flat");
  send("pointercancel");
  vi.advanceTimersByTime(400);
  send("pointerdown");
  send("pointerup");
  expect(press()).toBe("flat");
});

it("a control that is switched off, and a finger that moves away, show nothing", () => {
  button.setAttribute("aria-disabled", "true");
  send("pointerdown");
  expect(press()).toBeUndefined();
  button.removeAttribute("aria-disabled");
  send("pointerdown");
  send("pointermove", button, 5, 40);
  vi.advanceTimersByTime(1);
  expect(press()).toBe("flat-out");
});

it("a long press opens no browser menu, but in a field", () => {
  expect(send("contextmenu").defaultPrevented).toBe(true);
  expect(send("contextmenu", document.getElementById("field") as HTMLElement).defaultPrevented).toBe(false);
});
