// @vitest-environment jsdom
// App (docs/app P477): who takes a finished file, what is kept of it, and when it is let go of.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { useReadyStore } from "../state/phone-ready-store";
import { PHONE_OFF, setPhoneState } from "../state/phone-store";
import { letGoReady, phoneTakes, readyFile, readyScreen, saveToPhone } from "./phone-deliver";

const NAME = "offcut-20261227-0900.mp4";
const stored = (words = "film") => new File([words], "0190-stored.mp4");
const ready = () => useReadyStore.getState().ready;
let gone: (() => void) | undefined;

beforeEach(() => {
  setPhoneState({ phone: true, inApp: true });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  useExportStore.setState({ ...useExportStore.getInitialState(), status: "saving" }, true);
  gone = readyScreen();
});
afterEach(() => {
  gone?.();
  letGoReady();
  setPhoneState(PHONE_OFF);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("a computer keeps nothing: the download goes on as before", () => {
  setPhoneState(PHONE_OFF);
  expect(phoneTakes(stored(), NAME)).toBe(false);
  expect(ready()).toBeNull();
});

it("a phone keeps the file under the short's own name and kind", async () => {
  expect(phoneTakes(stored(), NAME)).toBe(true);
  expect(ready()).toEqual({ clipId: "c", name: NAME, bytes: 4 });
  expect(readyFile()).toMatchObject({ name: NAME, type: "video/mp4", size: 4 });
  expect(await readyFile()?.text()).toBe("film");
});

it("with no screen to show it, the file is not taken", () => {
  gone?.();
  gone = undefined;
  expect(phoneTakes(stored(), NAME)).toBe(false);
});

it("keeps one: the next takes the place of the one before", () => {
  phoneTakes(stored(), NAME);
  phoneTakes(stored("longer film"), "second.mp4");
  expect(ready()?.name).toBe("second.mp4");
  expect(readyFile()?.size).toBe(11);
});

it.each([
  ["the next export starts", () => { useExportStore.setState({ status: "gating" }); }],
  ["the clip is removed", () => { useClipStore.setState({ status: "idle", clipId: undefined as never }); }],
  ["another clip is opened", () => { useClipStore.setState({ clipId: "d" as never }); }],
  ["the person is done", () => { letGoReady(); }],
  ["its screen is gone", () => { gone?.(); gone = undefined; }],
])("lets go when %s; Save then does nothing", (_, happens) => {
  phoneTakes(stored(), NAME);
  useExportStore.setState({ status: "done" });
  expect(ready()).not.toBeNull();
  happens();
  expect(ready()).toBeNull();
  expect(readyFile()).toBeUndefined();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  saveToPhone();
  expect(click).not.toHaveBeenCalled();
});

it("saves under the short's name, from the kept file", () => {
  vi.useFakeTimers();
  const revoke = vi.fn();
  Object.assign(URL, { createObjectURL: () => "blob:here", revokeObjectURL: revoke });
  let saved = "";
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved = `${this.download} ${this.href}`; });
  phoneTakes(stored(), NAME);
  saveToPhone();
  expect(saved).toBe(`${NAME} blob:here`);
  expect(revoke).not.toHaveBeenCalled();
  vi.advanceTimersByTime(60_000);
  expect(revoke).toHaveBeenCalledWith("blob:here");
});
