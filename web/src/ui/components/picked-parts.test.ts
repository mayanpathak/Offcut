// @vitest-environment jsdom
// V6.9 P447 (plan D-932, §12 "On the card", "In the editor"): what a hand-picked short says of itself. On its
// card: "Picked by you" in the why line, and not the rules' label. In the editor: the Regenerate button reads
// "Improve with AI", with one line of what it does, while the open row is `picked` and the clip's stored plan is
// still the marker; when either is not known, and with `shorts_control` off, today's label. The real
// `ShortCard.tsx`, `LatePlan.tsx`, `PlanItemList.tsx`; the plan store as a map.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pickerCopy } from "../../copy/control";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import type { EditPlan } from "../../gen/domain";
import type { ListedShort } from "../../state/shorts-store";

/** A plan record as the plan store keeps one. */
type PlanRecord = { plan: EditPlan; source: "model" | "rules"; requestedAt: number; catalog: number };

const world = vi.hoisted(() => ({ control: true, look: true, plans: new Map<unknown, PlanRecord>(), regenerated: 0 }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperties({ ...real.FEATURES, director: true, long_video: true, ai_plan: true }, { shorts_control: { get: () => world.control }, finished_look: { get: () => world.look } }),
  };
});
vi.mock("../../persistence/plans-repo", () => ({
  get: (clipId: unknown) => Promise.resolve(world.plans.get(clipId)),
  put: (clipId: unknown, record: PlanRecord) => Promise.resolve(void world.plans.set(clipId, record)),
  remove: (clipId: unknown) => Promise.resolve(void world.plans.delete(clipId)),
}));
vi.mock("../../usecases/regenerate-plan", () => ({
  regeneratePlan: () => {
    world.regenerated += 1;
    return Promise.resolve({ ok: true });
  },
  tryLatePlan: () => Promise.resolve(),
  stopLatePlan: () => undefined,
  takeOfferedPlan: () => Promise.resolve(),
}));
vi.mock("../../usecases/prepare-shorts", () => ({ markShortRow: vi.fn() }));
vi.mock("../../usecases/run-source-pipeline", () => ({ retryShortAt: vi.fn() }));
vi.mock("../../usecases/short-poster", () => ({ posterUrl: () => Promise.resolve(undefined) }));

const { cardView, ShortCard } = await import("./ShortCard");
const { RegeneratePlanLook } = await import("./LatePlan");
const { markRulesPlan } = await import("../../usecases/rules-plan");
const { useShortsStore } = await import("../../state/shorts-store");
const { useClipStore } = await import("../../state/clip-store");
const { usePlanStore } = await import("../../state/plan-store");
const { useMeterStore } = await import("../../state/meter-store");

const CLIP = "clip-picked" as never;
function row(more: Partial<ListedShort> = {}): ListedShort {
  return {
    sourceId: "s1",
    shortId: 3,
    clipId: CLIP,
    state: "ready",
    kept: false,
    deleted: false,
    spec: { id: 3, title: "My own title", why: "", style: "story", assembly: { parts: [{ src: { start: 40_000, end: 70_000 }, role: "body" }] }, ranges: [], source: { kind: "rules" } },
    ...more,
  } as unknown as ListedShort;
}

let host: HTMLDivElement;
let root: Root;
const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
/** Lets the lazy file, the three imports and the store's answer settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}
async function draw(element: ReturnType<typeof createElement>): Promise<void> {
  await act(async () => {
    root.render(element);
    await Promise.resolve();
  });
  await settle();
}
/** The short open in the editor. */
function opened(picked: boolean, plan: object = { items: [{ id: "1" }] }): void {
  useShortsStore.getState().setRows("s1" as never, [row(picked ? { picked: true } : {})]);
  useShortsStore.getState().setOpen(3);
  useClipStore.setState({ status: "ready", clipId: CLIP, plan: plan as EditPlan });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  world.control = true;
  world.look = true;
  world.plans.clear();
  world.regenerated = 0;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  usePlanStore.setState({ switchOn: true });
  useMeterStore.setState({ on: null, usage: null, unused: null });
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  host.remove();
  useShortsStore.getState().clear();
  useClipStore.setState(useClipStore.getInitialState(), true);
});

