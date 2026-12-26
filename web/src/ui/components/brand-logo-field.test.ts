// @vitest-environment jsdom
// The form's logo, "signed out", and the list's line about files made without the logo (v6.10implementation D-1126,
// D-1127, §10.1, §10.3; P549). The store and `set-brand.ts` are the real ones; reading a picture is a stand-in.

import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { brandExport, brandForm } from "../../copy/brand";

const copy = brandForm.logo;
const m = vi.hoisted(() => ({
  kits: new Map<string, unknown>(),
  answers: [] as ((answer: unknown) => void)[],
  names: [] as string[],
  here: true,
}));
vi.mock("../../persistence/brand-repo", () => ({
  readKit: (sub: string) => Promise.resolve(m.kits.get(sub) ?? null),
  changeKit: (sub: string, change: (kit: unknown) => unknown) => {
    m.kits.set(sub, change(m.kits.get(sub) ?? null));
    return Promise.resolve(m.kits.get(sub));
  },
}));
vi.mock("../../usecases/brand-logo-intake", () => ({
  takeLogo: (file: File) => {
    m.names.push(file.name);
    return new Promise((resolve) => m.answers.push(resolve));
  },
  logoPicture: () => Promise.resolve(m.here ? new Blob(["png"]) : undefined),
}));
vi.mock("../../usecases/run-source-pipeline", () => ({ resumeShorts: vi.fn() }));
vi.mock("../../usecases/review-update", () => ({ update: vi.fn(() => Promise.resolve()), undoFailedChange: vi.fn() }));
vi.mock("../../workers/pool", () => ({ pool: { render: { closeSession: () => Promise.resolve() } } }));
vi.mock("../../usecases/request-magic-link", () => ({ requestMagicLink: vi.fn(), stopWaitingForLink: vi.fn() }));

const { useAuthStore } = await import("../../state/auth-store");
const { useBrandStore } = await import("../../state/brand-store");
const { useClipStore } = await import("../../state/clip-store");
const { useEntitlementStore } = await import("../../state/entitlement-store");
const { useShortsStore } = await import("../../state/shorts-store");
const { EMPTY_KIT } = await import("../../usecases/set-brand");
const { BrandForm } = await import("./BrandForm");
const { BatchLogoLine } = await import("./BrandNotes");

const LOGO = { sha16: "00112233445566aa", w: 200, h: 60 };
const OTHER = { sha16: "ffeeddccbbaa9988", w: 72, h: 72 };
let host: HTMLElement;
let root: Root;
const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const text = () => host.textContent ?? "";
const kit = () => useBrandStore.getState().kit;
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
const settle = (step: () => void = () => undefined) =>
  act(async () => {
    step();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const show = (part: ComponentType) =>
  settle(() => {
    root.render(createElement(MemoryRouter, null, createElement(part)));
  });
const choose = (name: string) =>
  settle(() => {
    const input = find("brand-logo-file") as HTMLInputElement;
    Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], name)] });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
const answer = (i: number, value: unknown) =>
  settle(() => {
    m.answers[i]?.(value);
  });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  m.kits.clear();
  Object.assign(m, { answers: [], names: [], here: true });
  let made = 0;
  URL.createObjectURL = () => `blob:${String((made += 1))}`;
  URL.revokeObjectURL = () => undefined;
  HTMLDialogElement.prototype.showModal = function open(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
  for (const store of [useAuthStore, useClipStore, useEntitlementStore, useShortsStore]) {
    (store as { setState(s: unknown, replace: true): void; getInitialState(): unknown }).setState(store.getInitialState(), true);
  }
  useBrandStore.setState({ ...useBrandStore.getInitialState(), sub: "a" }, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await settle(() => {
    root.unmount();
  });
  host.remove();
});

