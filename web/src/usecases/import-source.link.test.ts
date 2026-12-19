// The one thing that a pasted link changes in `dropSource` (docs/link D-810, P379): the route its file is given.

import { beforeEach, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";

const world = vi.hoisted(() => ({ features: { long_video: true, high_res: true, finished_look: true, link_source: true }, asked: [] as [string, object][] }));
const HOUR = { duration: 3_600_000 } as SourceInfo;
vi.mock("../config/features", () => ({ FEATURES: world.features }));
vi.mock("../workers/pool", () => {
  // As the core answers for an hour: a link's is long, a dropped one is refused.
  const route = (name: string, answer: object) => (ask: object) => {
    world.asked.push([name, ask]);
    return Promise.resolve(answer);
  };
  const refused = { rejected: "REJECT_DURATION" };
  return {
    pool: { media: { routeFile: route("routeFile", refused), routeConvertFile: route("routeConvertFile", refused), routeLinkFile: route("routeLinkFile", { long: HOUR }) } },
    WorkerCallError: class extends Error {},
  };
});
vi.mock("../persistence/clips-repo", () => ({ hashPrefix: () => Promise.resolve("hash") }));
vi.mock("../persistence/opfs", () => ({ freeBytes: () => Promise.resolve(100e9) }));
vi.mock("../persistence/sources-repo", () => ({}));
vi.mock("../state/cloud-store", () => ({ settledAvailability: () => Promise.resolve("available") }));
vi.mock("./run-source-pipeline", () => ({ runSourcePipeline: () => Promise.resolve() }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-shorts", () => ({ gateAllowance: () => Promise.resolve(null) }));
const { dropSource } = await import("./import-source");
const { useSourceStore } = await import("../state/source-store");
const { useAuthStore } = await import("../state/auth-store");
const { useCapabilityStore } = await import("../state/capability-store");

const file = new File([new Uint8Array(8)], "never-read.mp4");

beforeEach(() => {
  world.features.link_source = true;
  world.features.finished_look = true;
  world.asked.length = 0;
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
  useCapabilityStore.setState({ status: "supported" });
  useAuthStore.setState({ status: "signed_in" });
});

it("an hour from a link waits at the gate", async () => {
  expect(await dropSource(file, "link")).toBe("gated");
  expect(world.asked).toEqual([["routeLinkFile", { file, flags: { long_video: true, high_res: true, hdr_ok: false }, accept: { opus: undefined } }]]);
  expect(useSourceStore.getState()).toMatchObject({ status: "gated", info: HOUR, gate: { reason: "ready" } });
});

it("the same hour dropped is refused, by today's route", async () => {
  expect(await dropSource(file)).toBe("rejected");
  world.features.finished_look = false;
  expect(await dropSource(file)).toBe("rejected");
  expect(world.asked.map(([name]) => name)).toEqual(["routeConvertFile", "routeFile"]);
  expect(useSourceStore.getState().rejected).toBe("REJECT_DURATION");
});

it("with the flag off a link has no route of its own", async () => {
  world.features.link_source = false;
  expect(await dropSource(file, "link")).toBe("rejected");
  expect(world.asked.map(([name]) => name)).toEqual(["routeConvertFile"]);
});
