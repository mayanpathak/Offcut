// @vitest-environment jsdom
// App (D-1085): the phone's boot has the sound engine made at the start of `/app`, and on no other page.

import { afterEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ order: [] as string[] }));
vi.mock("../styles/phone-tokens.css", () => ({}));
vi.mock("../../copy/phone-overlay", () => ({ layPhoneWords: () => seen.order.push("words") }));
vi.mock("../../usecases/start-phone", () => ({ setPhoneRoot: () => seen.order.push("root") }));
vi.mock("./PhoneRoot", () => ({ PhoneRoot: () => null }));
vi.mock("../../usecases/phone-video", () => ({
  soundFirst: () => {
    seen.order.push("sound");
    return Promise.resolve();
  },
}));

import { bootPhone } from "./boot";

afterEach(() => {
  seen.order.length = 0;
  window.history.replaceState(null, "", "/");
});

describe("the phone's boot", () => {
  it.each([
    ["/app", ["words", "root", "sound"]],
    ["/app/shorts", ["words", "root", "sound"]],
    ["/", ["words", "root"]],
    ["/privacy", ["words", "root"]],
  ])("on %s", (path, order) => {
    window.history.replaceState(null, "", path);
    bootPhone();
    expect(seen.order).toEqual(order);
  });
});
