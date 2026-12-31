// @vitest-environment jsdom
// App (docs/app P492, §14.1): the long page's end of a batch with shorts that were left out for the month's limit, where the
// website offers the plan. Drawn here by itself: in a browser it takes minutes of real exports (B8's spec walks it).
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useExportStore } from "../../state/export-store";
import { useShortsStore } from "../../state/shorts-store";

const m = vi.hoisted(() => ({ hidden: vi.fn() }));
vi.mock("../../usecases/start-phone", async (real) => ({ ...(await real<typeof import("../../usecases/start-phone")>()), pricesHidden: m.hidden }));

import { ExportShortsBar } from "../components/ExportShortsBar";

let root: Root;
type Batch = NonNullable<ReturnType<typeof useShortsStore.getState>["exporting"]>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  useExportStore.setState({ gate: "upgrade", upgradeOffer: true });
  useShortsStore.setState({ exporting: { phase: "done", shortIds: [], done: 1, at: 1, failed: [], skipped: 2 } as unknown as Batch });
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  useShortsStore.setState({ exporting: null });
  useExportStore.setState({ gate: null, upgradeOffer: false });
});

it.each([[true, 0], [false, 1]])("prices hidden: %s; offers drawn: %i", async (hidden, offers) => {
  m.hidden.mockReturnValue(hidden);
  await act(async () => { root.render(createElement(ExportShortsBar)); await Promise.resolve(); });
  expect(document.querySelector('[data-testid="shorts-export"]')?.getAttribute("data-phase")).toBe("done");
  expect(document.querySelectorAll('[data-testid="upgrade-prompt"]')).toHaveLength(offers);
  expect(/\$/u.test(document.body.textContent)).toBe(!hidden);
});
