// V6.5 (P286; v6.5implementation D-647, D-623): whether the face model and
// its runtime are being fetched for the first time. The vision worker says
// so while it warms (`usecases/frame-clip.ts` `warmVision`); the long page
// and the clip page's processing card show one line while it holds
// (`ui/components/FirstRunNote.tsx`). Nothing waits for it.

import { create } from "zustand";

export type VisionState = {
  /** A first fetch is in progress. */
  firstRun: boolean;
  setFirstRun(on: boolean): void;
};

export const useVisionStore = create<VisionState>()((set) => ({
  firstRun: false,
  setFirstRun(on) {
    set({ firstRun: on });
  },
}));
