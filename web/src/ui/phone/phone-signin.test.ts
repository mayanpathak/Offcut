// @vitest-environment jsdom
// App (docs/app P472, §12.2): the sign-in sheet: an address typed letter by letter, a link that was not sent, one that was.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { linkAccepted, useAuthStore } from "../../state/auth-store";

const m = vi.hoisted(() => ({ request: vi.fn(), out: vi.fn(), stop: vi.fn() }));
vi.mock("../../usecases/request-magic-link", async (real) => ({ ...(await real<typeof import("../../usecases/request-magic-link")>()), requestMagicLink: m.request }));
vi.mock("../../usecases/phone-signin-return", () => ({ linkIsOut: m.out, watchReturn: () => m.stop }));

import { PhoneSignIn } from "./PhoneSignIn";

let root: Root;
const words = phoneWords.signIn;
const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`);
const tap = (id: string) => act(async () => { get(id)?.click(); await new Promise((r) => setTimeout(r, 5)); });
const onClose = vi.fn();
const draw = (open = true) => act(async () => { root.render(createElement(MemoryRouter, null, createElement(PhoneSignIn, { open, onClose }))); await new Promise((r) => setTimeout(r, 20)); });
/** As a thumb types it: one letter, one event. */
async function type(text: string) {
  const field = get<HTMLInputElement>("sign-in-email");
  for (const letter of text) {
    await act(async () => { Reflect.set(HTMLInputElement.prototype, "value", (field?.value ?? "") + letter, field); field?.dispatchEvent(new Event("input", { bubbles: true })); await Promise.resolve(); });
  }
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  useAuthStore.setState({ status: "anonymous", email: null });
  m.request.mockImplementation((email: string) => { if (useAuthStore.getState().status !== "signed_in") linkAccepted(email.trim()); return Promise.resolve({ ok: true }); });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await draw();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((r) => setTimeout(r, 30)); });
  vi.unstubAllGlobals();
});

it("has the mail keyboard, says what is sent, and names no price", () => {
  const field = get("sign-in-email");
  expect(["type", "autocomplete", "enterkeyhint", "inputmode"].map((name) => field?.getAttribute(name))).toEqual(["email", "email", "send", "email"]);
  const said = get("phone-sign-in")?.textContent ?? "";
  expect(said).toContain(words.captions);
  expect(document.querySelector("a")?.getAttribute("href")).toBe("/legal/privacy");
  expect(said).not.toMatch(/[$€₹]|creator|month/i);
});

it("typed letter by letter, sent once, and then says where to open the link", async () => {
  await type("ann@example.com");
  expect(get<HTMLInputElement>("sign-in-email")?.value).toBe("ann@example.com");
  await tap("sign-in-send");
  expect(m.request).toHaveBeenCalledExactlyOnceWith("ann@example.com", expect.any(Function));
  expect(m.out).toHaveBeenCalledOnce();
  expect(get("phone-sign-in")?.textContent).toContain(words.sent("ann@example.com"));
  await tap("sign-in-again");
  expect(m.request).toHaveBeenCalledTimes(2);
  expect(get("sign-in-status")?.textContent).toBe(words.sentAgain);
  // The address stays in the field for the one letter that was wrong.
  await tap("sign-in-other");
  expect(useAuthStore.getState().status).toBe("anonymous");
  expect(get<HTMLInputElement>("sign-in-email")?.value).toBe("ann@example.com");
});

it("a link that was not sent says why in the sign-in's own words; the next letter takes the line away", async () => {
  await type("ann");
  m.request.mockResolvedValueOnce({ ok: false, reason: "invalid_email" });
  await tap("sign-in-send");
  expect(get("sign-in-status")?.textContent).toBe(messages.notifyMe.invalidEmail);
  await type("@");
  expect(get("sign-in-status")?.textContent).toBe("");
  m.request.mockResolvedValueOnce({ ok: false, reason: "failed", code: "E_API_RATE_LIMITED", retryAfterSecs: 40 });
  await tap("sign-in-send");
  expect(get("sign-in-status")?.textContent).toBe(messages.notifyMe.rateLimited(40));
  m.request.mockResolvedValueOnce({ ok: false, reason: "failed", code: "E_NET_OFFLINE" });
  await tap("sign-in-send");
  expect(get("sign-in-status")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
  expect(m.out).not.toHaveBeenCalled();
});

it("closed while a link is out: nothing is waited for any more", async () => {
  await type("a@b.c");
  await tap("sign-in-send");
  await tap("sheet-scrim");
  await act(async () => { document.querySelector<HTMLElement>('[data-testid="sheet-scrim"]')?.click(); await Promise.resolve(); });
  expect(onClose).toHaveBeenCalled();
  expect(useAuthStore.getState().status).toBe("anonymous");
  await draw(false);
  expect(m.stop).toHaveBeenCalled();
});
