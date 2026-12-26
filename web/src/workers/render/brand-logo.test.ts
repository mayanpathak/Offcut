// V6.10 (P542): the logo's file to the session, with a session and a device that are not there.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EditState, OutMs } from "../../gen/domain";

const m = vi.hoisted(() => ({
  reads: [] as string[],
  /** What the device holds; a path that is not here fails to be read. */
  files: new Map<string, Uint8Array>(),
  /** Held back: a read ends only when this does. */
  until: undefined as Promise<void> | undefined,
}));

vi.mock("../../persistence/opfs", async (original) => ({
  brandLogoPath: (await original<{ brandLogoPath: unknown }>()).brandLogoPath,
  getFile: async (path: string) => {
    m.reads.push(path);
    await m.until;
    const bytes = m.files.get(path);
    if (bytes === undefined) {
      throw new Error("io");
    }
    return new Blob([new Uint8Array(bytes)]);
  },
}));

type Logo = typeof import("./brand-logo");
const A = "00112233445566aa";
const B = "00112233445566bb";

function withLogo(sha16: string): EditState {
  return { style: "clean", brand: { main: "#3ddc84", logo: { sha16, w: 200, h: 60, corner: "top_left" } } } as unknown as EditState;
}

/** A session that notes what it is given; `closed`, it throws as a freed one does. */
function session() {
  const given: string[] = [];
  const s = {
    given,
    closed: false,
    missing: false,
    set_logo: (sha16: string, png: Uint8Array): void => {
      if (s.closed) {
        throw new Error("null pointer passed to rust");
      }
      given.push(`${sha16}:${String(png.length)}`);
    },
    logo_missing: (): boolean => s.missing,
  };
  return s;
}

let logo: Logo;

beforeEach(async () => {
  vi.resetModules();
  m.reads.length = 0;
  m.until = undefined;
  m.files = new Map([
    [`brand/${A}.png`, new Uint8Array(3)],
    [`brand/${B}.png`, new Uint8Array(4)],
  ]);
  logo = await import("./brand-logo");
});

describe("the logo's file", () => {
  it("is read once and handed over once for the scenes of a session", async () => {
    const s = session();
    await logo.giveLogo(s, withLogo(A));
    await logo.giveLogo(s, withLogo(A));
    expect(s.given).toEqual([`${A}:3`]);
    expect(m.reads).toEqual([`brand/${A}.png`]);
    // Another logo, then the first again: each is handed over when it changes.
    await logo.giveLogo(s, withLogo(B));
    await logo.giveLogo(s, withLogo(A));
    expect(s.given).toEqual([`${A}:3`, `${B}:4`, `${A}:3`]);
  });

  it("is not asked for by an edit with no kit or a kit with no logo", async () => {
    const s = session();
    await logo.giveLogo(s, { style: "clean" } as unknown as EditState);
    await logo.giveLogo(s, { style: "clean", brand: { main: "#3ddc84" } } as unknown as EditState);
    expect([s.given, m.reads]).toEqual([[], []]);
  });

  it("is tried again at the next scene when it could not be read, and never throws", async () => {
    const s = session();
    m.files.delete(`brand/${A}.png`);
    await logo.giveLogo(s, withLogo(A));
    expect(s.given).toEqual([]);
    m.files.set(`brand/${A}.png`, new Uint8Array(3));
    await logo.giveLogo(s, withLogo(A));
    expect(s.given).toEqual([`${A}:3`]);
    // A name that is no hash is no path.
    await logo.giveLogo(s, withLogo("../clips"));
    expect(s.given).toHaveLength(1);
    expect(m.reads).toHaveLength(2);
  });

  it("read while its session is closed, is handed to the next one", async () => {
    const first = session();
    let end = (): void => undefined;
    m.until = new Promise((done) => {
      end = done;
    });
    const giving = logo.giveLogo(first, withLogo(A));
    first.closed = true;
    logo.forgetLogo();
    end();
    await giving;
    const next = session();
    await logo.giveLogo(next, withLogo(A));
    expect([first.given, next.given]).toEqual([[], [`${A}:3`]]);
    expect(m.reads).toHaveLength(1);
  });

  it("is read once for two sessions, also when another tab removed it in between", async () => {
    const [first, second] = [session(), session()];
    await logo.giveLogo(first, withLogo(A));
    logo.forgetLogo();
    m.files.clear();
    await logo.giveLogo(second, withLogo(A));
    expect([first.given, second.given]).toEqual([[`${A}:3`], [`${A}:3`]]);
    expect(m.reads).toHaveLength(1);
  });
});

describe("what goes with it", () => {
  it("an export's answer says that it had to do without, and nothing otherwise", () => {
    const s = session();
    expect(logo.missingLogo(s)).toEqual({});
    s.missing = true;
    expect(logo.missingLogo(s)).toEqual({ logoMissing: true });
  });

  it("a damaged file is let go of: the same picture, chosen again, is read and handed over anew (P562)", async () => {
    const s = session();
    await logo.giveLogo(s, withLogo(A));
    s.missing = true;
    logo.missingLogo(s);
    m.files.set(`brand/${A}.png`, new Uint8Array(9));
    await logo.giveLogo(s, withLogo(A));
    expect(s.given).toEqual([`${A}:3`, `${A}:9`]);
  });

  it("a style card names its instant only for a kit with a logo", () => {
    const at = 4_200 as OutMs;
    expect(logo.stillAt(withLogo(A), at)).toEqual({ stillAt: 4_200 });
    expect(logo.stillAt({ style: "clean" } as unknown as EditState, at)).toEqual({});
  });
});
