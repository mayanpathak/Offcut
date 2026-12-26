// @vitest-environment jsdom
// App (docs/app P470, D-1032): why a control is switched off, by a tap; and a computer that sees nothing of it.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { Button } from "../primitives/Button";
import { IconButton } from "../primitives/IconButton";

let root: Root;
const shown = vi.fn();
const hidden = vi.fn();
const pressed = vi.fn();
let open = false;

const draw = (what: Parameters<Root["render"]>[0]) => act(async () => { root.render(what); await Promise.resolve(); });
const tap = () => act(async () => { document.querySelector("button")?.click(); await Promise.resolve(); });
const off = createElement(Button, { disabled: true, disabledReason: "Nothing to undo", onClick: pressed, children: "Undo" });
const on = createElement(IconButton, { icon: "u", label: "Undo", onClick: pressed });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  open = false;
  vi.clearAllMocks();
  // jsdom has no popover.
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, s: string) { return s === ":popover-open" ? open : this.closest(s) === this; });
  Object.assign(HTMLElement.prototype, { showPopover: () => { open = true; shown(); }, hidePopover: () => { open = false; hidden(); } });
  setPhoneState({ phone: true, inApp: true });
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  setPhoneState(PHONE_OFF);
  vi.restoreAllMocks();
});

it("a tap on a control that is switched off shows its reason, a second one takes it away; it does nothing else", async () => {
  await draw(off);
  await tap();
  expect(shown).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Nothing to undo");
  await tap();
  expect(hidden).toHaveBeenCalledTimes(1);
  expect(pressed).not.toHaveBeenCalled();
});

it("a tap on any other control pins no name on the screen", async () => {
  await draw(on);
  await tap();
  expect(pressed).toHaveBeenCalledTimes(1);
  expect(shown).not.toHaveBeenCalled();
});

it("on a computer a click shows nothing", async () => {
  setPhoneState(PHONE_OFF);
  await draw(off);
  await tap();
  expect(shown).not.toHaveBeenCalled();
});
