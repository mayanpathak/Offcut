// The flow of one pasted link (docs/link/linkimplementation.md D-791): one table of states, and what each holds.
// `usecases/import-link.ts` writes here; the link box reads. Nothing here survives a reload, and the title, the
// channel and the thumbnail are kept nowhere else (D-792, D-800).

import { create } from "zustand";

import type { HelperCode, HelperPageCode } from "../net/helper-types";

export type LinkStatus =
  | "idle"
  | "finding"
  // The three cards: no helper answers, the browser refuses, the helper needs an update.
  | "absent"
  | "denied"
  | "outdated"
  | "probing"
  | "details"
  | "downloading"
  | "storing"
  | "handing"
  | "handed"
  | "failed";

export type LinkEvent = "find" | "absent" | "denied" | "outdated" | "found" | "probed" | "start" | "downloaded" | "stored" | "handed" | "fail" | "cancel" | "reset";

const CARDS = { absent: "absent", denied: "denied", outdated: "outdated", fail: "failed" } as const;
const STOP = { cancel: "idle", reset: "idle" } as const;

/** (status, event) → status. A pair that is not here is ignored: an event that comes late changes nothing. */
export const LINK_MACHINE: Record<LinkStatus, Partial<Record<LinkEvent, LinkStatus>>> = {
  idle: { ...STOP, find: "finding", fail: "failed" },
  finding: { ...STOP, ...CARDS, found: "probing" },
  absent: { ...STOP, find: "finding", denied: "denied", outdated: "outdated", fail: "failed" },
  denied: { ...STOP, find: "finding", absent: "absent", outdated: "outdated", fail: "failed" },
  outdated: { ...STOP, find: "finding", absent: "absent", denied: "denied", fail: "failed" },
  probing: { ...STOP, ...CARDS, probed: "details" },
  details: { ...STOP, ...CARDS, find: "finding", start: "downloading" },
  downloading: { ...STOP, ...CARDS, downloaded: "storing" },
  storing: { ...STOP, ...CARDS, stored: "handing" },
  handing: { ...STOP, fail: "failed", handed: "handed" },
  handed: { ...STOP, find: "finding", fail: "failed" },
  failed: { ...STOP, find: "finding", fail: "failed" },
};

export const nextLinkStatus = (status: LinkStatus, event: LinkEvent): LinkStatus => LINK_MACHINE[status][event] ?? status;

export type LinkHeight = 1080 | 720;

export type LinkDetails = {
  title: string;
  channel: string;
  durationMs: number;
  /** The sizes YouTube has, highest first; one at least. */
  heights: { height: LinkHeight; bytes: number }[];
  /** The longest video the page takes, and whether this one is cut to it (D-794). */
  limitMs: number;
  trimmed: boolean;
};

/** Why Start cannot go on yet (D-795). The first four are the existing gate's reasons and wording. */
export type LinkCheck = { reason: "signed_out" | "checking" | "unavailable" | "storage_low"; neededBytes?: number };

export type LinkProgress = { done: number; total: number; speedBps: number; etaMs: number | null };

export type LinkFailure = { code: HelperCode | HelperPageCode | "storage"; detail?: Record<string, number> };

type LinkHeld = {
  details: LinkDetails | null;
  /** A `blob:` address, while `details` shows; revoked on the way out. */
  thumbnail: string | null;
  freeBytes: number | null;
  check: LinkCheck | null;
  /** The shorts a new video replaces, said before Start (D-581's promise). */
  replaces: { count: number; since: number } | null;
  progress: LinkProgress | null;
  failure: LinkFailure | null;
};

export type LinkState = LinkHeld & {
  status: LinkStatus;
  height: LinkHeight;
  send(event: LinkEvent, change?: Partial<LinkHeld>): void;
  patch(change: Partial<LinkHeld>): void;
  /** The person's choice, kept for the next link (D-793). */
  chooseHeight(height: LinkHeight): void;
};

const EMPTY: LinkHeld = { details: null, thumbnail: null, freeBytes: null, check: null, replaces: null, progress: null, failure: null };

/** What a state keeps of what was held before it. */
function kept(status: LinkStatus, held: LinkHeld): LinkHeld {
  switch (status) {
    case "details":
      return held;
    // The title stays under the bars.
    case "downloading":
    case "storing":
    case "handing":
      return { ...EMPTY, details: held.details, progress: held.progress };
    case "idle":
    case "finding":
    case "absent":
    case "denied":
    case "outdated":
    case "probing":
    case "handed":
    case "failed":
      return EMPTY;
    default:
      return EMPTY;
  }
}

/** D-793. A height, and nothing of any video: the browser keeps it. */
export const LINK_HEIGHT_KEY = "offcut.link.height";
const DEFAULT_HEIGHT: LinkHeight = 1080;

function rememberedHeight(): LinkHeight {
  try {
    return localStorage.getItem(LINK_HEIGHT_KEY) === "720" ? 720 : DEFAULT_HEIGHT;
  } catch {
    // Storage is switched off in this browser: the default, each time.
    return DEFAULT_HEIGHT;
  }
}

function rememberHeight(height: LinkHeight): void {
  try {
    localStorage.setItem(LINK_HEIGHT_KEY, String(height));
  } catch {
    // Storage is switched off or full: the choice holds until the page is closed.
    return;
  }
}

export const createLinkStore = () =>
  create<LinkState>()((set, get) => {
    const hold = (status: LinkStatus, held: LinkHeld): void => {
      const before = get().thumbnail;
      if (before !== null && before !== held.thumbnail) {
        URL.revokeObjectURL(before);
      }
      // The status last: `held` may be a whole state, with the status it had.
      set({ ...held, status });
    };
    return {
      status: "idle",
      ...EMPTY,
      height: rememberedHeight(),
      send(event, change = {}) {
        const { status } = get();
        const next = LINK_MACHINE[status][event];
        if (next === undefined) {
          // Too late: a picture that came with it is let go.
          if (typeof change.thumbnail === "string") {
            URL.revokeObjectURL(change.thumbnail);
          }
          return;
        }
        hold(next, { ...kept(next, get()), ...change });
      },
      patch(change) {
        const { status } = get();
        if (typeof change.thumbnail === "string" && status !== "details") {
          URL.revokeObjectURL(change.thumbnail);
          return;
        }
        hold(status, { ...get(), ...change });
      },
      chooseHeight(height) {
        rememberHeight(height);
        set({ height });
      },
    };
  });

export const useLinkStore = createLinkStore();
