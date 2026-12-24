// @vitest-environment jsdom
// V6.9 P446 (plan §8.4, §12 "The picker", D-931, D-933): the picker drawn, with a made-up transcript in the
// source's store. Rows are sentences with their times; a click on a sentence opens its words; the first and the
// last word by two clicks, by two typed times, or by the keyboard; the length and §12's refusals before
// anything is made; the search and its places; the title's 60 characters; "Make this short" disabled until P447.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pickerCopy } from "../../copy/control";
import type { SourceInfo, Transcript, Word } from "../../gen/domain";

// P447: the pick itself is `pick-short.test.ts`'; here what the picker hands over, and what it shows of the answer.
const pick = vi.hoisted(() => ({ calls: [] as unknown[][], says: "made", tell: undefined as ((said: string) => void) | undefined, wait: false }));
vi.mock("../../usecases/pick-short", () => ({
  pickShort: (...given: unknown[]) => {
    pick.calls.push(given);
    return pick.wait
      ? new Promise<string>((resolve) => {
          pick.tell = resolve;
        })
      : Promise.resolve(pick.says);
  },
}));

const { TranscriptPicker } = await import("./TranscriptPicker");
const { useSourceStore } = await import("../../state/source-store");

/** Sentences of `perSentence` words; each word 400 ms long, one every 500 ms. */
function talk(sentences: number, perSentence: number, said: (index: number) => string = (index) => `w${String(index)}`): Transcript {
  const words: Word[] = [];
  const rows = [];
  for (let s = 0; s < sentences; s += 1) {
    const start = words.length;
    for (let k = 0; k < perSentence; k += 1) {
      const index = words.length;
      words.push({ text: said(index), start_ms: index * 500, end_ms: index * 500 + 400, confidence: 1 } as unknown as Word);
    }
    rows.push({ words: { start, end: words.length }, start_ms: start * 500, end_ms: words.length * 500 - 100 });
  }
  return { words, sentences: rows, numbers: [], model_version: "test" } as unknown as Transcript;
}

