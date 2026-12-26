// V6.10 (P539, v6.10implementation D-1110, D-1122, D-1123, §6.1): the person's brand in this tab, and the one
// function that puts it beside an edit. `kit` is what they set and the form shows; `drawn` is what the shorts are
// drawn with: colours already adjusted, and only the members that change something. Loaded with the flag off too,
// because `drawnEdit` is the one door of every scene and of every export's key: `drawn` is then always `null`, and
// an edit goes through as it is, the same object. Imports nothing but types and zustand.

import { create } from "zustand";

import type { EditState } from "../gen/domain";

/** One of Offcut's own fonts; "modern" is today's. */
export type BrandFont = "modern" | "heavy" | "narrow" | "comic" | "slanted";
export type BrandCorner = "top_left" | "top_right";
/** The stored PNG: its name (the first 16 hex digits of its SHA-256) and its size, at most 200 × 72. */
export type StoredLogo = { sha16: string; w: number; h: number };

/** What the person set. Colours are "#rrggbb", lower case, exactly as chosen. */
export type BrandKit = { main?: string; second?: string; font: BrandFont; logo?: StoredLogo; logoOn: boolean; corner: BrandCorner };

/** What is drawn: colours adjusted (§7.1); a member that changes nothing is left out. */
export type DrawnBrand = { main?: string; second?: string; font?: Exclude<BrandFont, "modern">; logo?: StoredLogo & { corner: BrandCorner } };

export type BrandState = {
  /** The account the kit belongs to, in this browser. */
  sub: string | null;
  kit: BrandKit | null;
  drawn: DrawnBrand | null;
  /** The kit `drawn` was made from; it moves with it. */
  applied: BrandKit | null;
  /** The last kit could not be drawn. */
  notDrawn: boolean;
  /** Files of a batch that were made without the logo. */
  logosLost: number;
};

export const useBrandStore = create<BrandState>(() => ({ sub: null, kit: null, drawn: null, applied: null, notDrawn: false, logosLost: 0 }));

/** An edit with the kit beside it, as `set_scene` reads it (`brand_api.rs`) and an export's key holds it. */
export type BrandedEdit = EditState & { brand?: DrawnBrand };

/** A second colour is drawn only with a main one (§6.1). */
function changing({ main, second, font, logo }: DrawnBrand): DrawnBrand | null {
  const kit: DrawnBrand = {
    ...(main === undefined ? {} : { main }),
    ...(main === undefined || second === undefined ? {} : { second }),
    ...(font === undefined ? {} : { font }),
    ...(logo === undefined ? {} : { logo }),
  };
  return Object.keys(kit).length === 0 ? null : kit;
}

/**
 * `edit` with the kit, and without `brand_off`, which is no picture (D-1122): with it on, no kit. The same object
 * when there is nothing to add or to take, so every scene and every key without a kit is the one of before V6.10.
 */
export function brandedEdit(edit: EditState, drawn: DrawnBrand | null = useBrandStore.getState().drawn): EditState {
  const kit = drawn === null || edit.brand_off === true ? null : changing(drawn);
  if (kit === null && edit.brand_off === undefined) {
    return edit;
  }
  const branded: BrandedEdit = { ...edit, ...(kit === null ? {} : { brand: kit }) };
  delete branded.brand_off;
  return branded;
}

/** What a poster shows of a kit: its colours and font, never its logo (§6.6). "" for none. */
export function posterKey(drawn: DrawnBrand | null): string {
  const shown = drawn === null ? null : changing(drawn);
  delete shown?.logo;
  return shown === null || Object.keys(shown).length === 0 ? "" : JSON.stringify(shown);
}
