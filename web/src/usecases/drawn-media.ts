// V6.11 (P578; §6.5, D-1170, D-1174, D-1212): what a session of a clip opens: its original, or the finished files of
// its new background, which is Creator's (D-1177). The store is set at every opening, for an own room too.

import { FEATURES } from "../config/features";
import type { ClipId, ClipInfo } from "../gen/domain";
import { getEntitlement } from "../net/api-client";
import * as clipsRepo from "../persistence/clips-repo";
import * as opfs from "../persistence/opfs";
import { type BackgroundRecord, readRoom, sweepRoom } from "../persistence/room-files";
import * as entitlementRepo from "../persistence/entitlement-repo";
import { bakeOver, setPanel, show, showsNewRoom, type Shown, undecoded, useBackgroundStore } from "../state/background-store";
import { type EntitlementClaims, setToken, useEntitlementStore } from "../state/entitlement-store";
import { useExportStore } from "../state/export-store";
import { useShortsStore } from "../state/shorts-store";
import type { TitleRecord } from "../workers/bake/bake-protocol";
import { wholePart } from "../workers/render/baked";
import type { OpenedAs } from "./opened-as";

/** Every file there, and as long as it was when it was finished. Whether it can be read is only seen when it is. */
async function isWhole({ partFiles, sizes }: BackgroundRecord): Promise<boolean> {
  const now = await Promise.all(partFiles.map(({ path }) => opfs.size(path)));
  return now.every((size, n) => size === sizes[n]);
}

/** How long a short that is opened by hand waits for a new token. */
const RENEW_WAIT_MS = 2_000;

/** Whether the worker would take the token as a Creator's now: it asks for both ends (B3-5). */
export function isCreatorNow(claims: EntitlementClaims | null): boolean {
  const now = Date.now() / 1000;
  return claims?.plan === "creator" && now <= claims.exp && now <= claims.period_end;
}

async function renew(): Promise<void> {
  const answer = await getEntitlement();
  if (answer.ok) {
    setToken(answer.data.entitlement_token);
    // A write that fails keeps the token for this page.
    await entitlementRepo.put(answer.data.entitlement_token).catch(() => undefined);
  }
}

/** The token of this device, read again. What is stored is the truth across tabs; storage that cannot be read leaves what the page holds. */
async function storedClaims(): Promise<EntitlementClaims | null> {
  const stored = await entitlementRepo.get().then((record) => ({ token: record?.token ?? null }), () => undefined);
  if (stored !== undefined) {
    setToken(stored.token);
  }
  return useEntitlementStore.getState().claims;
}

/** P590 (D-1177, 2): the same before an export: whoever's token has run out, by either end, gets a new one first, however long the answer takes. */
export async function freshClaims(): Promise<EntitlementClaims | null> {
  const held = await storedClaims();
  const now = Date.now() / 1000;
  if (held !== null && (now > held.exp || now > held.period_end)) {
    await renew().catch(() => undefined);
  }
  return useEntitlementStore.getState().claims;
}

/** Whether this device's token is a Creator's now; a Creator's that has run out is renewed first. */
async function isCreator(): Promise<boolean> {
  const held = await storedClaims();
  if (held?.plan === "creator" && !isCreatorNow(held)) {
    const batch = useShortsStore.getState().exporting?.phase;
    const answered = renew().catch(() => undefined);
    await (batch === "running" || batch === "waiting" ? answered : Promise.race([answered, new Promise((late) => setTimeout(late, RENEW_WAIT_MS))]));
  }
  return isCreatorNow(useEntitlementStore.getState().claims);
}

let watched = false;

/**
 * P590, P591 (D-1212): an export that fails on a picture while a finished file is open: that file is damaged inside. Heard
 * in the moment it fails, since a batch goes on to its next short and forgets the failure at its end: "Try again"
 * then opens the original.
 */
function watchExports(): void {
  if (!watched) {
    watched = true;
    useExportStore.subscribe(({ status, failure }, before) => {
      if (status === "failed" && before.status !== "failed") {
        undecoded(failure);
      }
    });
  }
}

/** P600c (D-1203): the title behind the person, when it is switched on for this room: a Creator's, or owed. */
async function behindOf(title: TitleRecord | undefined): Promise<Pick<Shown, "behind" | "titleOwed">> {
  if (!FEATURES.words_behind || title?.on !== true) {
    return {};
  }
  const { path, spans, grid } = title;
  return (await isCreator()) ? { behind: { path, spans, grid } } : { titleOwed: true };
}

/** P601: after the switch: the title's part of what is shown, read again. The short stays open as it is. */
export async function titleAgain(clipId: ClipId): Promise<void> {
  const titles = (await readRoom(clipId))?.titles;
  const { shown } = useBackgroundStore.getState();
  const title = await behindOf(showsNewRoom({ shown }) ? titles?.background : titles?.own);
  if (useBackgroundStore.getState().shown === shown) {
    const { background = null, owed } = shown?.clipId === clipId ? shown : {};
    show({ clipId, background, ...(owed === undefined ? {} : { owed }), ...title });
  }
}

/** `isAgain`: the clip of the page is opened again (a reload): the end of a bake is just that, and must not wait for itself. `clipInfo`: the original's. `owed` where a background is on and the original is what opens. */
export async function drawnMedia(clipId: ClipId, clipInfo: ClipInfo, isAgain = false): Promise<OpenedAs> {
  // P585 (B3-7): a bake that was left still ends: its worker holds the parts, and its short may be opening again.
  if (!isAgain) {
    await bakeOver();
    // D-1178: what an earlier page left unfinished goes, and is told. Nobody waits for it: it touches no file that the record names.
    void sweepRoom(clipId).then((how) => {
      if (how === "unfinished") {
        setPanel(clipId, { unfinished: true });
      }
    }, () => undefined);
  }
  const room = await readRoom(clipId);
  const background = FEATURES.new_background ? room?.background : undefined;
  const own = room?.titles?.own;
  if (background?.on !== true) {
    show({ clipId, background: null, ...(await behindOf(own)) });
    return {};
  }
  const { id, place, partFiles } = background;
  if (!(await isCreator())) {
    show({ clipId, background: { id }, owed: "plan" });
    return { owed: "plan" };
  }
  if (useBackgroundStore.getState().broken.has(id) || !(await isWhole(background))) {
    show({ clipId, background: { id }, owed: "gone", ...(await behindOf(own)) });
    return { owed: "gone" };
  }
  const { assembly } = (await clipsRepo.get(clipId))?.short ?? wholePart(clipInfo, opfs.paths.clipSource(clipId));
  show({ clipId, background: { id }, ...(await behindOf(room?.titles?.background)) });
  watchExports();
  return { baked: { clipInfo: background.clipInfo, media: { assembly, partFiles }, place, source: { w: clipInfo.display_width, h: clipInfo.display_height } } };
}
