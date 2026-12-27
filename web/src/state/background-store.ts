// V6.11 (P577; §6.6, D-1178): the background that is being made in this tab. What the open clip shows joins it with
// the prompt that opens one (P578). Types and zustand only.

import { create } from "zustand";

import type { ClipId } from "../gen/domain";

/** One bake at a time in a tab. `end` stops it. */
export type Bake = { clipId: ClipId; stage: "cut" | "compose" | "title"; done: number; total: number; leftMs?: number; end: () => void };

export type BackgroundState = { bake: Bake | null };

export const useBackgroundStore = create<BackgroundState>(() => ({ bake: null }));
