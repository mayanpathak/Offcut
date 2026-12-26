// A picture taken in as the logo (v6.10implementation D-1126, §7.4): the refusals, the edges, the size. The browser's
// reading and drawing are faked (Node has neither); they are tried in Chrome by hand (P547's entry).

import { beforeEach, describe, expect, it } from "vitest";

import { OpfsError } from "../persistence/opfs";
import { createTakeLogo, filledBox, LOGO_MAX_BYTES, logoKind, logoSize, type OpenedLogo } from "./brand-logo-intake";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const bytes = (text: string): number[] => Array.from(text, (c) => c.charCodeAt(0));
const file = (head: number[], size = head.length): Blob => new Blob([new Uint8Array(head), new Uint8Array(Math.max(0, size - head.length))]);

/** A picture of `w` × `h`, empty but for `full`, whose pixels have `alpha`. */
function pixels(w: number, h: number, full: { x: number; y: number; w: number; h: number }, alpha = 255): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = full.y; y < full.y + full.h; y += 1) {
    for (let x = full.x; x < full.x + full.w; x += 1) {
      rgba[(y * w + x) * 4 + 3] = alpha;
    }
  }
  return rgba;
}

const m = { opened: [] as unknown[], written: [] as { path: string; png: Blob }[], closed: 0 };
let picture: Pick<OpenedLogo, "w" | "h" | "rgba" | "shrink"> | Error;
let refuse: Error | undefined;

const take = createTakeLogo({
  open: (blob) => {
    m.opened.push(blob);
    if (picture instanceof Error) {
      return Promise.reject(picture);
    }
    return Promise.resolve({
      ...picture,
      png: (box, size) => Promise.resolve(new Blob([JSON.stringify({ box, size })])),
      close: () => {
        m.closed += 1;
      },
    });
  },
  write: (path, png) => {
    if (refuse !== undefined) {
      return Promise.reject(refuse);
    }
    m.written.push({ path, png });
    return Promise.resolve();
  },
});

beforeEach(() => {
  Object.assign(m, { opened: [], written: [], closed: 0 });
  picture = { w: 400, h: 200, shrink: 1, rgba: pixels(400, 200, { x: 50, y: 40, w: 300, h: 90 }) };
  refuse = undefined;
});

describe("what a file is, by its first bytes", () => {
  it.each([
    ["a PNG", PNG, "picture"],
    ["a JPEG", [0xff, 0xd8, 0xff, 0xe0], "picture"],
    ["a WebP", [...bytes("RIFF"), 1, 2, 3, 4, ...bytes("WEBPVP8 ")], "picture"],
    ["another RIFF file", [...bytes("RIFF"), 1, 2, 3, 4, ...bytes("WAVE")], undefined],
    ["an SVG", bytes('<svg xmlns="http://www.w3.org/2000/svg">'), "svg"],
    ["an SVG after its XML line and a comment", bytes('<?xml version="1.0"?>\n<!-- made by hand -->\n<SVG width="1">'), "svg"],
    ["a GIF", bytes("GIF89a"), undefined],
    ["a page that names an svg", bytes("the word <svgs is not one"), undefined],
    ["nothing", [], undefined],
  ])("%s", (_, head, kind) => {
    expect(logoKind(new Uint8Array(head))).toBe(kind);
  });
});

describe("the edges and the size", () => {
  it("cuts the empty edges off; alpha 7 is empty, 8 is not", () => {
    const box = { x: 3, y: 2, w: 5, h: 4 };
    expect(filledBox(pixels(20, 10, box), { w: 20, h: 10 })).toEqual(box);
    expect(filledBox(pixels(20, 10, box, 8), { w: 20, h: 10 })).toEqual(box);
    expect(filledBox(pixels(20, 10, box, 7), { w: 20, h: 10 })).toBeUndefined();
    expect(filledBox(pixels(1, 1, { x: 0, y: 0, w: 1, h: 1 }), { w: 1, h: 1 })).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it.each([
    ["wide", 1000, 100, { w: 200, h: 20 }],
    ["square", 500, 500, { w: 72, h: 72 }],
    ["tall", 100, 1000, { w: 7, h: 72 }],
    ["the box's own shape", 400, 144, { w: 200, h: 72 }],
    ["smaller than the box: as it is", 40, 30, { w: 40, h: 30 }],
    ["the smallest", 1, 1, { w: 1, h: 1 }],
    ["a line: never thinner than a pixel", 5000, 2, { w: 200, h: 1 }],
  ])("%s", (_, w, h, size) => {
    expect(logoSize({ w, h })).toEqual(size);
  });
});

describe("takeLogo", () => {
  it("gives the logo its name and its size, and has written the file before it answers", async () => {
    const answer = await take(file(PNG));
    expect(answer).toEqual({ logo: { sha16: expect.stringMatching(/^[0-9a-f]{16}$/) as string, w: 200, h: 60 }, opaque: false });
    const sha16 = "logo" in answer ? answer.logo.sha16 : "";
    expect(m.written.map((w) => w.path)).toEqual([`brand/${sha16}.png`]);
    expect(JSON.parse((await m.written[0]?.png.text()) ?? "")).toEqual({ box: { x: 50, y: 40, w: 300, h: 90 }, size: { w: 200, h: 60 } });
    expect(m.closed).toBe(1);
    // The same picture is the same file.
    expect(await take(file(PNG))).toEqual(answer);
  });

  it("a picture that was read smaller keeps its own pixels' measure", async () => {
    // 4000 × 800 read at half its size; what is filled is 60 × 20 of its own pixels.
    picture = { w: 2000, h: 400, shrink: 0.5, rgba: pixels(2000, 400, { x: 10, y: 10, w: 30, h: 10 }) };
    expect(await take(file(PNG))).toMatchObject({ logo: { w: 60, h: 20 } });
  });

  it("says when nothing of it is transparent", async () => {
    picture = { w: 90, h: 30, shrink: 1, rgba: pixels(90, 30, { x: 0, y: 0, w: 90, h: 30 }) };
    expect(await take(file([0xff, 0xd8, 0xff, 0xe0]))).toMatchObject({ opaque: true });
  });

  it.each([
    ["an SVG", bytes("<svg>"), 5, "svg"],
    ["a file that is no picture", bytes("hello"), 5, "not_a_picture"],
    ["over 5 MB", PNG, LOGO_MAX_BYTES + 1, "too_large"],
  ])("refuses %s before anything is opened", async (_, head, size, refused) => {
    expect(await take(file(head, size))).toEqual({ refused });
    expect([m.opened, m.written]).toEqual([[], []]);
  });

  it("5 MB exactly is taken", async () => {
    expect(await take(file(PNG, LOGO_MAX_BYTES))).toHaveProperty("logo");
  });

  it("a file that only begins like a picture, and one with nothing in it", async () => {
    picture = new Error("could not be decoded");
    expect(await take(file(PNG))).toEqual({ refused: "not_a_picture" });
    picture = { w: 9, h: 9, shrink: 1, rgba: new Uint8ClampedArray(9 * 9 * 4) };
    expect(await take(file(PNG))).toEqual({ refused: "not_a_picture" });
    expect([m.written, m.closed]).toEqual([[], 1]);
  });

  it.each([
    ["no room", new OpfsError("quota", undefined), "no_room"],
    ["a device that refuses", new OpfsError("io", undefined), "failed"],
  ])("%s", async (_, error, refused) => {
    refuse = error;
    expect(await take(file(PNG))).toEqual({ refused });
  });
});