describe("the logo", () => {
  it("none yet: a button and what works best; no corner, no switch, nothing to remove", async () => {
    await show(BrandForm);
    expect([button(copy.choose) !== undefined, text().includes(copy.help)]).toEqual([true, true]);
    expect([button(copy.removeNamed), text().includes(copy.show), text().includes(copy.corners.top_left)]).toEqual([undefined, false, false]);
  });

  it("chosen: it says that it reads, then shows it on a dark and a light square, at the top left", async () => {
    await show(BrandForm);
    await choose("mine.png");
    expect([text().includes(copy.reading), kit()]).toEqual([true, null]);
    await answer(0, { logo: LOGO, opaque: false });
    expect(kit()).toEqual({ ...EMPTY_KIT, logo: LOGO });
    expect(m.kits.get("a")).toEqual({ ...EMPTY_KIT, logo: LOGO });
    expect([...host.querySelectorAll<HTMLImageElement>("[data-testid=brand-logo] img")].map((img) => img.alt)).toEqual([copy.onDark, copy.onLight]);
    expect([text().includes(copy.reading), text().includes(copy.opaque), button(copy.change) !== undefined]).toEqual([false, false, true]);
    expect(host.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toBe(copy.corners.top_left);
  });

  it("a picture without a transparent place shows as a box, and it is said", async () => {
    await show(BrandForm);
    await choose("photo.jpg");
    await answer(0, { logo: LOGO, opaque: true });
    expect(text()).toContain(copy.opaque);
  });

  it.each(Object.entries(copy.refused))("refused, %s: it is said, and the logo of before stays", async (refused, words) => {
    useBrandStore.setState({ kit: { ...EMPTY_KIT, logo: LOGO } });
    await show(BrandForm);
    await choose("x");
    await answer(0, { refused });
    expect([text().includes(words), kit()?.logo]).toEqual([true, LOGO]);
    // The next try takes the line away.
    await choose("y");
    expect(text()).not.toContain(words);
  });

  it("two files one after the other: the last one is the logo, whichever is read first", async () => {
    await show(BrandForm);
    await choose("one.png");
    await choose("two.png");
    await answer(1, { logo: OTHER, opaque: false });
    await answer(0, { logo: LOGO, opaque: false });
    expect([m.names, kit()?.logo]).toEqual([["one.png", "two.png"], OTHER]);
  });

  it("read while another person signs in: it is nobody's", async () => {
    await show(BrandForm);
    await choose("mine.png");
    await settle(() => {
      useBrandStore.setState({ sub: "b", kit: null });
    });
    await answer(0, { logo: LOGO, opaque: false });
    expect([kit(), m.kits.size]).toEqual([null, 0]);
    // And the form is ready for that person's own (P562).
    expect([text().includes(copy.reading), (find("brand-logo-choose") as HTMLButtonElement).disabled]).toEqual([false, false]);
  });

  it("the corner, \"Show the logo\" and \"Remove\"", async () => {
    useBrandStore.setState({ kit: { ...EMPTY_KIT, main: "#ff8877", logo: LOGO } });
    m.kits.set("a", kit());
    await show(BrandForm);
    await settle(() => button(copy.corners.top_right)?.click());
    expect(kit()?.corner).toBe("top_right");
    await settle(() => find("brand-logo-on")?.click());
    expect([kit()?.logoOn, kit()?.logo]).toEqual([false, LOGO]);
    await settle(() => button(copy.removeNamed)?.click());
    expect(m.kits.get("a")).toEqual({ ...EMPTY_KIT, main: "#ff8877", logoOn: false, corner: "top_right" });
    expect(host.querySelectorAll("[data-testid=brand-logo] img")).toHaveLength(0);
    // A new logo is shown, also when the one before was hidden.
    await choose("again.png");
    await answer(0, { logo: OTHER, opaque: false });
    expect([kit()?.logoOn, kit()?.corner]).toEqual([true, "top_right"]);
  });

  it("a kept logo whose file is gone: it is said, and another can be chosen", async () => {
    m.here = false;
    useBrandStore.setState({ kit: { ...EMPTY_KIT, logo: LOGO } });
    await show(BrandForm);
    expect([text().includes(copy.refused.not_a_picture), button(copy.change)?.disabled]).toEqual([true, false]);
  });
});

describe("signed out", () => {
  it("one sentence and today's sign-in, nothing else; signed in, the form", async () => {
    useBrandStore.setState({ sub: null });
    useAuthStore.setState({ status: "anonymous" });
    await show(BrandForm);
    expect(text()).toBe(`${brandForm.signedOut.line}${brandForm.signedOut.button}`);
    expect(host.querySelectorAll("input")).toHaveLength(0);
    await settle(() => button(brandForm.signedOut.button)?.click());
    expect(find("sign-in-dialog")).not.toBeNull();
    await settle(() => {
      useAuthStore.setState({ status: "signed_in" });
    });
    expect([find("sign-in-dialog"), find("brand-form") !== null]).toEqual([null, true]);
  });

  it.each([
    ["the first moment of a page", { status: "unknown" as const }, null, null],
    ["signed in, its brand not read yet", { status: "signed_in" as const }, null, null],
    ["an account whose brand this device holds, offline", { status: "anonymous_offline" as const }, { sub: "a" }, "a"],
  ])("%s is not signed out", async (_, auth, claims, sub) => {
    useBrandStore.setState({ sub });
    useAuthStore.setState(auth);
    useEntitlementStore.setState({ claims: claims as never });
    await show(BrandForm);
    expect([find("brand-form") !== null, text().includes(brandForm.signedOut.line)]).toEqual([true, false]);
  });
});

describe("the list's line after a batch", () => {
  const batch = (phase: string | null) =>
    settle(() => {
      useShortsStore.setState({ exporting: phase === null ? null : ({ phase } as never) });
    });

  it("counts the files, leads to Settings, and starts at none with the next batch", async () => {
    await batch("running");
    await show(BatchLogoLine);
    expect(text()).toBe("");
    await settle(() => {
      useBrandStore.setState({ logosLost: 1 });
    });
    expect(text()).toBe("1 file was made without your logo: it could not be read. Choose it again in Settings.");
    await settle(() => {
      useBrandStore.setState({ logosLost: 2 });
    });
    await batch("done");
    expect(text()).toBe(`${brandExport.noLogos(2)}Settings.`);
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/settings");
    await batch(null);
    await batch("running");
    expect([text(), useBrandStore.getState().logosLost]).toEqual(["", 0]);
  });
});
