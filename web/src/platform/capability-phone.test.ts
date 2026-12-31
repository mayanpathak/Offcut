// App (docs/app D-988): the gate's one changed line. `capability.test.ts` holds the gate itself and stays as it was.
import { afterEach, describe, expect, it } from "vitest";

import { UNSUPPORTED_REASONS, type UnsupportedReason } from "../gen/domain";
import { type PlatformProbe, runCapabilityCheck } from "./capability";
import { allowPhone, withdrawPhone } from "./phone";

/** An Android phone that has everything Offcut needs, with the given answers replaced. */
const phone = (overrides: Partial<PlatformProbe> = {}): PlatformProbe => ({
  mobileHint: () => true,
  platformHint: () => "Android",
  hasWebCodecs: () => true,
  isolated: () => true,
  simdOk: () => true,
  storageOk: () => Promise.resolve(true),
  deviceMemoryGb: () => 4,
  gpuVendor: () => Promise.resolve("arm"),
  h264Decode: () => Promise.resolve(true),
  h264Encode: () => Promise.resolve(true),
  aacDecode: () => Promise.resolve(true),
  aacEncode: () => Promise.resolve(true),
  ...overrides,
});

const FAILING: Record<Exclude<UnsupportedReason, "UNSUPPORTED_MOBILE">, Partial<PlatformProbe>> = {
  UNSUPPORTED_WEBCODECS: { hasWebCodecs: () => false },
  UNSUPPORTED_THREADS: { isolated: () => false },
  UNSUPPORTED_WASM_SIMD: { simdOk: () => false },
  UNSUPPORTED_STORAGE: { storageOk: () => Promise.resolve(false) },
  UNSUPPORTED_LOW_MEMORY: { deviceMemoryGb: () => 3 },
  UNSUPPORTED_WEBGPU: { gpuVendor: () => Promise.resolve(null) },
  UNSUPPORTED_H264_DECODE: { h264Decode: () => Promise.resolve(false) },
  UNSUPPORTED_H264_ENCODE: { h264Encode: () => Promise.resolve(false) },
  UNSUPPORTED_AAC_DECODE: { aacDecode: () => Promise.resolve(false) },
  UNSUPPORTED_AAC_ENCODE: { aacEncode: () => Promise.resolve(false) },
};

afterEach(withdrawPhone);

describe("a phone at the gate", () => {
  it("is refused as a phone, as today, until it is allowed", async () => {
    expect((await runCapabilityCheck(phone())).unsupported_reason).toBe("UNSUPPORTED_MOBILE");
    allowPhone();
    expect((await runCapabilityCheck(phone())).result).toBe("pass");
    withdrawPhone();
    expect((await runCapabilityCheck(phone())).unsupported_reason).toBe("UNSUPPORTED_MOBILE");
  });
  it("names every other reason there is", () => {
    expect(Object.keys(FAILING)).toEqual(UNSUPPORTED_REASONS.filter((reason) => reason !== "UNSUPPORTED_MOBILE"));
  });
  it.each(Object.entries(FAILING))("allowed, and still refused for %s", async (reason, answer) => {
    allowPhone();
    expect(await runCapabilityCheck(phone(answer))).toMatchObject({ result: "fail", unsupported_reason: reason });
  });
  it("a computer's answer is the same whether or not a phone is allowed", async () => {
    const computer = phone({ mobileHint: () => false, platformHint: () => "Windows" });
    const before = await runCapabilityCheck(computer);
    allowPhone();
    expect(await runCapabilityCheck(computer)).toEqual(before);
  });
});