describe("a hand-picked short's card (D-932)", () => {
  it("cardView: picked, and not a rules' pick; a row without the mark is as it was", () => {
    expect(cardView(row({ picked: true }))).toMatchObject({ picked: true, rules: false, why: "" });
    const plain = cardView(row());
    expect(plain.rules).toBe(true);
    expect("picked" in plain).toBe(false);
  });

  it("says 'Picked by you' in the why line, and not 'Picked without AI'", async () => {
    await draw(createElement("ul", null, createElement(ShortCard, { row: row({ picked: true }), onOpen: () => undefined, opening: false })));
    // The line's file is the list's block, fetched by `lazy()`: it takes its time here.
    for (let i = 0; i < 200 && find("short-picked") === null; i += 1) {
      await act(() => new Promise((resolve) => setTimeout(resolve, 25)));
    }
    expect(find("short-picked")?.textContent).toBe(pickerCopy.onCard);
    expect(pickerCopy.onCard).toBe("Picked by you");
    expect(find("short-rules")).toBeNull();
    expect(host.textContent).not.toContain(shortsCopy.card.rules);
  });

  it("a rules' short that nobody picked keeps today's label", async () => {
    await draw(createElement("ul", null, createElement(ShortCard, { row: row(), onOpen: () => undefined, opening: false })));
    expect(find("short-picked")).toBeNull();
    expect(find("short-rules")?.textContent).toBe(shortsCopy.card.rules);
  });
});

describe("'Improve with AI' in the editor (D-932, AB-10)", () => {
  const button = (): HTMLElement | null => find("regenerate-plan");

  it("a picked short whose plan is still the marker: the label and what it does", async () => {
    await markRulesPlan(CLIP);
    opened(true);
    await draw(createElement(RegeneratePlanLook));
    expect(button()?.textContent).toBe(pickerCopy.improve);
    expect(pickerCopy.improve).toBe("Improve with AI");
    expect(find("improve-hint")?.textContent).toBe("Adds emoji, zooms and a hook.");
  });

  it("with the meter on the line also says what it uses", async () => {
    useMeterStore.setState({ on: true });
    await markRulesPlan(CLIP);
    opened(true);
    await draw(createElement(RegeneratePlanLook));
    expect(find("improve-hint")?.textContent).toBe("Adds emoji, zooms and a hook. Uses 1 AI styling.");
  });

  it("pressed, it is today's regeneratePlan, once; with the AI's plan in, the label is today's again", async () => {
    await markRulesPlan(CLIP);
    opened(true);
    await draw(createElement(RegeneratePlanLook));
    await act(() => Promise.resolve(button()?.click()));
    expect(world.regenerated).toBe(1);
    // What regeneratePlan does on success: the record is the model's, and the clip's plan is another.
    world.plans.set(CLIP, { plan: { items: [{ id: "7" }] } as unknown as EditPlan, source: "model", requestedAt: 1, catalog: 2 });
    await act(() => Promise.resolve(useClipStore.setState({ plan: { items: [{ id: "7" }] } as unknown as EditPlan })));
    await settle();
    expect(button()?.textContent).toBe(messages.plan.regenerate);
    expect(find("improve-hint")).toBeNull();
  });

  it.each([
    ["the open row is not picked", false, true],
    ["the stored plan is not the marker", true, false],
  ])("today's label when %s", async (_name, picked, marker) => {
    if (marker) await markRulesPlan(CLIP);
    opened(picked);
    await draw(createElement(RegeneratePlanLook));
    expect(button()?.textContent).toBe(messages.plan.regenerate);
    expect(find("improve-hint")).toBeNull();
  });

  it("today's label when the open row is not known (a reload inside the editor)", async () => {
    await markRulesPlan(CLIP);
    useClipStore.setState({ status: "ready", clipId: CLIP, plan: { items: [] } as unknown as EditPlan });
    await draw(createElement(RegeneratePlanLook));
    expect(button()?.textContent).toBe(messages.plan.regenerate);
  });

  it("with the control off nothing of it is asked: today's label", async () => {
    world.control = false;
    await markRulesPlan(CLIP);
    opened(true);
    await draw(createElement(RegeneratePlanLook));
    expect(button()?.textContent).toBe(messages.plan.regenerate);
    expect(find("improve-hint")).toBeNull();
  });
});
