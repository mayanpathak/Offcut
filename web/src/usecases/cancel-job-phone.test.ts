// App (docs/app D-1095): a cancel of an export that is still getting ready. On a phone its signal is aborted and no worker is
// asked, because none holds the job yet; on a computer nothing happens, as before the app.
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ cancelled: [] as string[], events: [] as unknown[] }));
vi.mock("../analytics/client", () => ({ track: (event: unknown) => m.events.push(event) }));
vi.mock("../workers/pool", () => ({ pool: { cancel: (kind: string) => { m.cancelled.push(kind); return Promise.resolve("idle"); } } }));

import { useExportStore } from "../state/export-store";
import { PHONE_OFF, setPhoneState } from "../state/phone-store";
import { cancelJob, signalFor } from "./cancel-job";

const now = (status: "gating" | "rendering" | "saving" | "idle") => { useExportStore.setState({ status }); };

beforeEach(() => {
  m.cancelled.length = 0;
  m.events.length = 0;
  setPhoneState(PHONE_OFF);
  useExportStore.setState(useExportStore.getInitialState(), true);
});

it("a computer: nothing is stopped, nobody is asked, nothing is counted", async () => {
  now("gating");
  const signal = signalFor("export");
  await cancelJob("export");
  expect([signal.aborted, m.cancelled, m.events, useExportStore.getState().status]).toEqual([false, [], [], "gating"]);
});

it("a phone: the signal at once, no worker, and one count when it has ended", async () => {
  setPhoneState({ phone: true, inApp: true });
  now("gating");
  const signal = signalFor("export");
  const done = cancelJob("export");
  expect([signal.aborted, m.events]).toEqual([true, []]);
  now("idle");
  await done;
  expect([m.cancelled, m.events]).toEqual([[], [{ name: "job_cancelled", props: { stage: "render_encode" } }]]);
});

it.each([false, true])("an export that draws is stopped as before, on a phone (%s) too", async (phone) => {
  setPhoneState({ phone, inApp: phone });
  now("rendering");
  const signal = signalFor("export");
  const done = cancelJob("export");
  now("idle");
  await done;
  expect([signal.aborted, m.cancelled, m.events.length]).toEqual([true, ["render"], 1]);
});

it("a file that is being saved is not stopped on a phone either", async () => {
  setPhoneState({ phone: true, inApp: true });
  now("saving");
  await cancelJob("export");
  expect([m.cancelled, m.events]).toEqual([[], []]);
});
