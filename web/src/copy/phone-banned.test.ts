// App (docs/app §12.5, P493): no word of a computer in anything a phone can draw, strings and functions, over every copy
// file there is; and the texts that stand in lists, each found by its own words.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { KEEPS_ITS_WORDS, PHONE_BANNED } from "./phone-banned";

const m = vi.hoisted(() => ({ link_source: false }));
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, get link_source() { return m.link_source; } } };
});

/** What a phone never draws, each with its reason. Anything else has an entry in `phone-overlay.ts`. */
const NEVER: readonly (readonly [where: RegExp, why: string])[] = [
  [/^landing\.|^messages\.messages\.(landing|pricing)\./u, "the landing page: a phone's ordinary Chrome keeps today's words, the app never shows it (AP-1)"],
  [/^messages\.messages\.capability\./u, "the browser check's two lines stand on the landing page alone (D-1232)"],
  [/^link\./u, "a pasted link needs a program on a computer: a phone has no box for it"],
  [/^(privacy-link\.privacyLink|messages\.messages\.legal\.docs\.privacy\.sections\.\d+)\.body\.0$/u, "the section on YouTube links is about that program"],
  [/^background\.(backgroundPanel|backgroundRun|backgroundNotes|backgroundFailed|titleBehind)\./u, "a new background and the title behind the head: made on a computer alone, a phone has neither section (D-1262)"],
  [/^messages\.messages\.shortcuts\./u, "a phone has no keyboard sheet"],
  [/^messages\.messages\.transcription\.(cloudLine|deviceLine|signedOutLine|fallbackToast|limitToast)$/u, "captions on the device: a phone has no such choice and never falls back to it (D-1031)"],
  [/^messages\.messages\.unsupported\.supportedList$/u, "a phone that cannot run Offcut reads the reason only (P490)"],
];

const BANNED = new RegExp(`(^|[^a-z])(${PHONE_BANNED.join("|")})([^a-z]|$)`, "iu");
type Said = { where: string; text: string };

/** Every string and the source of every function of the copy files, as a phone has them. A new copy file is met by itself. */
async function said(link: boolean): Promise<{ all: Said[]; messages: typeof import("./messages").messages }> {
  m.link_source = link;
  vi.resetModules();
  const files = import.meta.glob<Record<string, unknown>>(["./*.ts", "!./*.test.ts", "!./phone-banned.ts"]);
  const { layPhoneWords } = await import("./phone-overlay");
  layPhoneWords();
  const all: Said[] = [];
  const met = new Set<unknown>();
  const walk = (value: unknown, where: string): void => {
    if (typeof value === "string") {
      all.push({ where, text: value });
    } else if (typeof value === "function") {
      all.push({ where, text: (value as () => unknown).toString() });
    } else if (typeof value === "object" && value !== null && !met.has(value)) {
      met.add(value);
      Object.entries(value).forEach(([name, one]) => { walk(one, `${where}.${name}`); });
    }
  };
  for (const [file, load] of Object.entries(files)) {
    // The overlay's own lists quote today's words; what they lay is read where it lands.
    if (file !== "./phone-overlay.ts") walk(await load(), file.slice(2, -3));
  }
  walk((await import("../gen/api")).ANALYTICS_EVENT_DOCS, "events");
  return { all, messages: (await import("./messages")).messages };
}

beforeEach(() => void vi.resetModules());

describe("the words of a computer", () => {
  it.each([false, true])("none is left in what a phone can draw (a link can be pasted: %s)", async (link) => {
    const { all } = await said(link);
    expect(all.length).toBeGreaterThan(900);
    const found = all.filter(({ text }) => BANNED.test(text));
    expect(found.filter(({ where }) => !NEVER.some(([never]) => never.test(where)))).toEqual([]);
    for (const [never, why] of NEVER) {
      expect(found.some(({ where }) => never.test(where)), `no longer needed: ${why}`).toBe(true);
    }
  });
  it("only the section on YouTube links keeps them, on the legal pages", async () => {
    const { messages } = await said(true);
    const keep = Object.values(messages.legal.docs).flatMap(({ sections }) => sections).filter(({ heading, body }) => BANNED.test([heading, ...body].join(" ")));
    expect(keep.map(({ heading }) => heading)).toEqual([KEEPS_ITS_WORDS]);
  });
});

describe("the texts that stand in lists (D-1234)", () => {
  /** Every string under a tree, in order. */
  const strings = (tree: unknown): string[] => (typeof tree === "string" ? [tree] : typeof tree === "object" && tree !== null ? Object.values(tree).flatMap(strings) : []);

  it("each piece is still in today's text, once: a sentence that changes there is met here", async () => {
    const { phoneLegal, phoneLists } = await import("./phone-overlay");
    const { messages } = await import("./messages");
    const { controlLegal } = await import("./control");
    const { broll } = await import("./broll");
    for (const [doc, sections] of Object.entries(phoneLegal)) {
      for (const [heading, pieces] of Object.entries(sections)) {
        const body = messages.legal.docs[doc as keyof typeof phoneLegal].sections.find((one) => one.heading === heading)?.body ?? [];
        for (const [today] of pieces) expect(body.filter((text) => text.split(today).length === 2), `${heading}: ${today}`).toHaveLength(1);
      }
    }
    const lists = strings([messages.settings.rows, controlLegal.rows, broll.legal.privacy.body]);
    for (const [today] of phoneLists) expect(lists.filter((text) => text.split(today).length === 2), today).toHaveLength(1);
  });

  it.each([false, true])("a legal section's words land under its own heading (a link can be pasted: %s)", async (link) => {
    m.link_source = link;
    const today = structuredClone((await import("./messages")).messages.legal.docs);
    const { phoneLegal } = await import("./phone-overlay");
    const { messages } = await said(link);
    for (const doc of ["terms", "privacy", "refunds"] as const) {
      const now = messages.legal.docs[doc].sections;
      expect(now.map(({ heading }) => heading)).toEqual(today[doc].sections.map(({ heading }) => heading));
      now.forEach(({ heading, body }, i) => {
        const pieces = phoneLegal[doc]?.[heading] ?? [];
        const before = today[doc].sections[i]?.body ?? [];
        expect(body).toHaveLength(before.length);
        if (pieces.length === 0) expect(body, heading).toEqual(before);
        for (const [, phone] of pieces) expect(body.join("\n"), heading).toContain(phone);
      });
    }
    expect(messages.legal.docs.privacy.sections.some(({ heading }) => heading === KEEPS_ITS_WORDS)).toBe(link);
  });

  it("says who receives what in the same names as today", async () => {
    const names = /Groq|DeepInfra|DeepSeek|Pixabay|China|Vercel|Render|Neon|Cloudflare|Brevo|Dodo Payments|90 days|12 months|14 days|not store|never sent|Neither/gu;
    const facts = async () => {
      const { messages } = await import("./messages");
      const { controlLegal } = await import("./control");
      const { broll } = await import("./broll");
      return strings([messages.legal.docs, messages.settings.rows, controlLegal.rows, broll.legal, broll.leaves]).flatMap((text) => text.match(names) ?? []);
    };
    const before = await facts();
    (await import("./phone-overlay")).layPhoneWords();
    expect(before.length).toBeGreaterThan(25);
    expect(await facts()).toEqual(before);
  });
});
