import { describe, expect, it } from "vitest";

import { HELPER_MIN_VERSION, HELPER_ORIGINS, HELPER_START_LINK } from "./helper-hosts";

/** A file of the repo as text. `web/` has no Node types, so `node:fs` is loaded by name (as `copy/sound.test.ts` does). */
async function text(path: string): Promise<string> {
  const name = "node:fs";
  const fs: unknown = await import(/* @vite-ignore */ name);
  const { readFileSync } = fs as { readFileSync: (url: URL) => Uint8Array };
  return new TextDecoder().decode(readFileSync(new URL(path, import.meta.url)));
}

// D-784, DC-41: three addresses on this computer, the same in the code, in the security header and in its check.
describe("the helper's addresses", () => {
  it("are the contract's three ports on 127.0.0.1, in its order", () => {
    expect(HELPER_ORIGINS).toEqual(["http://127.0.0.1:38917", "http://127.0.0.1:41873", "http://127.0.0.1:46391"]);
    expect(HELPER_START_LINK).toBe("offcut-helper://start");
    expect(HELPER_MIN_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("are the ones scripts/check-hosts.mjs allows", async () => {
    const block = /const HELPER_ORIGINS = \[([^\]]*)\]/.exec(await text("../../../scripts/check-hosts.mjs"))?.[1] ?? "";
    expect([...block.matchAll(/"([^"]+)"/g)].map((match) => match[1])).toEqual([...HELPER_ORIGINS]);
  });

  it("are the only http addresses of the security header, in connect-src alone", async () => {
    const directives = (/default-src 'none';[^"]*/.exec(await text("../../vercel.json"))?.[0] ?? "").split(";").map((part) => part.trim());
    const naming = directives.filter((part) => part.includes("http://"));
    expect(naming).toHaveLength(1);
    const [name, ...sources] = (naming[0] ?? "").split(" ");
    expect(name).toBe("connect-src");
    expect(sources.filter((source) => source.startsWith("http://"))).toEqual([...HELPER_ORIGINS]);
  });
});
