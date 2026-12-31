// App (docs/app §6.4, D-1090): the video rests while the sheet moves, and plays on by itself where it stopped. Measured on
// the 32-bit test phone: over a playing video half of the sheet's frames came 33 ms apart, over a resting one 11 ms.

import { useCallback, useRef } from "react";

import { usePreviewStore } from "../../state/preview-store";
import { pause, play } from "../../usecases/control-preview";
import { isStopping, usePlayStore } from "./use-play";

const status = () => usePreviewStore.getState().status;

/** What a `BottomSheet` tells when it begins and stops to move. A video that was not playing stays as it is. */
export function useRest(): (moving: boolean) => void {
  const now = useRef<{ moving: boolean; resting: Promise<void> | undefined }>({ moving: false, resting: undefined });
  return useCallback((moving) => {
    const state = now.current;
    state.moving = moving;
    if (moving) {
      if (state.resting === undefined && status() === "playing" && !isStopping()) {
        state.resting = pause();
        // To a person it plays on: the button does not change.
        usePlayStore.setState({ resting: true });
      }
      return;
    }
    const { resting } = state;
    void resting?.then(() => {
      // Taken again before the video had stopped: the next standing still plays on.
      if (state.moving || state.resting !== resting) {
        return undefined;
      }
      state.resting = undefined;
      // Paused by a tap meanwhile: it stays so.
      const mine = usePlayStore.getState().resting;
      // An export, a scrub or a new clip has the video now: it is theirs.
      return mine && status() === "paused" ? play() : undefined;
    }).finally(() => {
      if (state.resting === undefined) usePlayStore.setState({ resting: false });
    });
  }, []);
}
