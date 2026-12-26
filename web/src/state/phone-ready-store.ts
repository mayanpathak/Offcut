// App (docs/app §6.6, D-999): the finished short that waits for the person's tap. One at a time: the browser's storage
// keeps one export, and the next one deletes it. `usecases/phone-deliver.ts` writes this and holds the file itself.

import { create } from "zustand";

import type { ClipId } from "../gen/domain";

export interface ReadyShort {
  clipId: ClipId;
  name: string;
  bytes: number;
}

export const useReadyStore = create<{ ready: ReadyShort | null }>(() => ({ ready: null }));
