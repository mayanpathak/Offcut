// V6.10 (P553; v6.10implementation §12, §15.4): the person's brand as they use it, from end to end. Project
// `media-brand`, on dist-brand/ (every flag and `brand_kit` on), real workers, the fake API, on a development machine
// only. Each case is one walk on one page:
//
//   one short: a colour typed letter by letter, a second one, a font, a JPEG as the logo, its corner; the drawing
//   list, and the exported file, hold them; "Use my brand" off, undone, on; a colour typed and "Export" as the next
//   press; the logo's file taken away behind the page's back, and back again;
//   the list: six shorts prepared while the colour changes twice, all exported with the last colour; their pictures,
//   after a reload too, and a second reload draws none again;
//   the account: signed out no brand, another person's page has none, back it is there;
//   Free: the line beside Export, and a file with nothing of the brand;
//   the form at 360 px, and by keyboard only.
//
// The logo and the colours are made up, and are none of the film's own: a pixel of them in a file is the brand's.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { brandExport, brandForm } from "../src/copy/brand";
import { messages } from "../src/copy/messages";
import { exportTo, outDurationMs, timeMapOf } from "./helpers/cuts";
import type { FakeApi, FakeSession } from "./helpers/fake-api";
import { dropFile, genFixture, opfsList, patient, readIndexedDb } from "./helpers/fixtures";
import { openLong, signedInCloud, sourceStoreAll } from "./helpers/long-windows";
import { SHORTS_12MIN, storedShorts } from "./helpers/shorts";
import { opfsFile } from "./helpers/vision";

const LONG = genFixture("long_12min.mp4");
const MAIN = "ff8877";
const SECOND = "8affc1";
const OTHER_MAIN = "ff9ad5";
const LOGO = "d14f2b";
/** The logo's box in the picture: 200 × 72, 48 from the edges. */
const LEFT = { x: 48, y: 48, w: 200, h: 72 };
const RIGHT = { ...LEFT, x: 1080 - 48 - 200 };
const WHOLE = { x: 0, y: 0, w: 1080, h: 1920 };
const WIDTH = 1080;
/** The logo as the drawing list names it. */
const LOGO_IMAGE = 3000;

// A press that finds nothing to press says so soon.
test.use({ actionTimeout: 30_000 });

