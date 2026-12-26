// App (P476): HDR taken in phone mode only, and this phone's video hardware asked before anything is paid for.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHONE_OFF, setPhoneState } from "../state/phone-store";
import { type Filmed, hdrOk, phoneRefusal } from "./phone-video";

const sound = vi.hoisted(() => ({ made: 0, fails: false }));
vi.mock("../workers/pool", () => ({
  pool: {
    audio: {
      mixVersion: () => {
        sound.made += 1;
        return sound.fails ? Promise.reject(new Error("no room")) : Promise.resolve(1);
      },
    },
  },
}));

type Asked = { codec: string; codedWidth: number; codedHeight: number; hardwareAcceleration: string };
const asked: Asked[] = [];
/** The phone's hardware: what it says no to. */
let no: (a: Asked) => boolean = () => false;
const large = (a: Asked) => Math.max(a.codedWidth, a.codedHeight) > 1920;

const HEVC = "hvc1.1.6.L123.B0";
const TEN = "hvc1.2.4.L123.B0";
const file = (codec: string, width = 1080, height = 1920, rotation = "r0") =>
  ({ video_codec_string: codec, display_width: width, display_height: height, rotation }) as unknown as Filmed;

beforeEach(() => {
  asked.length = 0;
  Object.assign(sound, { made: 0, fails: false });
  no = () => false;
  setPhoneState({ phone: true, inApp: false });
  vi.stubGlobal("VideoDecoder", {
    isConfigSupported: (a: Asked) => {
      asked.push(a);
      return Promise.resolve({ supported: !no(a) });
    },
  });
});
afterEach(() => {
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

describe("hdrOk", () => {
  it("in phone mode by the constant, and never on a computer", () => {
    expect([hdrOk(), hdrOk("refused")]).toEqual([true, false]);
    setPhoneState(PHONE_OFF);
    expect(hdrOk()).toBe(false);
  });
});

describe("phoneRefusal", () => {
  it("asks for the phone's own hardware, at the size the file is stored in", async () => {
    expect(await phoneRefusal(file(HEVC, 2160, 3840, "r90"))).toBeUndefined();
    expect(asked).toEqual([{ codec: HEVC, codedWidth: 3840, codedHeight: 2160, hardwareAcceleration: "prefer-hardware" }]);
  });
  it.each([
    ["4K in H.264", file("avc1.640033", 2160, 3840), large, "REJECT_RESOLUTION"],
    ["4K in HEVC", file(HEVC, 3840, 2160), large, "REJECT_RESOLUTION"],
    ["4K in HDR, on a phone that plays HDR in Full HD", file(TEN, 2160, 3840), large, "REJECT_RESOLUTION"],
    ["4K in HDR, on a phone that plays none", file(TEN, 2160, 3840), () => true, "REJECT_HDR"],
    ["HDR, on a phone that plays none", file(TEN), () => true, "REJECT_HDR"],
    ["HEVC, on a phone that plays none", file(HEVC), () => true, "REJECT_HEVC"],
  ])("%s", async (_what, given, hardwareSaysNo, why) => {
    no = hardwareSaysNo;
    expect(await phoneRefusal(given)).toBe(why);
  });
  it("Full HD in H.264 is not asked again, and a question that fails refuses nothing", async () => {
    expect(await phoneRefusal(file("avc1.640028"))).toBeUndefined();
    expect(asked).toHaveLength(0);
    vi.stubGlobal("VideoDecoder", { isConfigSupported: () => Promise.reject(new TypeError("no")) });
    expect(await phoneRefusal(file(TEN))).toBeUndefined();
  });
  it("on a computer nothing is asked", async () => {
    setPhoneState(PHONE_OFF);
    no = () => true;
    expect(await phoneRefusal(file(TEN, 2160, 3840))).toBeUndefined();
    expect(asked).toHaveLength(0);
  });
});

describe("the sound engine first (D-1085)", () => {
  const h264 = file("avc1.640028");
  it("is made on a 32-bit phone once the video is taken, and a failure stops nothing", async () => {
    expect(await phoneRefusal(h264, () => true)).toBeUndefined();
    expect(sound.made).toBe(1);
    sound.fails = true;
    expect(await phoneRefusal(h264, () => true)).toBeUndefined();
    expect(sound.made).toBe(2);
  });
  it("is not made for a refused video, on a 64-bit phone or on a computer", async () => {
    no = () => true;
    expect(await phoneRefusal(file(HEVC), () => true)).toBe("REJECT_HEVC");
    expect(await phoneRefusal(h264, () => false)).toBeUndefined();
    setPhoneState(PHONE_OFF);
    expect(await phoneRefusal(h264, () => true)).toBeUndefined();
    expect(sound.made).toBe(0);
  });
});
