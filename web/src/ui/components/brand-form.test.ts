// @vitest-environment jsdom
// The brand's form (v6.10implementation D-1129, §10.1, §10.2): typed letter by letter, as a person does it, and every
// press that exports, right after a change. The store, `set-brand.ts` and `apply-brand.ts` are the real ones, over a
// stand-in for the device's record and for the export.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { brandForm as copy, brandSwitch } from "../../copy/brand";
import { messages } from "../../copy/messages";

vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, brand_kit: true, finished_look: true } };
});
const m = vi.hoisted(() => ({
  kits: new Map<string, unknown>(),
  refuse: false,
  /** Each export, with the main colour that was drawn when it began. */
  exported: [] as { how: string; drawn: string | undefined }[],
  plan: { plan: "creator", freeExportsRemaining: 0 },
}));
vi.mock("../../persistence/brand-repo", () => ({
  readKit: (sub: string) => Promise.resolve(m.kits.get(sub) ?? null),
  changeKit: (sub: string, change: (kit: unknown) => unknown) => {
    if (m.refuse) {
      return Promise.reject(new Error("closed"));
    }
    m.kits.set(sub, change(m.kits.get(sub) ?? null));
    return Promise.resolve(m.kits.get(sub));
  },
}));
vi.mock("../../usecases/run-source-pipeline", () => ({ resumeShorts: vi.fn() }));
vi.mock("../../usecases/review-update", () => ({ update: vi.fn(() => Promise.resolve()), undoFailedChange: vi.fn(() => Promise.resolve()) }));
vi.mock("../../workers/pool", () => ({ pool: { render: { closeSession: () => Promise.resolve() } } }));
vi.mock("../../state/blockers", () => ({ forExport: () => null, disablesExport: () => false, effectiveNow: () => m.plan }));
vi.mock("../../usecases/start-export", async () => {
  const { useBrandStore } = await import("../../state/brand-store");
  return {
    startExport: (_: unknown, o?: { faster?: true }) => {
      m.exported.push({ how: o?.faster === true ? "faster" : "export", drawn: useBrandStore.getState().drawn?.main });
      return Promise.resolve();
    },
    confirmLastExport: vi.fn(),
    closeGate: vi.fn(),
    dismissExport: vi.fn(),
  };
});
vi.mock("../../usecases/export-shorts", async () => {
  const { useBrandStore } = await import("../../state/brand-store");
  const say = (how: string) => () => {
    m.exported.push({ how, drawn: useBrandStore.getState().drawn?.main });
    return Promise.resolve();
  };
  return { beginExport: say("batch"), confirmExport: say("confirmed"), retryFailed: say("again"), closeExport: vi.fn(), exportsLeft: () => null, keptShorts: (rows: unknown[]) => rows };
});

const { useBrandStore } = await import("../../state/brand-store");
const { useClipStore } = await import("../../state/clip-store");
const { useExportStore } = await import("../../state/export-store");
const { usePreviewStore } = await import("../../state/preview-store");
const { useShortsStore } = await import("../../state/shorts-store");
const { EMPTY_KIT } = await import("../../usecases/set-brand");
const { update } = await import("../../usecases/review-update");
const { BrandForm } = await import("./BrandForm");
const { BrandSwitch } = await import("./BrandSwitch");
const { ErrorPanel } = await import("./ErrorPanel");
const { ExportButton } = await import("./ExportButton");
const { ExportShortsBar } = await import("./ExportShortsBar");

