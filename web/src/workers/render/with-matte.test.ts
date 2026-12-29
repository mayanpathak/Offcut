// V6.11 (P600c; D-1197, D-1202, D-1203, §6.8): each picture of the title's time drawn with its own cutout, by its file and
// its time; and every fault puts the title in front for good, never for a frame. The session is a stand-in that keeps the
// scene's own rule: it stands behind while the scene that is set has cutouts.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EditState, OutMs, TimeMs } from "../../gen/domain";
import { packPlane, packPlanes } from "../bake/runs";
import type { WorkerState } from "./export-job";
import { titleStill } from "./preview-job";
import type { LoopSession } from "./with-assets";
import { afterGivenAgain, type BehindSession, type DrawnBehind, drewBehind, forgetCutouts, giveAgain, giveCutouts, lent, matteInExport, matteInPreview, settleBehind, titleBroke, titleInFront, titleStateOf, withoutBehind } from "./with-matte";

const files = vi.hoisted(() => new Map<string, Uint8Array>());
vi.mock("../../persistence/opfs", () => ({
  getFile: (path: string) => {
    const bytes = files.get(path);
    return bytes === undefined ? Promise.reject(new Error("gone")) : Promise.resolve({ arrayBuffer: () => Promise.resolve(bytes.slice().buffer) });
  },
}));

const [W, H] = [4, 2];
const PATH = "clips/x/room/title-1/title.bin";
/** Two files, 40 ms a picture; the cutout of picture n of file f is all of the level `f * 5 + n % 5`. */
const levelOf = (file: number, n: number): number => file * 5 + (n % 5);
const pictures = (file: number, from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ part: file, timeUs: (from + i) * 40_000, data: packPlane(new Uint8Array(W * H).fill(levelOf(file, from + i))) }));
const written = () => packPlanes({ width: W, height: H, files: ["a", "b"], frames: [...pictures(0, 0, 40), ...pictures(1, 10, 40)] });

const BEHIND: DrawnBehind = {
  path: PATH,
  spans: [
    { part: 0, fromUs: 0, toUs: 1_600_000 },
    { part: 1, fromUs: 400_000, toUs: 2_000_000 },
  ],
  grid: { w: 1, h: 1, at: [{ atMs: 125, cells: "80" }] },
};
const edit = (behind?: DrawnBehind): EditState => ({ style: "clean", ...(behind === undefined ? {} : { behind }) }) as unknown as EditState;

type Drawn = [string, number] | [string, number, number];
/** The title for 2 s of 3; file "a" for the first second, then "b" from its 400th millisecond. */
function stage(o: { ready?: boolean; throwsAt?: number; stitch?: number } = {}) {
  let scene = edit();
  const drawn: Drawn[] = [];
  const stitch = o.stitch ?? 1_000;
  const isOn = (): boolean => "behind" in scene;
  const session = {
    title_behind: () => (isOn() ? "behind" : "not_asked"),
    is_behind_at: (t: OutMs) => isOn() && t < 2_000,
    behind_ready: () => o.ready ?? true,
    frame_count: () => 90,
    source_at: (t: OutMs) => ({ at: t as number as TimeMs }),
    source_position: (t: TimeMs) => (t < stitch ? { path: "a", at: t } : { path: "b", at: (t - stitch + 400) as TimeMs }),
    render_frame: (frame: VideoFrame, t: OutMs) => void drawn.push([(frame as unknown as { name: string }).name, t]),
    render_behind: (frame: VideoFrame, cutout: Uint8Array, w: number, h: number, t: OutMs) => {
      expect([w, h, new Set(cutout).size]).toEqual([W, H, 1]);
      if (t === o.throwsAt) {
        throw new Error("Overlay");
      }
      drawn.push([(frame as unknown as { name: string }).name, t, (cutout[0] ?? 0) / 17]);
    },
  };
  const drop = vi.fn(() => {
    scene = withoutBehind(scene);
  });
  return { session: session as unknown as BehindSession & { render_frame: (frame: VideoFrame, t: OutMs) => void }, drawn, drop, set: async (e: EditState) => void (scene = await giveCutouts(e)), scene: () => scene };
}
const picture = (file: string, n: number): VideoFrame => ({ name: `${file}${String(n)}`, timestamp: n * 40_000 }) as unknown as VideoFrame;
/** The picture that is on screen at a time of the recording's clock, as the source has it. */
const pictureAt = (session: BehindSession, at: TimeMs): VideoFrame => {
  const where = session.source_position(at);
  return picture(where?.path ?? "", Math.floor(Number(where?.at) / 40));
};
const outputs = Array.from({ length: 90 }, (_, n) => Math.floor((n * 1000) / 30) as OutMs);

