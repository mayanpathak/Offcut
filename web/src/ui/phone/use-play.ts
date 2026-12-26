// App (docs/app P480; §8.4, D-1080): Play and Pause on a phone. A tap is answered in the next frame, always: the button
// shows at once what was asked for, and the video follows as soon as it can. Asked for before the video is there, or
// while it is still stopping, it is remembered; asked the other way meanwhile, the last tap counts.

import { useEffect } from "react";
import { create } from "zustand";

import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { pause, play } from "../../usecases/control-preview";

interface Wish {
  /** What the last tap asked for and the video does not do yet. */
  wish: "play" | "pause" | null;
  /** The video rests by itself while the sheet moves (D-1090): to a person it plays. */
  resting: boolean;
}

export const usePlayStore = create<Wish>(() => ({ wish: null, resting: false }));

const status = () => usePreviewStore.getState().status;
const plays = (): boolean => { const { wish, resting } = usePlayStore.getState(); return wish === null ? resting || status() === "playing" : wish === "play"; };

let working = false;

/** Brings the video to what was asked for last. What cannot be done yet waits for the preview's next state. */
async function follow(): Promise<void> {
  if (working) {
    return;
  }
  working = true;
  try {
    for (let { wish } = usePlayStore.getState(); wish !== null; { wish } = usePlayStore.getState()) {
      const before = status();
      if (before === "detached" || before === "seeking") {
        return;
      }
      if (before !== "locked" && (before === "playing") !== (wish === "play")) {
        await (wish === "play" ? play() : pause());
        if (status() !== before || usePlayStore.getState().wish !== wish) {
          continue;
        }
      }
      // Done, or not to be done: an export has the video, or the browser gave no sound.
      usePlayStore.setState({ wish: null });
    }
  } finally {
    working = false;
  }
}

/** The button, and a tap on the video. */
export function togglePlaying(): void {
  if (status() === "locked") {
    return;
  }
  usePlayStore.setState({ wish: plays() ? "pause" : "play", resting: false });
  void follow();
}

/** A tap has stopped it, and it has not come to a stop yet. */
export const isStopping = (): boolean => usePlayStore.getState().wish === "pause" && status() === "playing";

/**
 * Stands still, for one frame back or forward. Resolves when it does: `pause()` answers at once when a pause is on its
 * way already, and what is asked of a video that still plays is lost.
 */
export async function holdStill(): Promise<void> {
  usePlayStore.setState({ wish: null, resting: false });
  if (status() !== "playing") {
    return;
  }
  usePlayStore.setState({ wish: "pause" });
  const still = new Promise<void>((done) => {
    const stop = usePreviewStore.subscribe((now) => {
      if (now.status !== "playing") {
        stop();
        done();
      }
    });
  });
  void follow();
  await still;
}

/** Whether it plays, as the person sees it. */
export function usePlays(): boolean {
  const wish = usePlayStore((s) => s.wish);
  const resting = usePlayStore((s) => s.resting);
  const now = usePreviewStore((s) => s.status === "playing");
  return wish === null ? resting || now : wish === "play";
}

/** Mounted once, with the controls: goes on with what was asked for, and forgets it with the clip or when it failed. */
export function useFollowPlay(): void {
  useEffect(() => {
    const forget = (): void => { usePlayStore.setState({ wish: null, resting: false }); };
    const stops = [
      usePreviewStore.subscribe((now, last) => { if (now.status !== last.status) void follow(); }),
      useClipStore.subscribe((now, last) => { if (now.clipId !== last.clipId || (now.failure !== undefined && now.failure !== last.failure)) forget(); }),
    ];
    return () => {
      stops.forEach((stop) => { stop(); });
      forget();
    };
  }, []);
}
