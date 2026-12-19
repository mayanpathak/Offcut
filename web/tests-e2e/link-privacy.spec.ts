// The Link release (docs/link P382, plan section 13.5, D-800): the promise of the privacy page, on the wire and in the
// browser's stores. A pasted link becomes shorts on the link build (project `media-link`), with a helper whose answers
// carry marks that no other text here has. Every request of the page and its workers is recorded:
//   - the hosts are the page's own, the asset host and the helper's three addresses on this computer;
//   - nothing that goes to the page's own origin or to the asset host holds the pasted text, the video's ID, its title
//     or its channel, in an address, a header or a body;
//   - the one analytics event of the link says how it ended, in codes and buckets;
//   - afterwards no store of the browser holds a mark.

import { expect, type Page, test } from "@playwright/test";

import { HELPER_ORIGINS } from "../src/config/helper-hosts";
import { captionsOf, installFakeHelper, PASTED, routeHelperList, VIDEO } from "./helpers/fake-helper";
import { assetBaseUrl, genFixture, opfsList, patient } from "./helpers/fixtures";
import { LONG_12MIN_MS, openLong, signedInCloud, sourceWords } from "./helpers/long-windows";
import { SHORTS_12MIN } from "./helpers/shorts";

const LONG = genFixture("long_12min.mp4");
const LIST_TIMEOUT_MS = patient(900_000);
const VIDEO_ID = new URL(PASTED).searchParams.get("v") ?? "";
/** What must stay on this computer: each is in the helper's answers or in the box, and nowhere else. */
const MARKS = [PASTED, VIDEO_ID, VIDEO.title, VIDEO.channel];

/** The marks `text` holds, also when it writes them for an address. */
const marksIn = (text: string): string[] => MARKS.filter((mark) => [mark, encodeURIComponent(mark), mark.replaceAll(" ", "+")].some((form) => text.includes(form)));

/** Everything the browser keeps for this site, as text: both storages, every IndexedDB record, every file of `link/` but the video. */
const kept = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(async () => {
    const found: Record<string, string> = { localStorage: JSON.stringify(localStorage), sessionStorage: JSON.stringify(sessionStorage) };
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((done, failed) => {
        const asked = indexedDB.open(name ?? "");
        asked.onsuccess = () => done(asked.result);
        asked.onerror = () => failed(new Error("IndexedDB"));
      });
      for (const store of db.objectStoreNames) {
        for (const what of ["getAll", "getAllKeys"] as const) {
          found[`${String(name)}/${store}/${what}`] = await new Promise((done, failed) => {
            const asked = db.transaction(store).objectStore(store)[what]();
            asked.onsuccess = () => done(JSON.stringify(asked.result));
            asked.onerror = () => failed(new Error(store));
          });
        }
      }
      db.close();
    }
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("link");
    for (const name of ["meta.json", "captions.json"]) {
      const file = await folder.getFileHandle(name).then((handle) => handle.getFile());
      found[`link/${name}`] = await file.text();
    }
    return found;
  });

test("a pasted link, the video's ID, title and channel never leave this computer and are not kept on it", async ({ page }) => {
  test.setTimeout(LIST_TIMEOUT_MS);
  const own = new URL(test.info().project.use.baseURL ?? "").origin;
  const origins = new Set<string>();
  const carried: string[] = [];
  let toHelper = 0;
  page.context().on("request", (request) => {
    const { origin, protocol, pathname } = new URL(request.url());
    if (!protocol.startsWith("http")) {
      return;
    }
    origins.add(origin);
    const whole = `${decodeURI(request.url())}\n${JSON.stringify(request.headers())}\n${request.postDataBuffer()?.toString("utf8") ?? ""}`;
    if ((HELPER_ORIGINS as readonly string[]).includes(origin)) {
      toHelper += marksIn(whole).length;
    } else {
      carried.push(...marksIn(whole).map((mark) => `${request.method()} ${pathname}: ${mark}`));
    }
  });

  const helper = await installFakeHelper(page, LONG, LONG_12MIN_MS);
  helper.captions = captionsOf(sourceWords());
  await page.addInitScript(() => sessionStorage.setItem("offcut.dev.captionsOn", "1"));
  const api = await openLong(page, {
    ...signedInCloud(),
    session: { plan: "free", freeExportsRemaining: 10 },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });
  await routeHelperList(page);
  await page.getByTestId("link-input").fill(PASTED);
  await page.getByTestId("link-input").press("Enter");
  await expect(page.getByTestId("link-title")).toHaveText(VIDEO.title, { timeout: 30_000 });
  await page.getByTestId("link-start").click();
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });

  // What waits is sent, as when the tab is closed.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => api.eventsOf("link_import")).toEqual([
    { name: "link_import", props: { outcome: "handed", captions: "used", height: "p1080", duration_bucket: "lt15m", trimmed: false } },
  ]);

  // The marks were really there: the helper was told the link.
  expect(toHelper).toBeGreaterThan(0);
  expect([...origins].filter((origin) => ![own, new URL(assetBaseUrl()).origin, ...HELPER_ORIGINS].includes(origin))).toEqual([]);
  expect(carried).toEqual([]);

  expect(await opfsList(page, "link")).toEqual(["captions.json", "meta.json", "video.mp4"]);
  const stores = await kept(page);
  expect(Object.keys(stores).length).toBeGreaterThan(10);
  expect(Object.entries(stores).flatMap(([where, text]) => marksIn(text).map((mark) => `${where}: ${mark}`))).toEqual([]);
});
