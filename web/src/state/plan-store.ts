// V6.2: the settings switch "AI edit plan" on this page (v6.2implementation
// D-466, §8; TS §40.8: on by default). It is kept in IndexedDB's `meta` by
// `persistence/prefs-repo.ts`; this store holds it for the page. With the
// flag `ai_plan` off nothing reads or writes it.

import { create } from "zustand";
// V6.6b (P316): the plan and the edit an end card is read from.
import type { EditPlan, EditState, EventId } from "../gen/domain";

export type PlanSwitchState = {
  /** Whether a clip may ask for an AI plan. Read when a run reaches its prosody. */
  switchOn: boolean;
};

export const usePlanStore = create<PlanSwitchState>(() => ({ switchOn: true }));

/**
 * V6.3 (F-10, §12.7): the whole cuts path is off for the clips that start
 * from now on this page, whatever the build's `cuts`: the development hooks
 * `startAsV5` and `startWithoutCuts` set it, for the two-path proof. No
 * person can reach it; a page load forgets it.
 */
export const useCutsOffStore = create<{ cutsOff: boolean }>(() => ({ cutsOff: false }));

export function setCutsOff(cutsOff: boolean): void {
  useCutsOffStore.setState({ cutsOff });
}

/**
 * V6.6b (P296, v6.6bimplementation §15.1): the clips that start from now on
 * this page ask the API for catalog 2, whatever the build's `finished_look`:
 * the development hook `startAsCatalog2` sets it, for `look-identity.spec.ts`.
 * No person can reach it; a page load forgets it.
 */
export const useCatalog2Store = create<{ catalog2: boolean }>(() => ({ catalog2: false }));

export function setCatalog2(catalog2: boolean): void {
  useCatalog2Store.setState({ catalog2 });
}

/**
 * V6.6b (P315, D-686): every map built from now on this page ends in the end
 * card's hold, as a plan with a shown `EndCard` will (P316): the development
 * hook `holdEnd` sets it, for the hand export of P315 and
 * `look-furniture.spec.ts`. No person can reach it; a page load forgets it.
 */
export const useHoldEndStore = create<{ holdEnd: boolean }>(() => ({ holdEnd: false }));

export function setHoldEnd(holdEnd: boolean): void {
  useHoldEndStore.setState({ holdEnd });
}

/** V6.6b (P315): `buildTimeMap`'s `holdEnd`, only when the hook set it. */
export function holdEndOf(): { holdEnd?: true } {
  return useHoldEndStore.getState().holdEnd ? { holdEnd: true } : {};
}

/**
 * V6.4 (DC-24, P267): the long job ends at `transcribed` as V6.1's did, for
 * `route-long.spec.ts` and `long-resume.spec.ts` on the flags build. The
 * development hook `directorOff` writes it in the tab's session, so it
 * survives the reloads those specs make mid-job (A-12: a store in memory
 * would be lost). Read only where `DEV_HOOKS` holds; no person can reach it.
 */
export const DIRECTOR_OFF_KEY = "offcut.dev.directorOff";

export function setDirectorOff(): void {
  sessionStorage.setItem(DIRECTOR_OFF_KEY, "1");
}

/** Whether `directorOff` was called in this tab; storage that cannot be read is "no". */
export function directorOffInSession(): boolean {
  try {
    return sessionStorage.getItem(DIRECTOR_OFF_KEY) === "1";
  } catch {
    return false;
  }
}

export function setPlanSwitch(switchOn: boolean): void {
  usePlanStore.setState({ switchOn });
}

/**
 * V6.6b (P316, D-685): what `buildTimeMap` is told of the item switches: the
 * edit's, when the plan holds an end card (a shown one ends the map in its
 * hold, `END_CARD_DUR`); nothing for any other plan, whose call is as it was.
 */
export function endCardOf(plan: EditPlan, edit: EditState): { eventOverrides?: EditState["event_overrides"] } {
  return plan.items.some((item) => item.kind === "end_card") ? { eventOverrides: edit.event_overrides } : {};
}

/** V6.6b (P316): whether an end card of `plan` is shown in one edit and not in the other: its hold comes or goes. */
export function endCardSwitched(plan: EditPlan, a: EditState, b: EditState): boolean {
  const shown = (edit: EditState, id: EventId): boolean => edit.event_overrides[id] !== false;
  return plan.items.some((item) => item.kind === "end_card" && shown(a, item.id) !== shown(b, item.id));
}

/**
 * V6.7 part T (P358, F8a of 14 December; v6.7implementation §13, DC-39): `buildTimeMap`'s
 * `openAtSpeech`. A short with the look opens within 150 ms of its first word
 * (`with_open_at_speech`): the live short `0030` spoke 1.24 s in. Only with the look (`look`: the
 * build's `finished_look`, which the caller reads), for a short, and not for a clip the identity
 * hook starts as catalog 2 (`useCatalog2Store`); any other call is as it was. It changes the
 * short's picture and its sound (DC-39).
 */
export function openAtSpeechOf(isShort: boolean, look: boolean): { openAtSpeech?: true } {
  return look && isShort && !useCatalog2Store.getState().catalog2 ? { openAtSpeech: true } : {};
}
