// App (D-1257): a new clip starts with its filler words out; off stays off for the next one; "Back to recommended" is on.
import { beforeEach, expect, it, vi } from "vitest";

const kept = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../persistence/db", async (real) => ({
  ...(await real<typeof import("../persistence/db")>()),
  metaGet: (key: string) => Promise.resolve(kept.get(key)),
  metaSet: (key: string, value: unknown) => { kept.set(key, value); return Promise.resolve(); },
  metaDelete: (key: string) => { kept.delete(key); return Promise.resolve(); },
}));

vi.mock("../config/features", async (real) => {
  const mod = await real<typeof import("../config/features")>();
  return { ...mod, FEATURES: { ...mod.FEATURES, cuts: true } };
});

import { useClipStore } from "../state/clip-store";
import { useCutsOffStore } from "../state/plan-store";
import { isNewEdit, rememberFillers, resetFillers, startFillers } from "./filler-default";
import { startShortEdit } from "./start-short";

const ON = { cuts: true };
const fillers = () => useClipStore.getState().edit.filler_cuts;

beforeEach(() => {
  kept.clear();
  useClipStore.setState({ ...useClipStore.getInitialState() }, true);
  useCutsOffStore.setState({ ...useCutsOffStore.getInitialState() }, true);
});

it("nothing remembered: on", async () => {
  await startFillers(ON);
  expect(fillers()).toBe(true);
});

it("turned off once, the next clip starts with it off, and its edit is written as before", async () => {
  await rememberFillers(false, ON);
  const before = useClipStore.getState().edit;
  await startFillers(ON);
  expect(useClipStore.getState().edit).toBe(before);
  await resetFillers(ON);
  await startFillers(ON);
  expect(fillers()).toBe(true);
});

it("something else under the key reads as nothing remembered", async () => {
  kept.set("fillerDefault", "no");
  await startFillers(ON);
  expect(fillers()).toBe(true);
});

it("without the flag, or with the cuts off for development, nothing is set, read or kept", async () => {
  await rememberFillers(false, { cuts: false });
  expect(kept.size).toBe(0);
  await startFillers({ cuts: false });
  useCutsOffStore.setState({ cutsOff: true });
  await startFillers(ON);
  expect(fillers()).toBeUndefined();
});

it("a clip that has its settings is not a new one", () => {
  const { edit } = useClipStore.getState();
  expect(isNewEdit(edit)).toBe(true);
  expect(isNewEdit({ ...edit, sound: { music: true, effects: true } })).toBe(false);
  expect(isNewEdit({ ...edit, filler_cuts: true })).toBe(false);
});

it("a short made from a long video starts the same way, and one that runs again keeps its own", async () => {
  await startShortEdit({ finished_look: true });
  expect(fillers()).toBe(true);
  useClipStore.setState(({ edit }) => ({ edit: { ...edit, filler_cuts: undefined, sound: { music: true, effects: true } } }) as never);
  await startShortEdit({ finished_look: true });
  expect(fillers()).toBeUndefined();
});
