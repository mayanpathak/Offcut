// V6.10 (P544, v6.10implementation D-1124, §6.6): the person's brand on this device, by account, in the `meta`
// store under `brandKit` as `{ v: 1, kits: { [sub]: kit } }`. No new database version: an older build ignores the
// key. Nothing here leaves the device. What is not a kit reads as none; a kit that is damaged takes no other down.
// A read or a write that the storage refuses rejects: who calls says what that means.

import type { BrandCorner, BrandFont, BrandKit, StoredLogo } from "../state/brand-store";
import { metaGet, metaSet } from "./db";
import * as opfs from "./opfs";
import { META_KEYS } from "./schema";

const VERSION = 1;
/** Where `opfs.brandLogoPath` puts the logos. */
const LOGO_DIR = "brand";
/** A logo file that no kit names yet may be one that another tab is taking in at this moment. */
const LOGO_KEPT_MS = 60 * 60 * 1000;
const COLOUR = /^#[0-9a-f]{6}$/;
const SHA16 = /^[0-9a-f]{16}$/;
const FONTS: readonly unknown[] = ["modern", "heavy", "narrow", "comic", "slanted"] satisfies BrandFont[];
const CORNERS: readonly unknown[] = ["top_left", "top_right"] satisfies BrandCorner[];

const isFont = (value: unknown): value is BrandFont => FONTS.includes(value);
const isCorner = (value: unknown): value is BrandCorner => CORNERS.includes(value);
const isColour = (value: unknown): value is string | undefined => value === undefined || (typeof value === "string" && COLOUR.test(value));
const isSide = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;

function asLogo(value: unknown): StoredLogo | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { sha16, w, h } = value as Record<string, unknown>;
  return typeof sha16 === "string" && SHA16.test(sha16) && isSide(w) && isSide(h) ? { sha16, w, h } : null;
}

/** `value` as a kit, with a kit's own members only; `null` for what is not one. */
function asKit(value: unknown): BrandKit | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { main, second, font, logo, logoOn, corner } = value as Record<string, unknown>;
  if (!isColour(main) || !isColour(second) || !isFont(font) || !isCorner(corner) || typeof logoOn !== "boolean") {
    return null;
  }
  const mark = logo === undefined ? undefined : asLogo(logo);
  if (mark === null) {
    return null;
  }
  return {
    ...(main === undefined ? {} : { main }),
    ...(second === undefined ? {} : { second }),
    font,
    ...(mark === undefined ? {} : { logo: mark }),
    logoOn,
    corner,
  };
}

/** Every account's kit in this browser. */
async function readAll(): Promise<Map<string, BrandKit>> {
  const stored = await metaGet<unknown>(META_KEYS.brandKit);
  const kits = new Map<string, BrandKit>();
  if (typeof stored !== "object" || stored === null) {
    return kits;
  }
  const { v, kits: held } = stored as Record<string, unknown>;
  if (v !== VERSION || typeof held !== "object" || held === null) {
    return kits;
  }
  for (const [sub, value] of Object.entries(held)) {
    const kit = asKit(value);
    if (kit !== null) {
      kits.set(sub, kit);
    }
  }
  return kits;
}

const writeAll = (kits: ReadonlyMap<string, BrandKit>): Promise<void> => metaSet(META_KEYS.brandKit, { v: VERSION, kits: Object.fromEntries(kits) });

export async function readKit(sub: string): Promise<BrandKit | null> {
  return (await readAll()).get(sub) ?? null;
}

/** The writes of this tab, one after the other: each reads what the one before it wrote. */
let writes: Promise<unknown> = Promise.resolve();

/**
 * The kit of `sub`, changed by `change` from what the record holds at that moment, and written; `null`: none. The
 * record is read again just before it is written, so a kit set in another tab, or another account's, stays. A
 * `change` that answers what it was given writes nothing. Resolves with the kit the record holds then.
 */
export function changeKit(sub: string, change: (stored: BrandKit | null) => BrandKit | null): Promise<BrandKit | null> {
  const write = writes.then(async () => {
    const kits = await readAll();
    const stored = kits.get(sub) ?? null;
    const next = change(stored);
    if (next === stored) {
      return stored;
    }
    if (next === null) {
      kits.delete(sub);
    } else {
      kits.set(sub, next);
    }
    await writeAll(kits);
    return next;
  });
  writes = write.catch(() => undefined);
  return write;
}

export async function writeKit(sub: string, kit: BrandKit): Promise<void> {
  await changeKit(sub, () => kit);
}

/** With no kit of that account nothing is written. */
export async function removeKit(sub: string): Promise<void> {
  await changeKit(sub, () => null);
}

/** The names of the logo files that any account's kit holds, each once. */
export async function allLogos(): Promise<string[]> {
  const names = [...(await readAll()).values()].flatMap((kit) => (kit.logo === undefined ? [] : [kit.logo.sha16]));
  return [...new Set(names)];
}

/** The account is gone (D-1131): its kit, and its logo's file unless another account's kit names it too. */
export async function removeBrand(sub: string): Promise<void> {
  const logo = (await readKit(sub))?.logo?.sha16;
  await removeKit(sub);
  if (logo !== undefined && !(await allLogos()).includes(logo)) {
    await opfs.remove(opfs.brandLogoPath(logo));
  }
}

/**
 * The logos that no kit names any more are removed, but one younger than an hour. At the start of a page only: a
 * replaced logo stays until then, because another tab may still be exporting with it (D-1131).
 */
export async function sweepLogos(): Promise<void> {
  const stored = await metaGet<{ v?: unknown }>(META_KEYS.brandKit);
  if (stored !== undefined && stored.v !== VERSION) {
    // Not this version's record: which files it names is not known here.
    return;
  }
  const named = new Set(await allLogos());
  for (const name of await opfs.list(LOGO_DIR)) {
    const path = `${LOGO_DIR}/${name}`;
    if (!named.has(name.replace(/\.png$/u, "")) && Date.now() - (await opfs.getFile(path)).lastModified >= LOGO_KEPT_MS) {
      await opfs.remove(path);
    }
  }
}
