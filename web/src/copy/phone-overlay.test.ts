import { beforeEach, describe, expect, it, vi } from "vitest";

/** The overlay writes over the copy, so every case has a copy of its own. */
async function fresh() {
  vi.resetModules();
  const overlay = await import("./phone-overlay");
  const { messages } = await import("./messages");
  return { ...overlay, messages };
}

beforeEach(() => {
  vi.resetModules();
});

/** Every path of a tree of words that ends in a string or a function. */
function leaves(tree: object, before = ""): string[] {
  return Object.entries(tree).flatMap(([name, value]: [string, unknown]) =>
    typeof value === "object" && value !== null ? leaves(value, `${before}${name}.`) : [`${before}${name}`],
  );
}

describe("layPhoneWords", () => {
  it("lays a function and a string, and leaves the words beside them", async () => {
    const { layPhoneWords, messages } = await fresh();
    const title: string = messages.signIn.title;
    expect(messages.signIn.sentBody("a@b.c")).toContain("on this computer");
    layPhoneWords();
    expect(messages.signIn.sentBody("a@b.c")).toBe("We sent a sign-in link to a@b.c. Open the link on this phone.");
    expect(messages.unsupported.reasons.UNSUPPORTED_WEBGPU).toBe("This phone's graphics are not supported yet.");
    expect(messages.signIn.title).toBe(title);
  });
  it("lays every entry it has", async () => {
    const { layPhoneWords, phoneOverlay, messages } = await fresh();
    layPhoneWords();
    const read = (tree: unknown, path: string): unknown =>
      path.split(".").reduce<unknown>((at, name) => (at as Record<string, unknown>)[name], tree);
    const paths = leaves(phoneOverlay.messages ?? {});
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect(read(messages, path), path).toBe(read(phoneOverlay.messages, path));
    }
  });
});

describe("the anonymous events Settings names (P492)", () => {
  it("each lands on the event of its name, and the others keep their words", async () => {
    const { layPhoneWords, phoneEvents, messages } = await fresh();
    const { ANALYTICS_EVENT_DOCS } = await import("../gen/api");
    const before = ANALYTICS_EVENT_DOCS.map((doc) => ({ ...doc }));
    layPhoneWords();
    expect(ANALYTICS_EVENT_DOCS).toEqual(before.map((doc) => ({ ...doc, description: phoneEvents[doc.name] ?? doc.description })));
    const drawn = ANALYTICS_EVENT_DOCS.map((doc) => `${messages.settings.events[doc.name]} ${doc.description}`).join(" ");
    expect(drawn).not.toMatch(/upgrade|\bplan is\b|\$/iu);
  });
});

describe("the landing page (P492, D-1232)", () => {
  it("a phone's ordinary Chrome keeps its words, and the two of the browser check", async () => {
    const { layPhoneWords, messages } = await fresh();
    const landing = await import("./landing");
    const said = () => JSON.stringify([messages.landing, messages.capability, landing], (_name, value: unknown) => (typeof value === "function" ? (value as () => unknown).toString() : value));
    const before = said();
    layPhoneWords();
    expect(said()).toBe(before);
  });
});

describe("layOver", () => {
  it("refuses a name the copy does not have, and a word of another kind", async () => {
    const { layOver } = await fresh();
    expect(() => layOver({ a: "x" }, { b: "y" })).toThrow("b");
    expect(() => layOver({ a: "x" }, { a: () => "y" })).toThrow("a");
    expect(() => layOver({ a: ["x"] }, { a: "y" })).toThrow("a");
  });
  it("reaches the three copies spread into the messages", async () => {
    const { layOver, messages } = await fresh();
    const { planKindNames, planFoundLines } = await import("./plan");
    const { longRejections } = await import("./long");
    // Where `layPhoneWords` writes a second time, each of the three objects' names stands with the same words.
    for (const [part, whole] of [[planKindNames, messages.visuals.kind], [planFoundLines, messages.feed.eventFound], [longRejections, messages.rejections]] as const) {
      expect(whole).toMatchObject(part);
      const name = Object.keys(part)[0] as string;
      const word = (part as Record<string, unknown>)[name];
      layOver(whole, { [name]: word });
      expect((whole as Record<string, unknown>)[name]).toBe(word);
    }
  });
});

describe("the words that are copied when their file is imported", () => {
  it("have no entry: the overlay would not reach them (§6.9)", async () => {
    const { phoneOverlay } = await fresh();
    const paths = leaves(phoneOverlay);
    const unreached = [
      /^messages\.panel\.(captions|style|visuals|framing)$/u,
      /^(messages\.cuts|cutsCopy)\.title$/u,
      /^messages\.editor\.startOver$/u,
      /^messages\.export\.question\.(yes|smallEdits|no)$/u,
      /^messages\.style\.(clean|bold|mono)(Line)?$/u,
      /^(messages\.plan|planCopy)\.glow(Line)?$/u,
      /^(messages\.look|lookCopy)\.styles\./u,
    ];
    expect(paths.filter((path) => unreached.some((one) => one.test(path)))).toEqual([]);
  });
});
