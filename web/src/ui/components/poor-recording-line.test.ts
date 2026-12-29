// @vitest-environment jsdom
// V6.11 P566 (D-1167, DC-91): the quiet line stands in the processing card and above Start, only for a poor recording.

import { act, createElement, type FunctionComponent } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { poorRecording } from "../../copy/control";
import type { ClipInfo } from "../../gen/domain";
import { type ClipState, useClipStore } from "../../state/clip-store";
import { useSourceStore } from "../../state/source-store";

const fake = vi.hoisted((): { poor: Record<string, boolean>; asked: string[] } => ({ poor: {}, asked: [] }));
vi.mock("../../usecases/poor-recording", () => ({
  poorDrop: (clipId: string) => {
    fake.asked.push(clipId);
    return Promise.resolve(fake.poor[clipId] === true);
  },
}));
vi.mock("../../usecases/cancel-job", () => ({ cancelJob: vi.fn() }));
vi.mock("../../usecases/import-clip", () => ({ dismissClip: vi.fn() }));
vi.mock("../../usecases/run-pipeline", () => ({ runPipeline: vi.fn() }));
vi.mock("../../usecases/import-source", () => ({ startSource: vi.fn() }));
vi.mock("./ProcessingFeed", () => ({ ProcessingFeed: () => null }));
vi.mock("./AllowanceLine", () => ({ AllowanceText: () => null, AllowanceOffers: () => null }));

const { ProcessingCard } = await import("./ProcessingCard");
const { SourceGate } = await import("./SourceGate");

type Id = NonNullable<ClipState["clipId"]>;
const ONE = "one" as unknown as Id;
const TWO = "two" as unknown as Id;
const INFO = { display_width: 640, display_height: 360, duration: 60_000 } as ClipInfo;
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const line = () => host.querySelector('[data-testid="poor-recording"]');
async function show<P extends object>(component: FunctionComponent<P>, props: P): Promise<void> {
  await act(() => Promise.resolve(root.render(createElement(component, props))));
}

describe("the line for a very poor recording", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    fake.poor = {};
    fake.asked.length = 0;
    host = document.createElement("div");
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(() => Promise.resolve(root.unmount()));
    useClipStore.setState(useClipStore.getInitialState(), true);
    useSourceStore.getState().clear();
  });

  it("the processing card: a poor clip has it, the next clip does not", async () => {
    fake.poor = { one: true };
    useClipStore.setState({ status: "processing", clipId: ONE, clipInfo: INFO });
    await show(ProcessingCard, { cancelled: false });
    expect(line()?.textContent).toBe(poorRecording);
    await act(() => Promise.resolve(useClipStore.setState({ clipId: TWO, clipInfo: { ...INFO } })));
    expect(line()).toBeNull();
    expect(fake.asked).toEqual(["one", "two"]);
  });

  it("the processing card asks nothing before the clip's facts are known", async () => {
    useClipStore.setState({ status: "importing", clipId: ONE });
    await show(ProcessingCard, { cancelled: false });
    expect(line()).toBeNull();
    expect(fake.asked).toEqual([]);
  });

  it("the gate: above Start, and nobody is stopped", async () => {
    useSourceStore.setState({ gate: { reason: "ready" }, poor: true });
    await show(SourceGate, { onSignIn: vi.fn() });
    const start = host.querySelector('[data-testid="source-start"]');
    expect(line()?.textContent).toBe(poorRecording);
    expect(start).not.toBeNull();
    expect((start as HTMLButtonElement).disabled).toBe(false);
    expect(line()?.compareDocumentPosition(start as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("the gate: a good recording, and a gate that is not at Start, have none", async () => {
    useSourceStore.setState({ gate: { reason: "ready" }, poor: false });
    await show(SourceGate, { onSignIn: vi.fn() });
    expect(line()).toBeNull();
    await act(() => Promise.resolve(useSourceStore.setState({ gate: { reason: "signed_out" }, poor: true })));
    expect(line()).toBeNull();
  });

  it("the store forgets it with the rest", () => {
    useSourceStore.setState({ poor: true });
    useSourceStore.getState().clear();
    expect(useSourceStore.getState().poor).toBe(false);
  });
});
