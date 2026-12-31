// @vitest-environment jsdom
// App (docs/app D-1050): the start with the phone's boot before it, and the rule that keeps a phone from a white page.
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

import main from "./main.tsx?raw";
import boot from "./ui/phone/boot.ts?raw";

const seen = vi.hoisted(() => ({ order: [] as string[], flag: true, phone: true, bootFails: false }));
vi.mock("./ui/styles/tokens.css", () => ({}));
vi.mock("./config/features", () => ({
  get FEATURES() {
    return { phone: seen.flag };
  },
}));
vi.mock("./routes", () => ({ ROUTES: { authCallback: "/auth/callback" } }));
vi.mock("./App", () => ({ App: () => null }));
vi.mock("react-dom/client", () => ({ createRoot: () => ({ render: () => void seen.order.push("render") }) }));
vi.mock("./usecases/start-app", () => ({
  startApp: () => {
    seen.order.push("startApp");
    return Promise.resolve();
  },
}));
vi.mock("./usecases/start-phone", () => ({
  PHONE_OFF: { phone: false, inApp: false },
  decidePhone: () => {
    seen.order.push("decide");
    return { phone: seen.phone, inApp: false };
  },
  denyPhone: () => void seen.order.push("deny"),
}));
vi.mock("./ui/phone/boot", () => ({
  bootPhone: () => {
    seen.order.push("boot");
    if (seen.bootFails) {
      throw new Error("a phone file did not load");
    }
  },
}));

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '<div id="root"></div>';
  Object.assign(seen, { order: [], flag: true, phone: true, bootFails: false });
});

describe("the start (main.tsx)", () => {
  it("flag off: today's start at once, and nothing is decided", async () => {
    seen.flag = false;
    await import("./main");
    expect(seen.order).toEqual(["startApp", "render"]);
  });
  it("flag on, a computer: decided, then today's start at once, no boot", async () => {
    seen.phone = false;
    await import("./main");
    expect(seen.order).toEqual(["decide", "startApp", "render"]);
  });
  it("a phone: the boot has ended before the app starts", async () => {
    await import("./main");
    await vi.waitFor(() => expect(seen.order).toContain("render"));
    expect(seen.order).toEqual(["decide", "boot", "startApp", "render"]);
  });
  it("a boot that fails: the phone is taken back, then today's start", async () => {
    seen.bootFails = true;
    await import("./main");
    await vi.waitFor(() => expect(seen.order).toContain("render"));
    expect(seen.order).toEqual(["decide", "boot", "deny", "startApp", "render"]);
  });
});

describe("no top-level await in the entry or the boot (D-1050)", () => {
  /** Every `await` and `for await` that stands in no function. */
  function topLevelAwaits(source: string): number {
    const file = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
    let found = 0;
    const walk = (node: ts.Node): void => {
      if (ts.isFunctionLike(node)) {
        return;
      }
      if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier !== undefined)) {
        found += 1;
      }
      ts.forEachChild(node, walk);
    };
    walk(file);
    return found;
  }
  it("the reader finds one, also inside a block, and passes over a function's", () => {
    expect(topLevelAwaits("await x();")).toBe(1);
    expect(topLevelAwaits("if (a) { const b = await x(); }")).toBe(1);
    expect(topLevelAwaits("for await (const a of b) { c(a); }")).toBe(1);
    expect(topLevelAwaits("async function f() { await x(); } const g = async () => await y();")).toBe(0);
  });
  it.each([
    ["main.tsx", main],
    ["ui/phone/boot.ts", boot],
  ])("%s", (_name, source) => {
    expect(source).toContain("oot");
    expect(topLevelAwaits(source)).toBe(0);
  });
});