let host: HTMLDivElement;
let root: Root;
let closed = 0;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const need = (id: string): HTMLElement => {
  const found = find(id);
  if (found === null) throw new Error(`no ${id}`);
  return found;
};
const sentence = (index: number): HTMLElement => {
  const found = host.querySelector<HTMLElement>(`[data-s="${String(index)}"]`);
  if (found === null) throw new Error(`no sentence ${String(index)}`);
  return found;
};
const word = (index: number): HTMLElement | null => host.querySelector<HTMLElement>(`[data-w="${String(index)}"]`);
async function click(element: Element | null): Promise<void> {
  if (element === null) throw new Error("nothing to click");
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
  });
}
async function type(id: string, text: string): Promise<void> {
  const input = need(id) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await Promise.resolve();
  });
}
async function key(name: string): Promise<void> {
  await act(async () => {
    need("picker-list").dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
}
/** A click on a sentence opens it; then its word is there to click. */
async function clickWord(index: number, perSentence: number): Promise<void> {
  if (word(index) === null) await click(sentence(Math.floor(index / perSentence)).querySelector("span"));
  await click(word(index));
}

async function show(transcript: Transcript, durationMs = 600_000, held = false): Promise<void> {
  useSourceStore.setState({ transcript, info: { duration: durationMs } as unknown as SourceInfo });
  await act(async () => {
    root.render(
      createElement(TranscriptPicker, {
        held,
        onClose: () => {
          closed += 1;
        },
      }),
    );
    await Promise.resolve();
  });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  closed = 0;
  pick.calls = [];
  pick.says = "made";
  pick.tell = undefined;
  pick.wait = false;
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  host.remove();
  useSourceStore.setState({ transcript: null, info: null });
});

describe("the picker (P446)", () => {
  it("draws nothing without a transcript", async () => {
    useSourceStore.setState({ transcript: null, info: null });
    await act(async () => {
      root.render(createElement(TranscriptPicker, { held: false, onClose: () => undefined }));
      await Promise.resolve();
    });
    expect(find("picker")).toBeNull();
  });

  it("rows are sentences, as text, with their times; no word is drawn until a sentence is opened", async () => {
    await show(talk(30, 10));
    expect(host.querySelectorAll("[data-s]")).toHaveLength(30);
    expect(host.querySelectorAll("[data-w]")).toHaveLength(0);
    expect(sentence(0).textContent).toBe("0:00w0 w1 w2 w3 w4 w5 w6 w7 w8 w9");
    expect(sentence(13).textContent.startsWith("1:05w130 ")).toBe(true);
    expect(need("picker").textContent).toContain(pickerCopy.help);
    expect(need("picker-length").textContent).toBe("");
    expect((need("picker-make") as HTMLButtonElement).disabled).toBe(true);
    expect(need("picker-list").getAttribute("role")).toBe("tree");
    expect(need("picker-list").tabIndex).toBe(0);
  });

  it("a click on a sentence opens its words; the first word, then the last: the length shows, and both times", async () => {
    await show(talk(30, 10));
    await click(sentence(2).querySelector("span"));
    expect(sentence(2).getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelectorAll("[data-w]")).toHaveLength(10);
    await click(word(23));
    expect(need("picker-length").textContent).toBe("");
    expect((need("picker-from") as HTMLInputElement).value).toBe("0:11");
    await clickWord(87, 10);
    // Word 23 starts at 11.5 s; word 87 ends at 43.9 s.
    expect(need("picker-length").textContent).toBe(pickerCopy.seconds(32));
    expect((need("picker-to") as HTMLInputElement).value).toBe("0:43");
    expect(find("picker-refused")).toBeNull();
    // The two edge sentences are open; the ones between are text, marked as inside.
    expect(sentence(2).getAttribute("aria-expanded")).toBe("true");
    expect(sentence(8).getAttribute("aria-expanded")).toBe("true");
    expect(sentence(5).getAttribute("aria-expanded")).toBe("false");
    expect(sentence(5).getAttribute("aria-selected")).toBe("true");
    expect(sentence(9).getAttribute("aria-selected")).toBe("false");
    expect(word(23)?.getAttribute("aria-selected")).toBe("true");
    expect(word(22)?.getAttribute("aria-selected")).toBe("false");
    expect(word(87)?.getAttribute("aria-selected")).toBe("true");
    expect(word(88)?.getAttribute("aria-selected")).toBe("false");
  });

  it("the last word clicked first is still a pick; a third click starts a new one", async () => {
    await show(talk(30, 10));
    await clickWord(87, 10);
    await clickWord(23, 10);
    expect(need("picker-length").textContent).toBe(pickerCopy.seconds(32));
    await clickWord(50, 10);
    expect(need("picker-length").textContent).toBe("");
    expect((need("picker-from") as HTMLInputElement).value).toBe("0:25");
    expect((need("picker-to") as HTMLInputElement).value).toBe("");
  });

  it.each([
    ["under 15 seconds", 20, 40, "too_short", pickerCopy.refused.too_short],
    ["under 5 words", 20, 22, "too_few_words", pickerCopy.refused.too_few_words],
    ["over 90 seconds", 20, 210, "too_long", pickerCopy.refused.too_long],
  ] as const)("refuses a pick %s, by the word times", async (_name, first, last, why, words) => {
    await show(talk(30, 10));
    await clickWord(first, 10);
    await clickWord(last, 10);
    expect(need("picker-refused").getAttribute("data-why")).toBe(why);
    expect(need("picker-refused").textContent).toBe(words);
    expect(need("picker-refused").getAttribute("role")).toBe("alert");
  });

  it("two typed times snap to the nearest word edges", async () => {
    await show(talk(30, 10));
    await type("picker-from", "0:1");
    expect(need("picker-length").textContent).toBe("");
    await type("picker-from", "0:10");
    await type("picker-to", "0:40");
    // 10.0 s is word 20's start; 40.0 s is nearest word 79's end (39.9 s).
    expect(word(20)?.getAttribute("aria-selected")).toBe("true");
    expect(word(79)?.getAttribute("aria-selected")).toBe("true");
    expect(need("picker-length").textContent).toBe(pickerCopy.seconds(30));
    expect(find("picker-refused")).toBeNull();
    // The typed text stays as typed.
    expect((need("picker-from") as HTMLInputElement).value).toBe("0:10");
  });

  it("a typed time outside the video is refused in words; an end before the start is no pick", async () => {
    await show(talk(30, 10), 150_000);
    await type("picker-from", "0:10");
    await type("picker-to", "2:31");
    expect(need("picker-refused").textContent).toBe(pickerCopy.refused.outside);
    expect(need("picker-length").textContent).toBe("");
    await type("picker-to", "0:05");
    expect(find("picker-refused")).toBeNull();
    expect(need("picker-length").textContent).toBe("");
    expect((need("picker-from") as HTMLInputElement).value).toBe("");
    // An hour's form is read too.
    await type("picker-from", "0:00:10");
    expect(word(20)?.getAttribute("aria-selected")).toBe("true");
  });

  it("the search says how many places, and a place opens its sentence", async () => {
    const said = (index: number): string => (index === 57 ? "Zebra," : index === 58 ? "crossing" : index === 203 ? "zebras" : `w${String(index)}`);
    await show(talk(30, 10, said));
    expect(find("picker-count")).toBeNull();
    await type("picker-search", "z");
    expect(find("picker-count")).toBeNull();
    await type("picker-search", "zebra");
    expect(need("picker-count").textContent).toBe(pickerCopy.places(2));
    const places = need("picker-places").querySelectorAll("button");
    expect(places).toHaveLength(2);
    expect(places[0]?.textContent).toContain("0:28");
    expect(places[0]?.querySelector("mark")?.textContent).toBe("Zebra,");
    await type("picker-search", "zebra cross");
    expect(need("picker-count").textContent).toBe(pickerCopy.places(1));
    await click(need("picker-places").querySelector("mark"));
    expect(sentence(5).getAttribute("aria-expanded")).toBe("true");
    expect(need("picker-list").getAttribute("aria-activedescendant")).toBe(word(57)?.id);
    // Finding a place marks nothing.
    expect(word(57)?.getAttribute("aria-selected")).toBe("false");
    await type("picker-search", "nowhere");
    expect(need("picker-count").textContent).toBe(pickerCopy.places(0));
    expect(find("picker-places")).toBeNull();
  });

  it("the search stops at 200 places and says so", async () => {
    await show(talk(60, 10, () => "again"));
    await type("picker-search", "again");
    expect(need("picker-count").textContent).toBe(pickerCopy.firstPlaces(200));
    expect(need("picker-places").querySelectorAll("button")).toHaveLength(200);
  });

  it("the keyboard: arrows move by sentence and by word, Enter marks the first and the last word", async () => {
    await show(talk(30, 10));
    const list = need("picker-list");
    expect(list.getAttribute("aria-activedescendant")).toBe(sentence(0).id);
    await key("ArrowDown");
    await key("ArrowDown");
    expect(list.getAttribute("aria-activedescendant")).toBe(sentence(2).id);
    await key("ArrowUp");
    expect(list.getAttribute("aria-activedescendant")).toBe(sentence(1).id);
    // Right goes into the sentence's words, and on over the sentence's edge.
    await key("ArrowRight");
    expect(list.getAttribute("aria-activedescendant")).toBe(word(10)?.id);
    await key("ArrowLeft");
    expect(list.getAttribute("aria-activedescendant")).toBe(word(9)?.id);
    await key("ArrowRight");
    await key("ArrowRight");
    await key("Enter");
    expect(word(11)?.getAttribute("aria-selected")).toBe("true");
    expect((need("picker-from") as HTMLInputElement).value).toBe("0:05");
    // Down to a sentence: Enter there ends the pick on its last word.
    for (let i = 0; i < 4; i += 1) await key("ArrowDown");
    expect(list.getAttribute("aria-activedescendant")).toBe(sentence(5).id);
    await key("Enter");
    expect(word(59)?.getAttribute("aria-selected")).toBe("true");
    // Word 11 starts at 5.5 s; word 59 ends at 29.9 s.
    expect(need("picker-length").textContent).toBe(pickerCopy.seconds(24));
  });

  it("a key the list does not use is left to the browser (Tab leaves the list)", async () => {
    await show(talk(3, 10));
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    const down = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
    await act(async () => {
      need("picker-list").dispatchEvent(tab);
      need("picker-list").dispatchEvent(down);
      await Promise.resolve();
    });
    expect(tab.defaultPrevented).toBe(false);
    expect(down.defaultPrevented).toBe(true);
    // One stop of Tab: no row and no word is a stop of its own.
    expect(host.querySelectorAll("[data-s][tabindex], [data-w][tabindex]")).toHaveLength(0);
  });

  it("the title holds at most 60 characters; 'Cancel' closes", async () => {
    await show(talk(3, 10));
    expect((need("picker-title") as HTMLInputElement).maxLength).toBe(60);
    await click(need("picker-close"));
    expect(closed).toBe(1);
  });
});

describe("'Make this short' (P447)", () => {
  const make = (): HTMLButtonElement => need("picker-make") as HTMLButtonElement;

  it("is alive only for a whole pick that is not refused", async () => {
    await show(talk(30, 10));
    expect(make().disabled).toBe(true);
    await clickWord(23, 10);
    expect(make().disabled).toBe(true);
    await clickWord(87, 10);
    expect(make().disabled).toBe(false);
    await clickWord(20, 10);
    await clickWord(22, 10);
    expect(need("picker-refused").getAttribute("data-why")).toBe("too_few_words");
    expect(make().disabled).toBe(true);
    expect(pick.calls).toEqual([]);
  });

  it("hands the two words and the title over, and closes once the short is stored", async () => {
    await show(talk(30, 10));
    await clickWord(23, 10);
    await clickWord(87, 10);
    await type("picker-title", "My own title");
    await click(make());
    expect(pick.calls).toEqual([[{ first: 23, last: 87 }, "My own title"]]);
    expect(closed).toBe(1);
  });

  it("while the door has the pick the button waits; a refusal of the door is shown here, in its words", async () => {
    pick.wait = true;
    await show(talk(30, 10));
    await clickWord(23, 10);
    await clickWord(87, 10);
    await click(make());
    expect(make().disabled).toBe(true);
    expect(closed).toBe(0);
    await act(async () => {
      pick.tell?.("too_long");
      await Promise.resolve();
    });
    expect(closed).toBe(0);
    expect(need("picker-refused").getAttribute("data-why")).toBe("too_long");
    expect(need("picker-refused").textContent).toBe(pickerCopy.refused.too_long);
    expect(make().disabled).toBe(true);
    // Another pick takes the door's word away.
    await clickWord(40, 10);
    expect(find("picker-refused")).toBeNull();
  });

  it("a batch that did not come to the door leaves the picker as it was", async () => {
    pick.says = "held";
    await show(talk(30, 10));
    await clickWord(23, 10);
    await clickWord(87, 10);
    await click(make());
    expect(closed).toBe(0);
    expect(find("picker-refused")).toBeNull();
    expect(make().disabled).toBe(false);
  });

  it("is held back while a later batch cannot start", async () => {
    await show(talk(30, 10), 600_000, true);
    await clickWord(23, 10);
    await clickWord(87, 10);
    expect(make().disabled).toBe(true);
  });

  it("a title with a number nobody said in the pick is refused before the button", async () => {
    const said = (index: number): string => (index === 30 ? "$10,000" : `w${String(index)}`);
    await show(talk(30, 10, said));
    await clickWord(23, 10);
    await clickWord(87, 10);
    await type("picker-title", "How I made 500");
    expect(need("picker-title-number").textContent).toBe(pickerCopy.titleNumber);
    expect(make().disabled).toBe(true);
    // A number that was said, in the same digits.
    await type("picker-title", "How I made 10,000");
    expect(find("picker-title-number")).toBeNull();
    expect(make().disabled).toBe(false);
    // Before a pick nothing was said yet, so nothing is claimed.
    await clickWord(40, 10);
    await type("picker-title", "500 things");
    expect(find("picker-title-number")).toBeNull();
  });
});
