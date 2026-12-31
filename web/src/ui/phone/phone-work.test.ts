// @vitest-environment jsdom
// App (docs/app P473): the work screen's states, on the real stores: the true steps, what stopped a clip, the ways on.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { useVisionStore } from "../../state/vision-store";

const did = vi.hoisted(() => ({ cancelJob: vi.fn(() => Promise.resolve()), failureShown: vi.fn(), dismissClip: vi.fn(() => Promise.resolve()), workAgain: vi.fn(() => Promise.resolve()) }));
vi.mock("../../usecases/cancel-job", () => ({ cancelJob: did.cancelJob, failureShown: did.failureShown }));
vi.mock("../../usecases/import-clip", async (real) => ({ ...(await real<object>()), dismissClip: did.dismissClip }));
vi.mock("../../usecases/phone-intake", async (real) => ({ ...(await real<object>()), workAgain: did.workAgain }));

import { PhoneWork } from "./PhoneWork";

let root: Root;
const draw = (view: Parameters<typeof PhoneWork>[0]["view"]) => act(async () => { root.render(createElement(PhoneWork, { view })); await Promise.resolve(); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const press = (id: string) => act(async () => { get(id)?.click(); await Promise.resolve(); });
const text = () => document.body.textContent;
const states = () => [...document.querySelectorAll("ol li")].map((row) => row.getAttribute("data-state"));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "processing" }, true);
  useVisionStore.setState({ firstRun: false });
  useIntakeStore.setState(NO_INTAKE);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(() => act(async () => { root.unmount(); await Promise.resolve(); }));

it("shows the true steps, one running, the bar beside them, and what the words brought", async () => {
  await draw("processing");
  expect(states()[0]).toBe("running");
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");
  await act(async () => { useClipStore.setState({ stage: "detect_scene", transcript: { words: [{}, {}] } as never }); await Promise.resolve(); });
  expect(text()).toContain(phoneWords.work.heard(2));
  expect(text()).toContain(phoneWords.work.keepOpen);
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuemax")).toBe(String(states().length));
});

it("says the first fetch beside the step, and never in place of 'Keep Offcut open'", async () => {
  useVisionStore.setState({ firstRun: true });
  await draw("processing");
  expect(text()).toContain(messages.long.vision.firstRun);
  expect(text()).toContain(phoneWords.work.keepOpen);
});

it.each([["importing", "import"], ["processing", "pipeline"]] as const)("Cancel while %s stops the %s", async (status, scope) => {
  useClipStore.setState({ status });
  await draw("processing");
  await press("cancel-job");
  expect(did.cancelJob).toHaveBeenCalledExactlyOnceWith(scope);
});

it("cancelled: process again, or start over", async () => {
  await draw("cancelled");
  await press("work-again");
  expect(did.workAgain).toHaveBeenCalledOnce();
  await press("work-over");
  expect(did.dismissClip).toHaveBeenCalledOnce();
});

it("refused: the reason, and only another video", async () => {
  useClipStore.setState({ status: "rejected", reject: "REJECT_NO_SPEECH" });
  await draw("rejected");
  expect(text()).toContain(messages.rejections.REJECT_NO_SPEECH.title);
  expect(get("work-again")).toBeNull();
  await press("work-another");
  expect(did.dismissClip).toHaveBeenCalledOnce();
});

it("failed: told once; tried again only where the video was brought in", async () => {
  const failure = { code: "E_DSP", stage: "dsp", retryable: true, detail: "" } as unknown as NonNullable<ReturnType<typeof useClipStore.getState>["failure"]>;
  useClipStore.setState({ status: "failed", failure });
  await draw("failed");
  expect(did.failureShown).toHaveBeenCalledExactlyOnceWith(failure);
  expect(text()).toContain(messages.errors.E_DSP.title);
  expect(get("work-again")).toBeNull();
  await act(async () => { useClipStore.setState({ clipId: "c" as never, clipInfo: {} as never }); await Promise.resolve(); });
  await press("work-again");
  expect(did.workAgain).toHaveBeenCalledOnce();
});
