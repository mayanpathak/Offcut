// @vitest-environment jsdom
// App (docs/app P488b, D-1096): the brand on a phone: a row in the Style tab opens the form on its surface, the cross and
// Android's back close it, and on Free the bar says where the brand is exported.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const now = vi.hoisted(() => ({ plan: "free" }));
vi.mock("../../config/features", () => ({ FEATURES: { brand_kit: true, motion: true } }));
vi.mock("../components/StylePanel", () => ({ StylePanel: () => createElement("section", { "data-testid": "panel" }) }));
vi.mock("../components/EnhancePanel", () => ({ EnhancePanel: () => createElement("section", { "data-testid": "enhance" }) }));
vi.mock("./PhoneExportButton", () => ({ ExportLine: () => null, PhoneExportButton: () => null, useExportsLeft: () => "3 of 3 left" }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<object>()), effectiveNow: () => ({ plan: now.plan }) }));

import { brandExport, brandForm } from "../../copy/brand";
import { useAuthStore } from "../../state/auth-store";
import { useBrandStore } from "../../state/brand-store";
import { useClipStore } from "../../state/clip-store";
import { PhoneAppBar } from "./PhoneAppBar";
import { PhoneStyle } from "./PhoneStyle";

let root: Root;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const tap = async (id: string) => { act(() => { get(id)?.click(); }); await tick(40); };
/** What the rules of `brand.module.css` place the form by. */
const isOpen = () => [get("panel")?.parentElement?.dataset["brand"] === "open", get("phone-brand-top") !== null, get("phone-brand")?.getAttribute("aria-expanded") === "true"];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  now.plan = "free";
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready" }, true);
  useBrandStore.setState({ drawn: { main: "#14b8a6" } });
  useAuthStore.setState({ status: "signed_in" });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  act(() => { root.unmount(); });
  await tick(20);
});

it("the row stands between the styles and the sound; it opens the form, and the cross and back close it", async () => {
  act(() => { root.render(createElement(PhoneStyle)); });
  await vi.waitFor(() => { expect(get("phone-brand")).not.toBeNull(); });
  expect([...document.querySelectorAll("[data-testid]")].map((e) => e.getAttribute("data-testid"))).toEqual(["panel", "phone-brand", "enhance"]);
  expect(isOpen()).toEqual([false, false, false]);
  await tap("phone-brand");
  expect(isOpen()).toEqual([true, true, true]);
  expect(get("phone-brand-top")?.textContent).toMatch(new RegExp(`^${brandForm.title}${brandForm.plan}`, "u"));
  await tap("brand-close");
  expect(isOpen()).toEqual([false, false, false]);
  await tap("phone-brand");
  act(() => { window.history.back(); });
  await tick(60);
  expect(isOpen()).toEqual([false, false, false]);
});

it("the bar says on Free that the brand is exported on Creator, and nothing on Creator or on a short without it", async () => {
  const draw = async () => { act(() => { root.render(createElement(PhoneAppBar, { key: String(Math.random()), onBack: vi.fn(), toList: false })); }); await tick(30); };
  await draw();
  await vi.waitFor(() => { expect(get("brand-export-note")?.textContent).toBe(brandExport.free); });
  now.plan = "creator";
  await draw();
  expect(get("brand-export-note")).toBeNull();
  now.plan = "free";
  useClipStore.setState((s) => ({ edit: { ...s.edit, brand_off: true } }));
  await draw();
  expect(get("brand-export-note")).toBeNull();
});