let scratch = "";
let logoFile = "";
test.beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "offcut-brand-"));
  logoFile = path.join(scratch, "logo.jpg");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=0x${LOGO}:s=400x144`, "-frames:v", "1", "-q:v", "1", logoFile]);
});
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Box = typeof LEFT;
type List = { cmds: (string | Record<string, { image?: number; rect?: Box }>)[] };
type Hooks = { __offcutDev: { frameList(at: number): Promise<List | null> } };
const rgb = (hex: string): number[] => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** One frame of a file, as rows of red, green and blue. */
function frameOf(file: string, frame: number): Buffer {
  return execFileSync("ffmpeg", ["-v", "error", "-ss", ((frame - 0.25) / 30).toFixed(4), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

/** How many pixels of `box` have this colour, as near as an encoder keeps it. */
function pixels(picture: Buffer, hex: string, box: Box = WHOLE): number {
  const want = rgb(hex);
  let count = 0;
  for (let y = box.y; y < box.y + box.h; y += 1) {
    for (let x = box.x; x < box.x + box.w; x += 1) {
      const at = (y * WIDTH + x) * 3;
      if (want.every((value, i) => Math.abs((picture[at + i] ?? 0) - value) <= 18)) {
        count += 1;
      }
    }
  }
  return count;
}
/** The logo's flat box fills its place: all of it but the rim. */
const FULL = LEFT.w * LEFT.h * 0.9;

/** The drawing list of every fifth frame of the open short: where the logo stands, and which of `colours` are drawn. */
async function drawn(page: Page, colours: string[]): Promise<{ frame: number; logo: Box | null; colours: string[] }[]> {
  const ms = outDurationMs(await timeMapOf(page));
  const names = colours.map((hex) => {
    const [r = 0, g = 0, b = 0] = rgb(hex);
    return [hex, `"r":${String(r)},"g":${String(g)},"b":${String(b)}`] as const;
  });
  return page.evaluate(
    async ({ ms, names, image }) => {
      const out: { frame: number; logo: Box | null; colours: string[] }[] = [];
      for (let frame = 0; (frame * 1000) / 30 < ms; frame += 5) {
        const list = await (window as unknown as Hooks).__offcutDev.frameList(Math.ceil((frame * 1000) / 30));
        const cmds = list?.cmds ?? [];
        const text = JSON.stringify(cmds);
        const logo = cmds.map((c) => (typeof c === "string" ? undefined : c.Image)).find((c) => c?.image === image);
        out.push({ frame, logo: logo?.rect ?? null, colours: names.filter(([, name]) => text.includes(name)).map(([hex]) => hex) });
      }
      return out;
    },
    { ms, names, image: LOGO_IMAGE },
  );
}
/** The logo's place in the list. The preview may be drawn smaller than an export: its size is read as 200 wide. */
async function logoPlace(page: Page): Promise<Box | undefined> {
  const box = (await drawn(page, [])).find((f) => f.logo !== null)?.logo;
  const scale = LEFT.w / (box?.w ?? LEFT.w);
  return box === undefined || box === null ? undefined : { x: box.x * scale, y: box.y * scale, w: box.w * scale, h: box.h * scale };
}
/** The brand as the list draws it: how many of its frames have the logo, and each colour. */
async function holds(page: Page, colours: string[]): Promise<Record<string, number>> {
  const frames = await drawn(page, colours);
  return Object.fromEntries([["logo", frames.filter((f) => f.logo !== null).length], ...colours.map((hex) => [hex, frames.filter((f) => f.colours.includes(hex)).length] as const)]);
}

const cards = (page: Page) => page.getByTestId("short-card");
const code = (page: Page, which: "brand-main" | "brand-second") => page.getByTestId(which).locator("input[type=text]");
/** The colour typed as a person does: into the field, over what stands there, letter by letter. */
async function typeColour(page: Page, which: "brand-main" | "brand-second", hex: string): Promise<void> {
  const field = code(page, which);
  await field.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type(hex, { delay: 70 });
  await expect(field).toHaveValue(new RegExp(`^${hex}$`, "iu"));
}

/** A page of the app without a load, so that what is under way goes on. */
const go = (page: Page, to: string): Promise<void> =>
  page.evaluate((to) => {
    history.pushState({}, "", to);
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  }, to);

/** The folder a batch is saved into: the browser's folder picker answers with one of the page's own storage. */
const FOLDER = "e2e-chosen-folder";
async function pickerChooses(page: Page): Promise<void> {
  await page.addInitScript((name) => {
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: async () => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true }),
    });
  }, FOLDER);
}
/** A file of that folder, on this computer. */
async function fromFolder(page: Page, name: string): Promise<string> {
  const arriving = page.waitForEvent("download");
  await page.evaluate(
    async ({ folder, name }) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(await (await dir.getFileHandle(name)).getFile());
      anchor.download = name;
      anchor.click();
    },
    { folder: FOLDER, name },
  );
  const file = path.join(scratch, name);
  await (await arriving).saveAs(file);
  return file;
}

/** From the drop to the list of six cards, the first of them being prepared. */
async function startList(page: Page, session: FakeSession): Promise<FakeApi> {
  await pickerChooses(page);
  const api = await openLong(page, { ...signedInCloud(), session, shorts: { response: SHORTS_12MIN } });
  await dropFile(page, LONG);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
  await expect(cards(page)).toHaveCount(SHORTS_12MIN.plan.shorts.length, { timeout: patient(120_000) });
  return api;
}
const allReady = (page: Page): Promise<void> =>
  expect(page.locator('[data-testid="short-card"][data-state="ready"]')).toHaveCount(SHORTS_12MIN.plan.shorts.length, { timeout: patient(240_000) });

/** A short of the list opened, at its Style tab. */
async function openShort(page: Page, n: number): Promise<void> {
  await cards(page).nth(n).getByTestId("short-open").click();
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(120_000) });
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 60_000 });
  await page.getByRole("tab", { name: "Style" }).click();
  await expect(page.getByTestId("brand-form")).toBeVisible();
}

/** What a file shows at the frames where the list draws each thing. */
function expectBrand(file: string, frames: Awaited<ReturnType<typeof drawn>>, o: { main: string; second: string; logo: Box | null }): void {
  const withLogo = frames.filter((f) => f.logo !== null)[3];
  const withMain = frames.filter((f) => f.colours.includes(o.main))[3];
  const withSecond = frames.filter((f) => f.colours.includes(o.second))[1];
  expect(withMain, "the main colour is drawn").toBeDefined();
  expect(withSecond, "a number or a marked word is drawn in the second colour").toBeDefined();
  expect(pixels(frameOf(file, withMain?.frame ?? 0), o.main)).toBeGreaterThan(300);
  expect(pixels(frameOf(file, withSecond?.frame ?? 0), o.second)).toBeGreaterThan(300);
  const picture = frameOf(file, withLogo?.frame ?? 60);
  for (const place of [LEFT, RIGHT]) {
    const count = pixels(picture, LOGO, place);
    if (o.logo === place) {
      expect(count).toBeGreaterThan(FULL);
    } else {
      expect(count).toBeLessThan(200);
    }
  }
}

test("one short: the colours typed, the font, a JPEG as the logo; the file has them; off, undone, on; export right after a change; the logo's file gone and back", async ({ page }) => {
  test.setTimeout(patient(420_000));
  await startList(page, { plan: "creator" });
  await allReady(page);
  await openShort(page, 0);
  const none = await holds(page, [MAIN, SECOND]);
  expect(none).toEqual({ logo: 0, [MAIN]: 0, [SECOND]: 0 });

  // 1. The form filled as a person does. The second colour waits for the first.
  await expect(code(page, "brand-second")).toBeDisabled();
  await typeColour(page, "brand-main", MAIN);
  await typeColour(page, "brand-second", SECOND);
  await page.getByRole("radio", { name: brandForm.font.names.heavy }).click();
  await expect(page.getByRole("radio", { name: brandForm.font.names.heavy })).toBeChecked();
  await page.getByTestId("brand-logo-file").setInputFiles(logoFile);
  await expect(page.getByTestId("brand-logo")).toContainText(brandForm.logo.opaque);
  // The logo starts at the top left; the corner is a choice.
  await expect.poll(async () => (await holds(page, [MAIN, SECOND])).logo).toBeGreaterThan(5);
  expect(await logoPlace(page)).toEqual(LEFT);
  await page.getByRole("radio", { name: brandForm.logo.corners.top_right }).click();
  await expect.poll(() => logoPlace(page)).toEqual(RIGHT);
  const right = await drawn(page, [MAIN, SECOND]);
  const first = path.join(scratch, "one.mp4");
  await exportTo(page, first);
  expectBrand(first, right, { main: MAIN, second: SECOND, logo: RIGHT });
  await page.getByRole("radio", { name: brandForm.logo.corners.top_left }).click();
  await expect.poll(() => logoPlace(page)).toEqual(LEFT);

  // 2. "Use my brand" on this one short: off, a step back, off again, on.
  const branded = await holds(page, [MAIN, SECOND]);
  const use = page.getByTestId("use-my-brand");
  await use.click();
  await expect.poll(() => holds(page, [MAIN, SECOND])).toEqual(none);
  await page.getByTestId("undo").click();
  await expect.poll(() => holds(page, [MAIN, SECOND])).toEqual(branded);
  await use.click();
  await expect.poll(() => holds(page, [MAIN, SECOND])).toEqual(none);
  await use.click();
  await expect.poll(() => holds(page, [MAIN, SECOND])).toEqual(branded);

  // 3. A colour, and the very next press is "Export": the file has it.
  const second = path.join(scratch, "two.mp4");
  await typeColour(page, "brand-main", OTHER_MAIN);
  await exportTo(page, second);
  const left = await drawn(page, [OTHER_MAIN, SECOND]);
  expectBrand(second, left, { main: OTHER_MAIN, second: SECOND, logo: LEFT });

  // 4. The logo's file taken away behind the page's back: the short is exported without it, and that is said. With the
  //    file there again the same export is made again, and has it.
  const [name = ""] = await opfsList(page, "brand");
  const kept = await opfsFile(page, `brand/${name}`);
  expect(kept?.bytes.length).toBeGreaterThan(50);
  await page.evaluate(async (name) => (await (await navigator.storage.getDirectory()).getDirectoryHandle("brand")).removeEntry(name), name);
  await page.getByTestId("shorts-back").click();
  await expect(cards(page)).toHaveCount(6, { timeout: 60_000 });
  await page.reload();
  await expect(cards(page)).toHaveCount(6, { timeout: 60_000 });
  await openShort(page, 0);
  await expect(page.getByTestId("brand-logo")).toContainText(brandForm.logo.refused.not_a_picture);
  // Another colour than the last export's, or that finished file, with its logo, would be handed over again.
  await typeColour(page, "brand-main", MAIN);
  const third = path.join(scratch, "three.mp4");
  await exportTo(page, third);
  await expect(page.getByText(brandExport.noLogo)).toBeVisible();
  const gone = await drawn(page, [MAIN, SECOND]);
  expect(gone.filter((f) => f.logo !== null)).toEqual([]);
  const frames = gone.map((f, i) => ({ ...f, logo: left[i]?.logo ?? null }));
  expectBrand(third, frames, { main: MAIN, second: SECOND, logo: null });
  await page.evaluate(
    async ({ name, bytes }) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("brand", { create: true });
      const file = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await file.write(new Uint8Array(bytes));
      await file.close();
    },
    { name, bytes: [...(kept?.bytes ?? [])] },
  );
  await expect(page.getByText(brandExport.noLogo)).toHaveCount(0, { timeout: 30_000 });
  const fourth = path.join(scratch, "four.mp4");
  await exportTo(page, fourth);
  await expect(page.getByText(brandExport.noLogo)).toHaveCount(0);
  expectBrand(fourth, frames, { main: MAIN, second: SECOND, logo: LEFT });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

/** How many pixels of each card's picture have this colour, or one near it: a picture is a small WebP or JPEG. */
const inPictures = (page: Page, hex: string): Promise<number[]> =>
  page.evaluate(async (want) => {
    const out: number[] = [];
    for (const card of document.querySelectorAll('[data-testid="short-card"]')) {
      const img = card.querySelector("img");
      if (img === null || !img.complete || img.naturalWidth === 0) {
        out.push(-1);
        continue;
      }
      const picture = await createImageBitmap(img);
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      const context = canvas.getContext("2d");
      context?.drawImage(picture, 0, 0);
      const { data } = context?.getImageData(0, 0, picture.width, picture.height) ?? { data: new Uint8ClampedArray() };
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (want.every((value, k) => Math.abs((data[i + k] ?? 0) - value) <= 24)) {
          count += 1;
        }
      }
      out.push(count);
    }
    return out;
  }, rgb(hex));

test("the list: the colour changes twice while six shorts are prepared; every file and every picture has the last one, after a reload too", async ({ page }) => {
  test.setTimeout(patient(600_000));
  await startList(page, { plan: "creator" });
  const six = SHORTS_12MIN.plan.shorts.length;
  await go(page, "/settings");
  await expect(page.getByTestId("brand-form")).toBeVisible();
  const readyNow = async () => (await storedShorts(page)).filter((row) => row.state === "ready").length;
  for (const [at, hex] of [[1, SECOND], [3, MAIN]] as const) {
    await expect.poll(readyNow, { timeout: patient(120_000), intervals: [50] }).toBeGreaterThanOrEqual(at);
    expect(await readyNow(), "the queue is still at work").toBeLessThan(six);
    await typeColour(page, "brand-main", hex);
  }
  await go(page, "/app/long");
  await allReady(page);
  expect((await storedShorts(page)).map((row) => row.state)).toEqual(Array.from({ length: six }, () => "ready"));

  for (let n = 0; n < six; n += 1) {
    await cards(page).nth(n).getByTestId("short-keep").click();
  }
  await page.getByTestId("shorts-export-start").click();
  await expect(page.getByTestId("shorts-export")).toHaveAttribute("data-phase", "done", { timeout: patient(300_000) });
  await expect(page.getByTestId("shorts-export-retry")).toHaveCount(0);
  const names = await opfsList(page, FOLDER);
  expect(names).toHaveLength(six);
  for (const name of names) {
    const file = await fromFolder(page, name);
    // The title of a short's first seconds has a word in the main colour.
    const picture = frameOf(file, 30);
    expect(pixels(picture, MAIN), `${name} has the last colour`).toBeGreaterThan(300);
    expect(pixels(picture, SECOND), `${name} has nothing of the one before`).toBeLessThan(100);
  }

  // The pictures, once the list rests; then after a reload; and a second reload draws none again.
  const all = async () => (await inPictures(page, MAIN)).filter((count) => count > 30).length;
  await page.getByTestId("shorts-export-close").click();
  await expect.poll(all, { timeout: patient(60_000) }).toBe(six);
  const times = async () => Promise.all((await storedShorts(page)).map(async (row) => (await opfsFile(page, (row as unknown as { posterPath: string }).posterPath))?.writtenAt));
  await page.reload();
  await expect(cards(page)).toHaveCount(six, { timeout: 60_000 });
  await expect.poll(all, { timeout: patient(60_000) }).toBe(six);
  await page.waitForTimeout(2_500);
  const before = await times();
  expect(before.every((time) => time !== undefined)).toBe(true);
  await page.reload();
  await expect.poll(all, { timeout: patient(60_000) }).toBe(six);
  await page.waitForTimeout(4_000);
  expect(await times()).toEqual(before);
});

test("whose it is: signed out no brand, another person has none, back it is there", async ({ page }) => {
  const api = await openLong(page, { ...signedInCloud(), session: { plan: "creator" } });
  await page.goto("/settings");
  await expect(code(page, "brand-main")).toBeEnabled({ timeout: 30_000 });
  await typeColour(page, "brand-main", MAIN);
  await page.getByTestId("brand-logo-file").setInputFiles(logoFile);
  await expect(page.getByTestId("brand-logo-on")).toBeVisible();
  await expect.poll(async () => JSON.stringify(await readIndexedDb(page, "entitlement", "current"))).toContain("token");
  // The table of the same page says that it never leaves.
  await expect(page.getByTestId("brand-leaves")).toBeVisible();

  const signOut = async (): Promise<void> => {
    await go(page, "/account");
    await page.getByRole("button", { name: messages.account.signOut }).click();
    await expect(page.getByTestId("account-signed-in")).toHaveCount(0);
    await go(page, "/settings");
    await expect(page.getByTestId("brand-signed-out")).toBeVisible();
    await expect(page.getByTestId("brand-form")).toHaveCount(0);
  };
  const signIn = async (session: FakeSession): Promise<void> => {
    api.account.session = session;
    await page.goto("/auth/callback?token=a-link");
    await expect(page.getByTestId("callback-done")).toBeVisible();
    await page.goto("/settings");
    await expect(code(page, "brand-main")).toBeEnabled({ timeout: 30_000 });
  };
  await signOut();
  await signIn({ plan: "creator", sub: "0190f3a2-7b1c-7def-8a55-0000000000ff", email: "other@example.invalid" });
  await expect(code(page, "brand-main")).toHaveValue("");
  await expect(page.getByTestId("brand-logo-on")).toHaveCount(0);
  await signOut();
  await signIn({ plan: "creator" });
  await expect(code(page, "brand-main")).toHaveValue(new RegExp(`^${MAIN}$`, "iu"));
  await expect(page.getByTestId("brand-logo-on")).toBeVisible();
  // Never sent: no request of the whole walk has the colour or a picture in it.
  expect(JSON.stringify(api.requests).toLowerCase()).not.toContain(MAIN);
});

test("Free: the preview has the brand, the line stands beside Export, and the file has nothing of it", async ({ page }) => {
  test.setTimeout(patient(300_000));
  await startList(page, { plan: "free", freeExportsRemaining: 3 });
  await allReady(page);
  await openShort(page, 0);
  await expect(page.getByTestId("brand-export-note")).toHaveCount(0);
  await typeColour(page, "brand-main", MAIN);
  await typeColour(page, "brand-second", SECOND);
  await page.getByTestId("brand-logo-file").setInputFiles(logoFile);
  await expect(page.getByTestId("brand-export-note")).toHaveText(brandExport.free);
  await expect.poll(async () => (await holds(page, [MAIN, SECOND])).logo).toBeGreaterThan(5);
  const frames = await drawn(page, [MAIN, SECOND]);
  const file = path.join(scratch, "free.mp4");
  await exportTo(page, file);
  for (const at of [frames.filter((f) => f.logo !== null)[3], frames.filter((f) => f.colours.includes(MAIN))[3], frames.filter((f) => f.colours.includes(SECOND))[1]]) {
    const picture = frameOf(file, at?.frame ?? 0);
    expect([pixels(picture, MAIN), pixels(picture, SECOND), pixels(picture, LOGO, LEFT)].map((count) => count < 60), `frame ${String(at?.frame)}`).toEqual([true, true, true]);
  }
});

test("the form in Settings at 360 px, by keyboard only", async ({ page }) => {
  await openLong(page, { ...signedInCloud(), session: { plan: "creator" } });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/settings");
  const form = page.getByTestId("brand-form");
  await expect(code(page, "brand-main")).toBeEnabled({ timeout: 30_000 });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await wide()).toBeLessThanOrEqual(360);
  /** Tab until `found`, and only by Tab. */
  const tabTo = async (found: () => Promise<boolean>): Promise<void> => {
    for (let i = 0; i < 40; i += 1) {
      if (await found()) {
        return;
      }
      await page.keyboard.press("Tab");
    }
    throw new Error("Tab does not come there");
  };
  const here = (locator: ReturnType<Page["locator"]>) => async () => (await locator.count()) > 0 && (await locator.first().evaluate((el) => el === document.activeElement || el.contains(document.activeElement)));
  await tabTo(here(code(page, "brand-main")));
  await page.keyboard.type("0a1f5c", { delay: 60 });
  await expect(form).toContainText(brandForm.colour.lifted);
  await tabTo(here(code(page, "brand-second")));
  await page.keyboard.type("12x", { delay: 60 });
  await page.keyboard.press("Tab");
  await expect(form.getByRole("alert")).toHaveText(brandForm.colour.wrong);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Control+a");
  await page.keyboard.type(SECOND, { delay: 60 });
  await expect(form.getByRole("alert")).toHaveCount(0);
  await tabTo(here(page.getByTestId("brand-font").getByRole("radio").first()));
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: brandForm.font.names.heavy })).toBeChecked();
  await tabTo(here(page.getByTestId("brand-logo-choose")));
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles({ name: "logo.jpg", mimeType: "image/jpeg", buffer: readFileSync(logoFile) });
  await expect(page.getByTestId("brand-logo")).toContainText(brandForm.logo.opaque);
  expect(await wide()).toBeLessThanOrEqual(360);
  await tabTo(here(page.getByTestId("brand-remove")));
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("brand-remove-ask")).toContainText(brandForm.removeAll.ask);
  await tabTo(here(page.getByTestId("brand-remove-yes")));
  await page.keyboard.press("Enter");
  await expect(code(page, "brand-main")).toHaveValue("");
  await expect(page.getByTestId("brand-remove")).toHaveCount(0);
  // The record names no logo and no colour; the logo's file goes at a later start of a page, for another tab may be exporting with it.
  await expect.poll(async () => JSON.stringify(await sourceStoreAll(page, "meta", "values"))).not.toMatch(/sha16|"main"/u);
});
