// @vitest-environment jsdom
// V6.10 (P557, D-1108, §10.5): what the block above the list shows after a reload in the middle of "Ask for
// more shorts": the form open with the wish as it was, the sentence, and when the mark goes. The mark
// itself is `cut-ask.test.ts`'. Each test is a page of its own: the mark is read once in a page's life.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { moreCard } from "../../copy/control";

vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, director: true, long_video: true, ai_plan: true, shorts_control: true } };
});
const asked = vi.hoisted(() => ({ topics: [] as string[], marks: [] as (string | null)[] }));
vi.mock("../../usecases/ask-more", () => ({
  moreBlock: () => null,
  askMore: (draft: { topic: string }) => {
    asked.topics.push(draft.topic);
    asked.marks.push(sessionStorage.getItem("offcut.asking"));
    return Promise.resolve();
  },
  rulesMore: () => Promise.resolve(),
  cancelMore: () => Promise.resolve(),
  retryMore: () => Promise.resolve(),
  restoreMore: () => Promise.resolve(),
  giveFile: () => Promise.resolve("taken"),
}));
vi.mock("../../usecases/read-meter", () => ({ readMeter: () => Promise.resolve(null) }));
vi.mock("./TranscriptPicker", () => ({ TranscriptPicker: () => null }));

const KEY = "offcut.asking";
const USAGE = { requests: { used: 3, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false };
let host: HTMLElement;
let root: Root;
const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const click = (id: string): Promise<void> => act(() => Promise.resolve(find(id)?.click()));

/** The page after a reload, with or without the mark, and with the meter's numbers or none. */
async function page(o: { mark?: boolean; metered?: boolean; status?: "shorts_ready" | "copying_parts" } = {}) {
  vi.resetModules();
  const { MoreCard } = await import("./MoreCard");
  const { useSourceStore } = await import("../../state/source-store");
  const { useAuthStore } = await import("../../state/auth-store");
  const { usePlanStore } = await import("../../state/plan-store");
  const { useMeterStore } = await import("../../state/meter-store");
  const wish = await import("../../state/wish-store");
  const s1 = "s1" as NonNullable<ReturnType<typeof useSourceStore.getState>["sourceId"]>;
  wish.makeWish(s1, false);
  wish.editWish(s1, { topic: "pricing" });
  useSourceStore.setState({ status: o.status ?? "shorts_ready", sourceId: s1 });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  usePlanStore.setState({ switchOn: true });
  useMeterStore.setState(o.metered === true ? { on: true, usage: USAGE, unused: null } : { on: null, usage: null, unused: null });
  if (o.mark !== false) {
    sessionStorage.setItem(KEY, JSON.stringify({ sourceId: "s1", at: 1 }));
  }
  const draw = (): Promise<void> => act(() => Promise.resolve(root.render(createElement(MoreCard))));
  await draw();
  return { draw, useSourceStore };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  sessionStorage.clear();
  localStorage.clear();
  asked.topics.length = 0;
  asked.marks.length = 0;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the list after a reload cut a request off (D-1108)", () => {
  it("without the mark: the list as before, no form and no sentence", async () => {
    await page({ mark: false });
    expect(find("more-form")).toBeNull();
    expect(find("more-cut")).toBeNull();
  });

  it("the form is open with the wish as it was, and one sentence says what happened; nothing is asked by itself", async () => {
    await page();
    expect((find("wish-topic") as HTMLInputElement | null)?.value).toBe("pricing");
    expect(find("more-cut")?.textContent).toBe("The page was reloaded while new shorts were being chosen. Press Make shorts to go on.");
    expect(asked.topics).toEqual([]);
  });

  it("only while requests are counted it says that the same request is not counted twice", async () => {
    await page({ metered: true });
    expect(find("more-cut")?.textContent).toBe(`${moreCard.cut} The same request is not counted twice.`);
  });

  it("'Make shorts' sends the wish once, and the reload's mark is gone before the new request sets its own", async () => {
    await page();
    await click("more-make");
    expect(asked).toEqual({ topics: ["pricing"], marks: [null] });
    await click("more-ask");
    expect(find("more-form")).not.toBeNull();
    expect(find("more-cut")).toBeNull();
  });

  it.each(["more-close", "more-pick"])("closing the form (%s) takes the mark and the sentence", async (button) => {
    await page();
    await click(button);
    expect(find("more-form")).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
    await click("more-ask");
    expect(find("more-cut")).toBeNull();
  });

  it("a list that is still being copied is not asked; once it is ready it is", async () => {
    const { useSourceStore } = await page({ status: "copying_parts" });
    expect(find("more-cut")).toBeNull();
    await act(() => Promise.resolve(useSourceStore.setState({ status: "preparing_shorts" })));
    expect(find("more-cut")).not.toBeNull();
  });
});
