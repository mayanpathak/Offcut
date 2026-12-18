// @vitest-environment jsdom
// After a reload (docs/link P375): nothing is drawn but the card for a video that is gone.

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { linkCopy } from "../../copy/link";

const calls = vi.hoisted(() => ({ answer: "continued", clean: vi.fn(() => Promise.resolve()), supply: vi.fn(), cancel: vi.fn(() => Promise.resolve()) }));
vi.mock("../../usecases/resume-link", () => ({
  cleanStale: calls.clean,
  supplyStoredFile: () => {
    calls.supply();
    return Promise.resolve(calls.answer);
  },
}));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: calls.cancel }));
const { LinkResume } = await import("./LinkResume");
const { useSourceStore } = await import("../../state/source-store");

it("cleans once, supplies at each wait, and says when the video is gone", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const status = (next: "idle" | "awaiting_file") => act(() => Promise.resolve(useSourceStore.setState({ status: next })));

  await act(() => Promise.resolve(root.render(createElement(LinkResume))));
  expect([calls.clean.mock.calls.length, calls.supply.mock.calls.length, host.innerHTML]).toEqual([1, 0, ""]);
  for (const answer of ["continued", "not_a_link"]) {
    calls.answer = answer;
    await status("awaiting_file");
    expect(host.innerHTML).toBe("");
    await status("idle");
  }
  calls.answer = "gone";
  await status("awaiting_file");
  expect(host.textContent).toContain(linkCopy.gone.text);
  await act(() => Promise.resolve(host.querySelector("button")?.click()));
  expect(calls.cancel).toHaveBeenCalledOnce();
  await status("idle");
  expect([host.innerHTML, calls.clean.mock.calls.length, calls.supply.mock.calls.length]).toEqual(["", 1, 3]);
  await act(() => Promise.resolve(root.unmount()));
});