let host: HTMLElement;
let root: Root;
const by = (id: string): HTMLElement => {
  const el = host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (el === null) {
    throw new Error(`no ${id}`);
  }
  return el;
};
const code = (id = "brand-main") => by(id).querySelector<HTMLInputElement>('input[type="text"]') as HTMLInputElement;
const picker = (id = "brand-main") => by(id).querySelector<HTMLInputElement>('input[type="color"]') as HTMLInputElement;
const kit = () => useBrandStore.getState().kit;
const button = (label: string): HTMLButtonElement => {
  const el = [...host.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
  if (el === undefined) {
    throw new Error(`no button "${label}"`);
  }
  return el;
};

/** `value` in the field as the browser puts it there. */
function put(el: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
/** One key at a time; what the kit was after each. */
async function type(el: HTMLInputElement, text: string): Promise<(string | undefined)[]> {
  const after: (string | undefined)[] = [];
  await act(async () => {
    el.focus();
    await Promise.resolve();
  });
  for (const letter of text) {
    await act(async () => {
      put(el, el.value + letter);
      await Promise.resolve();
    });
    after.push(kit()?.main);
  }
  return after;
}
const leave = (el: HTMLElement) =>
  act(async () => {
    el.blur();
    await Promise.resolve();
  });
const show = (...parts: Parameters<typeof createElement>[0][]) =>
  act(async () => {
    root.render(createElement(MemoryRouter, null, ...parts.map((part, i) => createElement(part, { key: i }))));
    await Promise.resolve();
  });
/** A press on `el`, held for `ms`, as a pointer makes it: what had the focus loses it first. */
async function press(el: HTMLElement, ms = 0): Promise<void> {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, buttons: 1 }));
    (document.activeElement as HTMLElement | null)?.blur();
    await vi.advanceTimersByTimeAsync(ms);
    el.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, buttons: 0 }));
    // The browser clicks only what is still enabled.
    if (!(el as HTMLButtonElement).disabled) {
      el.click();
    }
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  m.kits.clear();
  Object.assign(m, { refuse: false, exported: [] });
  vi.mocked(update).mockClear();
  useClipStore.setState(useClipStore.getInitialState(), true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  usePreviewStore.setState(usePreviewStore.getInitialState(), true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
  useBrandStore.setState({ ...useBrandStore.getInitialState(), sub: "a" }, true);
  // What the test before left waiting is over.
  await vi.advanceTimersByTimeAsync(5_000);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
    await Promise.resolve();
  });
  host.remove();
  vi.useRealTimers();
});

describe("a colour typed letter by letter", () => {
  it("nothing changes before six characters, the sixth changes it, and no letter is lost", async () => {
    await show(BrandForm);
    expect(await type(code(), "1a73E8")).toEqual([undefined, undefined, undefined, undefined, undefined, "#1a73e8"]);
    expect(code().value).toBe("1a73E8");
    await leave(code());
    expect([code().value, kit()?.main]).toEqual(["1A73E8", "#1a73e8"]);
    expect(m.kits.get("a")).toEqual({ ...EMPTY_KIT, main: "#1a73e8" });
  });

  it("a correction in the middle keeps the colour of before until it is whole again", async () => {
    await show(BrandForm);
    await type(code(), "1a73e8");
    const seen: (string | undefined)[] = [];
    for (const text of ["1a3e8", "1a53e8", "1a53e", "1a53e0"]) {
      await act(async () => {
        put(code(), text);
        await Promise.resolve();
      });
      seen.push(kit()?.main);
      expect(code().value).toBe(text);
    }
    expect(seen).toEqual(["#1a73e8", "#1a53e8", "#1a53e8", "#1a53e0"]);
  });

  it("pasted with its sign or with spaces it is taken", async () => {
    await show(BrandForm);
    await act(async () => {
      put(code(), " #FF8800 ");
      await Promise.resolve();
    });
    expect([kit()?.main, code().value]).toEqual(["#ff8800", "FF8800"]);
  });

  it("three characters count when the field is left, not before", async () => {
    await show(BrandForm);
    expect(await type(code(), "f80")).toEqual([undefined, undefined, undefined]);
    await leave(code());
    expect([kit()?.main, code().value]).toEqual(["#ff8800", "FF8800"]);
  });

  it("a wrong field is told when it is left, not while typing, and keeps what was typed", async () => {
    await show(BrandForm);
    await type(code(), "12xy");
    expect(host.textContent).not.toContain(copy.colour.wrong);
    await leave(code());
    expect(host.textContent).toContain(copy.colour.wrong);
    expect([code().value, code().getAttribute("aria-invalid"), kit()]).toEqual(["12xy", "true", null]);
    const told = host.querySelector(`#${CSS.escape(code().getAttribute("aria-describedby") ?? "")}`);
    expect(told?.textContent).toBe(copy.colour.wrong);
    await type(code(), "z");
    expect(host.textContent).not.toContain(copy.colour.wrong);
  });

  it("emptied and left, the colour is there again", async () => {
    useBrandStore.setState({ kit: { ...EMPTY_KIT, main: "#ff8800" } });
    await show(BrandForm);
    await act(async () => {
      code().focus();
      put(code(), "");
      await Promise.resolve();
    });
    await leave(code());
    expect([code().value, kit()?.main]).toEqual(["FF8800", "#ff8800"]);
  });
});

