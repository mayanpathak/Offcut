// App (docs/app §6.6, D-999): the finished short that waits for the person's tap. One at a time: the browser's storage
// keeps one export, and the next one deletes it. `usecases/phone-deliver.ts` writes this and holds the file itself.

import { create } from "zustand";

import type { ClipId } from "../gen/domain";

export interface ReadyShort {
  clipId: ClipId;
  name: string;
  bytes: number;
}

interface ReadyState {
  ready: ReadyShort | null;
  /**
   * P479: the edit the stored file shows, as text, once an export was handed over: while the clip still has it, the editor
   * leads back to the file. A clip that was changed since is not the one in the file.
   */
  kept: string | null;
}

export const useReadyStore = create<ReadyState>(() => ({ ready: null, kept: null }));