beforeEach(() => {
  forgetCutouts();
  files.clear();
  files.set(PATH, written());
});

describe("before a scene", () => {
  it("an edit without a title behind is the same object, and nothing is asked of the session", async () => {
    const plain = edit();
    expect(await giveCutouts(plain)).toBe(plain);
    const never = new Proxy({}, { get: () => expect.fail("asked") }) as BehindSession & LoopSession;
    const given = { session: never, source: {} as never };
    settleBehind(never, () => expect.fail("dropped"));
    expect([matteInPreview(never, given, vi.fn()), matteInExport(never, given, vi.fn())]).toEqual([given, given]);
    expect(drewBehind(never, picture("a", 0), 0 as OutMs, vi.fn())).toBe(false);
    expect(titleInFront()).toEqual({});
  });

  it.each([
    ["gone", undefined],
    ["damaged", new Uint8Array(500).fill(7)],
    ["cut short", written().slice(0, -5)],
    ["empty", packPlanes({ width: W, height: H, files: ["a"], frames: [] })],
  ])("a file that is %s: the title in front, and an export is told so", async (_, bytes) => {
    files.delete(PATH);
    if (bytes !== undefined) {
      files.set(PATH, bytes);
    }
    const given = await giveCutouts(edit(BEHIND));
    expect(given).toEqual(edit());
    expect(titleInFront()).toEqual({ titleInFront: true });
    // It is tried once more for an export, and read then if it can be.
    expect(await giveAgain(given)).toEqual(edit());
    files.set(PATH, written());
    expect(await giveAgain(given)).toEqual(edit(BEHIND));
    expect(titleInFront()).toEqual({});
    // The scene that is kept has it in front still, so the next export has to read it again, or say so.
    afterGivenAgain();
    expect(titleInFront()).toEqual({ titleInFront: true });
    expect(await giveAgain(given)).toEqual(edit(BEHIND));
  });

  it("the same file is read once for many scenes, another one again", async () => {
    await giveCutouts(edit(BEHIND));
    files.delete(PATH);
    expect(await giveCutouts(edit(BEHIND))).toEqual(edit(BEHIND));
    expect(await giveCutouts(edit({ ...BEHIND, path: "other" }))).toEqual(edit());
  });
});

it("cutouts made anew at the same path are read anew", async () => {
  await giveCutouts(edit(BEHIND));
  files.set(PATH, new Uint8Array(9));
  expect(await giveCutouts(edit({ ...BEHIND, spans: [{ part: 0, fromUs: 0, toUs: 5 }] }))).toEqual(edit());
});

it("lent for one still, the scene's own are there again, also after a throw", async () => {
  const { session, drawn, drop, set } = stage();
  await set(edit(BEHIND));
  files.set("other", packPlanes({ width: W, height: H, files: ["a", "b"], frames: [{ part: 0, timeUs: 0, data: packPlane(new Uint8Array(W * H).fill(9)) }] }));
  const other = async (): Promise<never> => {
    await giveCutouts(edit({ ...BEHIND, path: "other" }));
    drewBehind(session, picture("a", 0), 0 as OutMs, drop);
    throw new Error("lost");
  };
  await expect(lent(other)).rejects.toThrow("lost");
  drewBehind(session, picture("a", 3), 120 as OutMs, drop);
  await expect(lent(() => giveCutouts(edit({ ...BEHIND, path: "gone" })))).resolves.toEqual(edit());
  expect([drawn, titleInFront()]).toEqual([[["a0", 0, 9], ["a3", 120, 3]], {}]);
});

describe("the seconds that were cut out", () => {
  it("cover the title: it stays behind", async () => {
    const { session, drop, set } = stage();
    await set(edit(BEHIND));
    settleBehind(session, drop);
    expect([drop.mock.calls.length, session.title_behind()]).toEqual([0, "behind"]);
  });

  it.each([
    ["the short was cut anew and shows other ones", { stitch: 1_700 }, BEHIND],
    ["a file was not cut", {}, { ...BEHIND, spans: BEHIND.spans.slice(0, 1) }],
  ])("%s: in front, for its whole time, and that is no fault of an export", async (_, o, behind) => {
    const { session, drop, set, scene } = stage(o);
    await set(edit(behind));
    settleBehind(session, drop);
    expect(drop).toHaveBeenCalledOnce();
    expect(scene()).toEqual(edit());
    expect(titleInFront()).toEqual({});
  });

  it("the device refused the pass: in front, and an export says so", async () => {
    const { session, drop, set, scene } = stage({ ready: false });
    await set(edit(BEHIND));
    settleBehind(session, drop);
    expect([scene(), titleInFront()]).toEqual([edit(), { titleInFront: true }]);
    // It is not asked again for the export: the device will not change its mind.
    expect(await giveAgain(scene())).toBe(scene());
  });
});

