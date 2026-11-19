// V6.2: the settings switch "AI edit plan" on this page (v6.2implementation
// D-466, §8; TS §40.8: on by default). It is kept in IndexedDB's `meta` by
// `persistence/prefs-repo.ts`; this store holds it for the page. With the
// flag `ai_plan` off nothing reads or writes it.

import { create } from "zustand";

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

export function setPlanSwitch(switchOn: boolean): void {
  usePlanStore.setState({ switchOn });
}
