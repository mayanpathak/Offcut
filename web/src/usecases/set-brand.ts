// V6.10 (P546, v6.10implementation D-1125, §6.5): one change of the brand by the person. The form shows it at once,
// `applyBrand` brings it to the shorts, and the device's record is written beside that. The record is read again
// just before it is written, so that what another tab set meanwhile stays, but for what this change is about. A
// change that cannot be saved is taken back, from the form and the shorts, unless something newer stands there.
// "Use my brand" is a switch of one short, kept in its edit: a step of the history like any other.

import { changeKit, readKit } from "../persistence/brand-repo";
import { type BrandKit, useBrandStore } from "../state/brand-store";
import { useClipStore } from "../state/clip-store";
import { applyBrand } from "./apply-brand";
import { update } from "./review-update";

/** How a change ended on this device. */
export type BrandSaved = "saved" | "signed_out" | "no_room" | "failed";

/** The brand of a person who has set nothing. The logo starts at the top left (the founder at CP 1). */
export const EMPTY_KIT: BrandKit = { font: "modern", logoOn: true, corner: "top_left" };

/**
 * One change: `change` gets the brand as it is and answers the new one, and must be pure, because it is asked twice
 * (for the form, and for the record). "moving" while a control moves, "left" when it is left or a choice is made.
 */
export async function setBrand(change: (kit: BrandKit) => BrandKit, how: "moving" | "left"): Promise<BrandSaved> {
  const { sub, kit: before } = useBrandStore.getState();
  if (sub === null) {
    return "signed_out";
  }
  const mine = change(before ?? EMPTY_KIT);
  useBrandStore.setState({ kit: mine, notDrawn: false });
  applyBrand(how, { kit: mine, before });
  /** The form shows `kit`, if nothing newer, and nobody else's, stands there. `saved`: it holds this change. */
  const show = (kit: BrandKit | null, saved: boolean): void => {
    const now = useBrandStore.getState();
    if (now.kit === mine && now.sub === sub) {
      useBrandStore.setState({ kit });
      applyBrand("left", saved && kit !== null ? { kit, before: mine } : undefined);
    }
  };
  try {
    const written = await changeKit(sub, (stored) => change(stored ?? EMPTY_KIT));
    if (JSON.stringify(written) !== JSON.stringify(mine)) {
      // Another tab's change is in the record too.
      show(written, true);
    }
    return "saved";
  } catch (error) {
    // What the device still holds; when it cannot be read either, what the form showed before.
    show(await readKit(sub).catch(() => before), false);
    return error instanceof DOMException && error.name === "QuotaExceededError" ? "no_room" : "failed";
  }
}

/** "Remove my brand": the colours, the font and the logo, from every short. */
export function clearBrand(): Promise<BrandSaved> {
  return setBrand(() => EMPTY_KIT, "left");
}

/** "Use my brand", on the open short: off, it keeps Offcut's own colours and font and has no logo. */
export async function setUseMyBrand(on: boolean): Promise<void> {
  if ((useClipStore.getState().edit.brand_off !== true) === on) {
    return;
  }
  await update(
    (edit) => {
      const next = { ...edit };
      if (on) {
        delete next.brand_off;
      } else {
        next.brand_off = true;
      }
      return next;
    },
    "scene",
    null,
  );
}
