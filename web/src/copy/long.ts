// The words of the long page (v6.1implementation §10.5, approved by the
// founder as drafted: F-5, 2026-11-08). Kept out of messages.ts, which is
// near its line limit; messages.ts holds them as `messages.long`, and the
// three V6.1 codes' copy in its lists (D-426). No string says "never leaves"
// (P-12): the sound is sent, the video stays.

/** A rejection or an error as a card shows it. */
type Card = { title: string; body: string; action: string };

export const longCopy = {
  linkFromClip: "Got a long video? Make shorts from it",
  makeShortsInstead: "Make shorts from it",
  /** V6.4 (D-600): on a transcribed source a V6.1-era job left (plan §13 `long.makeShorts`). */
  makeShorts: "Make shorts from it",
  dropTitle: "Drop a video (up to 1.5 hours, English, one speaker).",
  dropHint: "The video stays on your computer. Its sound is sent to write the transcript.",
  shortHandOver: "This one is short, so it opens as a clip.",
  gate: {
    signedOut: "A long video needs a free account, because its sound is transcribed in the cloud.",
    /** The gate's button (§1.3: the gate "with Sign in"). */
    signIn: "Sign in",
    checking: "Checking that transcription is available…",
    unavailable: "Transcription for long videos is off right now. Try again later.",
    sends: "Its sound is sent to be transcribed and is not kept. The video stays on your computer.",
    start: "Start",
  },
  stage: {
    audio: "Reading the sound",
    transcribe: (done: number, total: number): string => `Transcribing ${String(done)} of ${String(total)}`,
    /** V6.4 (plan §13): the Director's stages. */
    directing: "Choosing shorts",
    copying: "Keeping the chosen parts",
    preparing: (done: number, total: number): string => `Preparing shorts ${String(done)} of ${String(total)}`,
    /** P263 (A-35): shown from the end of copying, apart from "Keep this tab open". */
    copyingNote: "Your original video file is no longer needed.",
  },
  /** V6.5 (D-647; the founder's S2-A7 wording): while the face model or its runtime is fetched for the first time. */
  vision: {
    firstRun: "Setting up framing (once)",
  },
  /** P263 (D-601): while the file is asked for again during copying, with at least one short copied. */
  continueKept: "Continue with the shorts already kept",
  keepOpen: "You can use your computer. Keep this tab open.",
  paused: {
    unavailable: "Transcription paused: it is off right now. Continue when it is back.",
    busy: "Transcription paused: it is busy. Continue in a few minutes.",
    signed_out: "Transcription paused: you were signed out. Sign in to continue.",
    offline: "Transcription paused: you are offline. Continue when you are back online.",
    wake_lost: "Paused while your computer slept.",
  },
  continue: "Continue",
  continueVideo: "Continue your video",
  awaitingFile: "Drop the same video to continue. It was read where it is on your computer, so this page needs it again.",
  differentFile: "This is a different file. Drop the video you started with.",
  done: {
    title: "Your video is transcribed",
    next: "Shorts from it come next.",
  },
} as const;

/** The two V6.1 error codes (TS §43.9), and V6.4's quota (D-603). */
export const longErrors = {
  E_SOURCE_READ: {
    title: "The video could not be read",
    body: "The video could not be read. It may have been moved or deleted.",
    action: "Drop it again to continue.",
  },
  E_SOURCE_AUDIO: {
    title: "The sound of this video could not be read",
    body: "The sound of this video could not be read.",
    action: "Export it again with AAC audio, then drop it.",
  },
  // V6.4 (D-603, P255): the plan's `shorts.error.quota` and `shorts.gate.rules`.
  E_SHORTS_QUOTA: {
    title: "This month's long video is used",
    body: "You have used this month's long video.",
    action: "Pick shorts without AI",
  },
  // V6.4 (D-603, P259): the plan's `long.error.partCopy`, on that short's card only; the title the
  // founder chose (N2 Q1); no action (Try again shows only where a retry exists).
  E_SOURCE_PART_COPY: {
    title: "One short could not be kept",
    body: "One short could not be kept from your video. The others are fine.",
    action: "",
  },
} satisfies Record<"E_SOURCE_READ" | "E_SOURCE_AUDIO" | "E_SHORTS_QUOTA" | "E_SOURCE_PART_COPY", Card>;

/**
 * V6.4 (D-593, P259; the founder's N2 Q2): too little room to keep the chosen parts. The body is
 * V6.1's gate line (`messages.blockers.B_STORAGE_LOW`), which the page shows under this title.
 */
export const longStorageLowTitle = "There is not enough room on this device";

/** The V6.1 rejection (TS §43.1), in `messages.rejections` with V5's. */
export const longRejections = {
  REJECT_HDR: {
    title: "This video is HDR",
    body: "Export it as SDR, then drop it again.",
    action: "",
  },
} satisfies Record<"REJECT_HDR", Card>;

/** `REJECT_DURATION` on the long page: its own words, above 90 minutes (§10.5; 45 until 2026-12-30). */
export const longPageDuration: Card = {
  title: "This video is longer than 1.5 hours",
  body: "This video is longer than 1.5 hours.",
  action: "Trim it, then drop it again.",
};