describe("a loop", () => {
  it("the export: each picture with its own cutout, over a stitch, and past the title the plain call", async () => {
    const { session, drawn, drop, set } = stage();
    await set(edit(BEHIND));
    const order: string[] = [];
    const source = { frameAtBlocking: (at: TimeMs, lateUs?: number) => (order.push(`${String(at)} ${String(lateUs)}`), Promise.resolve(pictureAt(session, at))), rewind: () => void order.push("rewound") };
    const given = matteInExport(session, { session, source: source }, drop);
    given.source.rewind();
    for (const t of outputs) {
      given.session.render_frame(await given.source.frameAtBlocking(t as number as TimeMs, 333), t);
    }
    expect(given.session.frame_count()).toBe(90);
    expect(order.slice(0, 2)).toEqual(["rewound", "0 333"]);
    const want = outputs.map((t): Drawn => {
      const [file, n] = t < 1_000 ? [0, Math.floor(t / 40)] : [1, Math.floor((t - 600) / 40)];
      const name = `${file === 0 ? "a" : "b"}${String(n)}`;
      return t < 2_000 ? [name, t, levelOf(file, n)] : [name, t];
    });
    expect(drawn).toEqual(want);
    expect(drop).not.toHaveBeenCalled();
  });

  it("the preview: a picture of the part before, drawn late past the stitch, keeps the cutout of its own file", async () => {
    const { session, drawn, drop, set } = stage();
    await set(edit(BEHIND));
    // The source has nothing for the first two asks after the stitch: the loop draws what it has.
    const held = { frame: null as VideoFrame | null };
    const source = { frameAt: (at: TimeMs) => (at >= 1_000 && at < 1_060 ? null : pictureAt(session, at)), takeJoinStalls: () => 7 };
    const given = matteInPreview(session, { session, source }, drop);
    expect(given.source.takeJoinStalls()).toBe(7);
    for (const t of outputs.slice(28, 34)) {
      held.frame = given.source.frameAt(t as number as TimeMs) ?? held.frame;
      given.session.render_frame(held.frame as VideoFrame, t);
    }
    // Pictures 23 and 24 of "a" (levels 3 and 4), and never picture 24's time in "b".
    expect(drawn).toEqual([
      ["a23", 933, 3],
      ["a24", 966, 4],
      ["a24", 1_000, 4],
      ["a24", 1_033, 4],
      ["b11", 1_066, 6],
      ["b12", 1_100, 7],
    ]);
  });

  it("a picture between two cutouts takes the nearest, one far from all the last that was drawn", async () => {
    const { session, drawn, drop, set } = stage();
    await set(edit(BEHIND));
    const at = (us: number): VideoFrame => ({ name: "x", timestamp: us }) as unknown as VideoFrame;
    for (const us of [78_000, 101_000, 9_000_000]) {
      expect(drewBehind(session, at(us), 0 as OutMs, drop, "a")).toBe(true);
    }
    expect(drawn.map(([, , level]) => level)).toEqual([2, 3, 3]);
    expect(drop).not.toHaveBeenCalled();
    // Nothing of that file at all.
    expect(drewBehind(session, at(0), 0 as OutMs, drop, "c")).toBe(false);
    expect([drop.mock.calls.length, titleInFront()]).toEqual([1, { titleInFront: true }]);
  });

  it("a draw that throws: that picture and all after it are drawn as ever, once each, and the file is not kept", async () => {
    const { session, drawn, drop, set, scene } = stage({ throwsAt: 500 });
    await set(edit(BEHIND));
    const source = { frameAtBlocking: (at: TimeMs) => Promise.resolve(pictureAt(session, at)), rewind: () => undefined };
    const given = matteInExport(session, { session, source: source }, drop);
    for (const t of outputs) {
      given.session.render_frame(await given.source.frameAtBlocking(t as number as TimeMs), t);
    }
    expect(drawn.map(([, t]) => t)).toEqual(outputs);
    expect(drawn.filter((one) => one.length === 3).every(([, t]) => t < 500)).toBe(true);
    expect(drawn.find(([, t]) => t === 500)).toHaveLength(2);
    expect([drop.mock.calls.length, scene(), titleInFront()]).toEqual([1, edit(), { titleInFront: true }]);
    // The export begins again with it in front: the cutouts are not tried a second time.
    expect(titleBroke()).toBe(true);
    expect(await giveAgain(scene())).toBe(scene());
    afterGivenAgain();
    expect([titleBroke(), titleInFront()]).toEqual([false, { titleInFront: true }]);
  });
});

