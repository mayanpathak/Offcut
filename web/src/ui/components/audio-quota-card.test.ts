// @vitest-environment jsdom
// V6.9 P429 (D-917): the long page's card for a video that does not fit in the
// month's hours: its words and "Start over" only, with every flag off.

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { audioQuotaCard } from "../../copy/meter";
import { useSourceStore } from "../../state/source-store";

// What the long page reaches beside its card.
vi.mock("../../usecases/import-source", () => ({ dropSource: vi.fn(), recheckGate: vi.fn(), takeHandOff: () => undefined }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: vi.fn() }));
vi.mock("../../usecases/continue-source", () => ({ continueSource: vi.fn(), resumeSource: vi.fn() }));
vi.mock("./SourceGate", () => ({ SourceGate: () => null }));
vi.mock("./SourceProgress", () => ({ SourceProgress: () => null }));
vi.mock("./SourceTranscript", () => ({ SourceTranscript: () => null }));
vi.mock("../pages/ShortsPage", () => ({ ShortsPage: () => null }));

const { LongPage } = await import("../pages/LongPage");

describe("the long page, the month's hours of video (V6.9)", () => {
  it("shows the card with Start over only", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    useSourceStore.setState({ status: "failed", failure: { code: "AUDIO_QUOTA" } });
    const host = document.createElement("div");
    const root = createRoot(host);
    const page = createElement(LongPage, { appPath: "/app", accountPath: "/account" });
    await act(() => Promise.resolve(root.render(createElement(MemoryRouter, null, page))));
    const card = host.querySelector('[data-testid="source-problem"]');
    expect(card?.getAttribute("data-code")).toBe("AUDIO_QUOTA");
    expect(card?.textContent).toContain(audioQuotaCard.title);
    expect(card?.textContent).toContain(audioQuotaCard.body);
    expect([...(card?.querySelectorAll("button") ?? [])].map((button) => button.textContent)).toEqual([messages.editor.startOver]);
    await act(() => Promise.resolve(root.unmount()));
  });
});
