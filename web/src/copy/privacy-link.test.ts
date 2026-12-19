// The privacy page's section on YouTube links (docs/link DC-43), and the settings page's row for their event (DC-45).

import { beforeEach, expect, it, vi } from "vitest";

import { ANALYTICS_EVENT_DOCS } from "../gen/api";

const m = vi.hoisted(() => ({ link_source: false }));
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, get link_source() { return m.link_source; } } };
});

const messagesWith = async (link: boolean) => {
  m.link_source = link;
  return (await import("./messages")).messages;
};

beforeEach(() => void vi.resetModules());

it("the privacy page says what happens to a pasted link, once, where a link can be pasted", async () => {
  const { sections } = (await messagesWith(true)).legal.docs.privacy;
  const links = sections.filter(({ heading }) => heading === "YouTube links");
  expect(links).toHaveLength(1);
  const text = links[0]?.body.join(" ") ?? "";
  expect(text).toMatch(/^When you paste a YouTube link, Offcut Helper, a program on your own computer,/);
  expect(text).toContain("The link, the video's title and the video itself are never sent to Offcut's servers.");
  expect(text).toContain("until you start another video");
});

it("with the flag off the privacy page is the one before this release", async () => {
  const { sections } = (await messagesWith(false)).legal.docs.privacy;
  expect(JSON.stringify(sections)).not.toContain("YouTube");
  const on = (await messagesWith(true)).legal.docs.privacy.sections;
  expect(sections.length).toBeGreaterThan(4);
  expect(on.filter(({ heading }) => heading !== "YouTube links").map(({ heading }) => heading)).toEqual(sections.map(({ heading }) => heading));
});

it("the settings page names the event that a link sends", async () => {
  expect((await messagesWith(false)).settings.events.link_import).toBe("How a pasted link ended");
  expect(ANALYTICS_EVENT_DOCS.find(({ name }) => name === "link_import")?.description).toContain("never the link or the video's name");
});