it("where the title stands: the scene's word, or what took it to the front here", async () => {
  const states: string[] = [];
  const say = (session: BehindSession): void => void states.push(titleStateOf(session));
  const fine = stage();
  say(fine.session);
  await fine.set(edit(BEHIND));
  say(fine.session);
  const refused = stage({ ready: false });
  await refused.set(edit(BEHIND));
  settleBehind(refused.session, refused.drop);
  say(refused.session);
  const other = stage({ stitch: 1_700 });
  await other.set(edit(BEHIND));
  settleBehind(other.session, other.drop);
  say(other.session);
  files.clear();
  await other.set(edit({ ...BEHIND, path: "gone" }));
  say(other.session);
  const close = { title_behind: () => "too_close" } as unknown as BehindSession;
  files.set(PATH, written());
  await giveCutouts(edit(BEHIND));
  say(close);
  expect(states).toEqual(["not_asked", "behind", "refused", "other_seconds", "unreadable", "too_close"]);
});

describe("a pause", () => {
  it("draws the picture of its place with its cutout, the file asked by the time", async () => {
    const { session, drawn, drop, set } = stage();
    await set(edit(BEHIND));
    expect(drewBehind(session, picture("b", 12), 1_100 as OutMs, drop)).toBe(true);
    expect(drewBehind(session, picture("b", 40), 2_300 as OutMs, drop)).toBe(false);
    expect(drawn).toEqual([["b12", 1_100, 7]]);
  });
});

// P600b (D-1203): the still for somebody on Free. The worker around it is a stand-in, as `thumbnail-look.test.ts` has it.
describe("the still with the title behind", () => {
  function around(o: { throwsAt?: number; state?: string } = {}) {
    const did: string[] = [];
    let isBehind = false;
    const session = {
      frame_count: () => 90,
      source_at: (t: number) => ({ at: t }),
      source_position: (t: number) => ({ path: "a", at: t }),
      title_behind: () => (isBehind ? (o.state ?? "behind") : "not_asked"),
      is_behind_at: (t: number) => isBehind && o.state === undefined && t < 1_500,
      behind_ready: () => true,
      attach_canvas: (canvas: { name?: string; width: number }) => void did.push(`canvas ${canvas.name ?? String(canvas.width)}`),
      set_scene: ({ edit: given, profile }: { edit: object; profile: { width: number } }) => {
        isBehind = "behind" in given;
        did.push(`scene ${isBehind ? "behind" : "as it was"} ${String(profile.width)}`);
      },
      render_behind: () => {
        if (o.throwsAt !== undefined) {
          throw new Error("Overlay");
        }
        did.push("drawn behind");
      },
      render_frame: () => void did.push("drawn"),
    };
    const state = { session, downscaled: false, api: { previewProfile: () => ({ width: 540, height: 960 }) }, source: { frameAtBlocking: () => Promise.resolve(picture("a", 25)), whileSessionHeld: <T>(f: () => T) => Promise.resolve(f()) } };
    const w = { opened: () => state, open: () => state, scene: () => ({ edit: edit() }), previewCanvas: () => ({ name: "the player's" }), dropBehind: () => expect.fail("the scene of the page was changed") } as unknown as WorkerState;
    return { did, w };
  }
  const BACK = ["scene as it was 540", "canvas the player's", "drawn"];
  const still = (w: WorkerState, behind = BEHIND) => titleStill({ atMs: 1_000, behind }, w);
  beforeEach(() => {
    vi.stubGlobal("OffscreenCanvas", class {
      constructor(readonly width: number) {}
      transferToImageBitmap = () => "a still";
    });
  });

  it("is drawn on a canvas of its own, and everything is as it was after it", async () => {
    const { did, w } = around();
    expect(await still(w)).toBe("a still");
    expect(did).toEqual(["scene behind 360", "canvas 360", "drawn behind", ...BACK]);
  });

  it("where it cannot stand behind, why; everything is as it was", async () => {
    const close = around({ state: "too_close" });
    expect(await still(close.w)).toBe("too_close");
    expect(close.did.slice(-3)).toEqual(BACK);
    const gone = around();
    expect(await still(gone.w, { ...BEHIND, path: "gone" })).toBe("unreadable");
    expect(gone.did.slice(-3)).toEqual(BACK);
    const refused = around({ throwsAt: 0 });
    expect(await still(refused.w)).toBe("refused");
    expect(refused.did.slice(-3)).toEqual(BACK);
  });
});