describe("the form", () => {
  it("the picker: each movement is shown, and its close ends it", async () => {
    await show(BrandForm);
    await act(async () => {
      put(picker(), "#123456");
      put(picker(), "#ff8877");
      await vi.advanceTimersByTimeAsync(250);
    });
    expect([kit()?.main, useBrandStore.getState().drawn]).toEqual(["#ff8877", null]);
    await act(async () => {
      picker().dispatchEvent(new Event("change", { bubbles: true }));
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(useBrandStore.getState().drawn).toEqual({ main: "#ff8877" });
  });

  it.each([
    ["a dark colour is shown twice, with why", "#0a1f5c", [copy.colour.lifted, copy.colour.exact, copy.colour.drawn], [copy.colour.pale]],
    ["a grey is shown as white, and a second colour would help", "#808080", [copy.colour.neutral, copy.colour.neutralHelp], [copy.colour.lifted]],
    ["a very pale colour stands out little", "#fff3b0", [copy.colour.pale], [copy.colour.exact]],
    ["pure yellow is as light, and is no pale colour", "#ffff00", [], [copy.colour.pale, copy.colour.exact]],
    ["a colour that reads is told nothing", "#ffd60a", [], [copy.colour.exact, copy.colour.lifted, copy.colour.pale, copy.colour.neutral]],
  ])("%s", async (_, main, said, unsaid) => {
    useBrandStore.setState({ kit: { ...EMPTY_KIT, main } });
    await show(BrandForm);
    for (const line of said) {
      expect(host.textContent).toContain(line);
    }
    for (const line of unsaid) {
      expect(host.textContent).not.toContain(line);
    }
  });

  it("a second colour waits for a main one; Remove takes a colour away", async () => {
    await show(BrandForm);
    expect([code("brand-second").disabled, by("brand-second").textContent?.includes(copy.colour.mainFirst)]).toEqual([true, true]);
    await type(code(), "ff8877");
    await leave(code());
    expect([code("brand-second").disabled, by("brand-second").textContent?.includes(copy.colour.secondHint)]).toEqual([false, true]);
    await act(async () => {
      button(copy.colour.removeNamed(copy.colour.main)).click();
      await Promise.resolve();
    });
    expect([kit(), code().value, code().placeholder]).toEqual([EMPTY_KIT, "", copy.colour.none]);
  });

  it("the font: five names, one chosen, each with a name for a screen reader", async () => {
    await show(BrandForm);
    const radios = [...by("brand-font").querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => [r.labels?.[0]?.querySelector("img")?.alt, r.checked])).toEqual([["Modern", true], ["Heavy", false], ["Narrow", false], ["Comic", false], ["Slanted", false]]);
    await act(async () => {
      radios[1]?.click();
      await Promise.resolve();
    });
    expect([kit()?.font, radios[1]?.checked]).toEqual(["heavy", true]);
  });

  it("a colour chosen by its name is set at once, and is the one that is marked", async () => {
    await show(BrandForm);
    const named = (id: string) => [...by(id).querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    const names = (id: string) => named(id).map((r) => r.labels?.[0]?.textContent);
    const marked = (id: string) => named(id).filter((r) => r.checked).map((r) => r.labels?.[0]?.textContent);
    const choose = (id: string, name: string) =>
      act(async () => {
        named(id).find((r) => r.labels?.[0]?.textContent === name)?.click();
        await vi.advanceTimersByTimeAsync(0);
      });
    expect(names("brand-main")).toEqual(["Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Purple", "Pink"]);
    expect([marked("brand-main"), named("brand-second").every((r) => r.disabled)]).toEqual([[], true]);
    // What was half typed goes with it, and so does its line.
    await type(code(), "12x");
    await leave(code());
    expect(host.textContent).toContain(copy.colour.wrong);
    await choose("brand-main", "Blue");
    expect(host.textContent).not.toContain(copy.colour.wrong);
    expect([kit()?.main, code().value, marked("brand-main")]).toEqual(["#2f80ff", "2F80FF", ["Blue"]]);
    await choose("brand-second", "Yellow");
    expect([kit()?.main, kit()?.second, marked("brand-second")]).toEqual(["#2f80ff", "#ffd60a", ["Yellow"]]);
    expect(m.kits.get("a")).toEqual({ ...EMPTY_KIT, main: "#2f80ff", second: "#ffd60a" });
    // A code that is no name's marks none; a name's own code, typed, marks it.
    await act(async () => {
      put(code(), "2f80fe");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(marked("brand-main")).toEqual([]);
    await act(async () => {
      put(code(), "FF3B30");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect([kit()?.main, marked("brand-main")]).toEqual(["#ff3b30", ["Red"]]);
  });

  it("says when a change could not be saved, and shows the brand of before; the next one clears it", async () => {
    await show(BrandForm);
    await type(code(), "ff8877");
    await leave(code());
    m.refuse = true;
    await act(async () => {
      code().focus();
      put(code(), "00ff00");
      await vi.advanceTimersByTimeAsync(0);
    });
    await leave(code());
    expect(host.textContent).toContain(copy.notSaved);
    expect([kit()?.main, code().value]).toEqual(["#ff8877", "FF8877"]);
    m.refuse = false;
    await act(async () => {
      put(code(), "00ff00");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(host.textContent).not.toContain(copy.notSaved);
  });

  it("says when the brand could not be drawn", async () => {
    useBrandStore.setState({ notDrawn: true });
    await show(BrandForm);
    expect(host.textContent).toContain(copy.notDrawn);
  });

  it("\"Remove my brand\" asks once; after it the focus is on the heading", async () => {
    await show(BrandForm);
    expect(host.querySelector('[data-testid="brand-remove"]')).toBeNull();
    await type(code(), "ff8877");
    await leave(code());
    await act(async () => {
      by("brand-remove").click();
      await Promise.resolve();
    });
    expect([host.textContent?.includes(copy.removeAll.ask), kit()?.main]).toEqual([true, "#ff8877"]);
    // The focus is on the question, and after "Cancel" on the button it came from (P562).
    expect(document.activeElement).toBe(by("brand-remove-ask"));
    await act(async () => {
      [...host.querySelectorAll("button")].find((b) => b.textContent === copy.removeAll.no)?.click();
      await Promise.resolve();
    });
    expect([document.activeElement, kit()?.main]).toEqual([by("brand-remove"), "#ff8877"]);
    await act(async () => {
      by("brand-remove").click();
      await Promise.resolve();
    });
    await act(async () => {
      by("brand-remove-yes").click();
      await Promise.resolve();
    });
    expect([kit(), document.activeElement?.textContent]).toEqual([EMPTY_KIT, copy.title]);
  });

  it("before the account is read it is quiet and empty: nothing can be set, and nobody is asked to sign in", async () => {
    useBrandStore.setState({ sub: null });
    await show(BrandForm);
    expect([...host.querySelectorAll<HTMLElement>("input, button")].every((el) => el.matches(":disabled"))).toBe(true);
    expect(host.textContent).not.toContain(copy.signedOut.line);
    expect(host.textContent).not.toContain(messages.editor.availableAfterExport);
    await act(async () => {
      useBrandStore.setState({ sub: "a", kit: { ...EMPTY_KIT, main: "#ff8877" } });
      await Promise.resolve();
    });
    expect([code().value, code().disabled]).toEqual(["FF8877", false]);
  });

  it.each([
    ["an export", () => { useExportStore.setState({ status: "rendering" }); }],
    ["a batch", () => { useShortsStore.setState({ exporting: { phase: "waiting", shortIds: [], skipped: 0, at: 1, done: 0, failed: [] } }); }],
  ])("while %s runs every control is disabled, and it says why", async (_, begin) => {
    useBrandStore.setState({ kit: { ...EMPTY_KIT, main: "#ff8877" } });
    await show(BrandForm);
    await act(async () => {
      begin();
      await Promise.resolve();
    });
    expect(host.textContent).toContain(messages.editor.availableAfterExport);
    const controls = [...host.querySelectorAll<HTMLElement>("input, button")];
    expect(controls.length).toBeGreaterThan(8);
    expect(controls.every((el) => el.matches(":disabled"))).toBe(true);
  });
});

describe("\"Use my brand\"", () => {
  it("is not in the form, and shows only with a brand that draws something", async () => {
    await show(BrandForm, BrandSwitch);
    expect(host.textContent).not.toContain(brandSwitch.label);
    await act(async () => {
      useBrandStore.setState({ kit: { ...EMPTY_KIT, main: "#ff8877" } });
      await Promise.resolve();
    });
    expect(by("brand-form").textContent).not.toContain(brandSwitch.label);
    expect(by("use-my-brand").getAttribute("aria-checked")).toBe("true");
    await act(async () => {
      by("use-my-brand").click();
      await Promise.resolve();
    });
    expect(vi.mocked(update).mock.calls[0]?.slice(1)).toEqual(["scene", null]);
  });
});

describe("a press that exports, right after a change (D-1129)", () => {
  const rows = [{ shortId: 1, clipId: "clip-1", state: "ready", kept: true, deleted: false }] as never;

  it.each([
    ["Export", 0, () => button(messages.export.button), "export"],
    ["Export, held for 600 ms", 600, () => button(messages.export.button), "export"],
    ["\"Faster: 720p\"", 0, () => by("export-faster"), "faster"],
    ["\"Faster: 720p\", held", 600, () => by("export-faster"), "faster"],
    ["the list's export", 0, () => by("shorts-export-start"), "batch"],
    ["the list's faster one, held", 600, () => by("shorts-export-faster"), "batch"],
  ])("%s", async (_, ms, target, how) => {
    // `failed`: a clip that is there, but not in the worker, so the change needs no scene.
    useClipStore.setState({ status: "failed", clipId: "clip-9" as never });
    useShortsStore.setState({ rows });
    await show(BrandForm, ExportButton, ExportShortsBar);
    await type(code(), "ff8877");
    await press(target(), ms);
    expect(m.exported).toEqual([{ how, drawn: "#ff8877" }]);
  });

  it("\"Try again\" after a failed export", async () => {
    useClipStore.setState({ status: "failed", clipId: "clip-9" as never });
    const failure = { code: "E_INTERNAL", stage: "render_encode", retryable: true } as const;
    const Card = () => createElement(ErrorPanel, { failure, context: "export", testId: "card" });
    await show(BrandForm, Card);
    await type(code(), "ff8877");
    await press(button(messages.recovery.tryAgain));
    expect(m.exported).toEqual([{ how: "export", drawn: "#ff8877" }]);
  });

  it("\"Try again\" on the list", async () => {
    useShortsStore.setState({ rows, exporting: { phase: "done", shortIds: [1], skipped: 0, at: 1, done: 0, failed: [1] } });
    await show(BrandForm, ExportShortsBar);
    await type(code(), "ff8877");
    await press(by("shorts-export-retry"));
    expect(m.exported).toEqual([{ how: "again", drawn: "#ff8877" }]);
  });
});
