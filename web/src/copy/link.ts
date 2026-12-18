// The Link release (docs/link/linkimplementation.md section 10): every sentence of the link box, its cards and
// its failures. A person reading them has never heard of Offcut Helper, so each says what happened and what to
// do next. `link.test.ts` checks that no internal word gets in. The helper's own sentences are never shown.

import type { HelperCode, HelperPageCode } from "../net/helper-types";

/** Every reason a link can fail: the helper's 30 codes, the page's own three, and `storage`: this browser could not keep the file. */
export type LinkCode = HelperCode | HelperPageCode | "storage";

const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const BYTES_PER_MB = 1_000_000;
const MB_PER_GB = 1_000;

const minutesOf = (ms: number): number => Math.max(1, Math.round(ms / MINUTE_MS));
const plural = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? "" : "s"}`;

/** "2 h 10 min", "45 min": a video's length. */
export function lengthText(ms: number): string {
  const minutes = minutesOf(ms);
  const [hours, rest] = [Math.floor(minutes / HOUR_MIN), minutes % HOUR_MIN];
  return [hours > 0 ? `${String(hours)} h` : "", rest > 0 ? `${String(rest)} min` : ""].filter((part) => part !== "").join(" ");
}

/** "1 hour 30 minutes", "45 minutes": the limit, in words. */
export function limitText(ms: number): string {
  const minutes = minutesOf(ms);
  const [hours, rest] = [Math.floor(minutes / HOUR_MIN), minutes % HOUR_MIN];
  return [hours > 0 ? plural(hours, "hour") : "", rest > 0 ? plural(rest, "minute") : ""].filter((part) => part !== "").join(" ");
}

/** "342 MB", "1.2 GB" (10^6 bytes to the MB, as the rest of the app counts). */
export function sizeText(bytes: number): string {
  const mb = Math.max(1, Math.round(bytes / BYTES_PER_MB));
  return mb < MB_PER_GB ? `${String(mb)} MB` : `${(bytes / BYTES_PER_MB / MB_PER_GB).toFixed(1)} GB`;
}

const another = "Try another link, or drop the video file instead.";
const notNow = "Something went wrong with this video. Try again, or drop the video file instead.";

export const linkCopy = {
  box: {
    label: "Or paste a YouTube link",
    // Without "https://": check-hosts lets no other host's address into the build, not even an example.
    placeholder: "youtube.com/watch?v=…",
    find: "Find video",
    help: (limitMs: number) => `The video downloads on your computer, through Offcut Helper. Videos up to ${limitText(limitMs)}.`,
    /** On any system but Windows: the box is there, switched off (the founder's answer B1-Q1). */
    windowsOnly: "Links work on Windows for now.",
  },
  finding: "Looking for Offcut Helper on this computer…",
  /** Chrome and Edge may be asking at this moment. */
  findingAllow: "If your browser asks about apps on this device, choose Allow.",
  probing: "Reading the video's details…",
  details: {
    quality: "Download quality",
    heights: {
      1080: { name: "1080p", note: "Sharper shorts, bigger download" },
      720: { name: "720p", note: "Faster download" },
    },
    size: (bytes: number) => `about ${sizeText(bytes)}`,
    free: (bytes: number) => `Free space on this computer: ${sizeText(bytes)}`,
    trim: (lengthMs: number, limitMs: number) => `This video is ${lengthText(lengthMs)}. Offcut uses its first ${limitText(limitMs)}.`,
    noRoom: (neededBytes: number, smaller: boolean) =>
      `This needs about ${sizeText(neededBytes)} of free space on this computer. Free some space${smaller ? ", or choose 720p" : ""}.`,
    start: "Start",
    cancel: "Cancel",
  },
  downloading: {
    title: "Downloading on your computer…",
    percent: (percent: number) => `${String(percent)}%`,
    speed: (bytesPerSecond: number) => `${(bytesPerSecond / BYTES_PER_MB).toFixed(1)} MB a second`,
    left: (ms: number) => (ms < MINUTE_MS ? "less than a minute left" : `about ${lengthText(ms)} left`),
    cancel: "Cancel",
  },
  storing: "Saving the video for Offcut…",
  handing: "Opening the video…",
  cards: {
    open: {
      title: "Open Offcut Helper",
      text: "Offcut Helper is a small program that downloads the video on your computer. Offcut's servers never see the link.",
      open: "Open Offcut Helper",
      waiting: "Waiting for Offcut Helper to start…",
      missing: "I don't have it yet",
    },
    get: {
      title: "Get Offcut Helper (Windows)",
      steps: [
        "Keep the download when your browser asks.",
        "Open it. If Windows shows a blue box, choose More info, then Run anyway.",
        "Come back here: the page finds it by itself.",
      ],
      download: (bytes: number) => `Download (about ${sizeText(bytes)})`,
      unavailable: "The download is not available right now. Try again in a few minutes, or drop the video file instead.",
      waiting: "Waiting for Offcut Helper to start…",
      blocked: "Windows blocked the setup?",
    },
    blocked: {
      title: "Windows blocked the setup",
      text: "Some Windows PCs block apps that are not from the Microsoft Store. A Store version is coming. For now, download the video another way and drop the file here.",
      back: "Back",
    },
    allow: {
      title: "Allow access to Offcut Helper",
      text: "Your browser asked whether this site may reach apps on this device. Choose Allow. If you chose Block: open the site's settings (the icon left of the address) and allow it, then try again.",
      retry: "Try again",
    },
    update: {
      title: "Offcut Helper needs an update",
      text: "Offcut Helper is updating itself. This takes under a minute.",
      failed: "The update did not finish. Try again in a few minutes, or drop the video file instead.",
      retry: "Try again",
    },
  },
  failure: {
    retry: "Try again",
  },
  /** On the transcript of a video whose words came from YouTube (D-808a). */
  transcriptLine: "Captions from YouTube. Not transcribed in the cloud.",
  /** After a reload, when the browser no longer holds the video (D-801). */
  gone: {
    text: "This video is no longer kept on this computer. Paste the link again.",
    button: "Start again",
  },
};

/** One sentence for each reason (section 11). A code without one does not compile. */
export const linkFailures: Record<LinkCode, (detail?: Record<string, number>) => string> = {
  // Another link.
  link_not_supported: () => "This is not a link to a YouTube video. Copy the address of the video's own page and paste it here.",
  playlist: () => "This is a link to a playlist. Open one video in it and paste that video's link.",
  private: () => `This video is private, so it can't be downloaded. ${another}`,
  age_restricted: () => `This video has an age limit on YouTube, so it can't be downloaded. ${another}`,
  members_only: () => `This video is only for the channel's members. ${another}`,
  unavailable: () => `YouTube says this video is not available. ${another}`,
  geo_blocked: () => `This video is not available in your country. ${another}`,
  drm: () => `This video is protected against copying. ${another}`,
  live: () => "This video is live now. Try again when the stream has ended and its recording is up.",
  upcoming: () => "This video has not started yet. Try again after it has been shown.",
  no_supported_format: () => `YouTube has this video only in formats Offcut can't use. ${another}`,
  // The same again.
  probe_expired: () => "The video's details are too old now. Press Try again to read them once more.",
  helper_busy: () => "Offcut Helper is still busy with another video. Wait until it is done, then try again.",
  no_network: () => "This computer can't reach YouTube. Check your internet connection, then try again.",
  bot_check: () => "YouTube is asking for a check that Offcut Helper can't answer. Wait a few minutes, then try again.",
  rate_limited: () => "YouTube is getting too many requests from your connection. Wait a few minutes, then try again.",
  merge_failed: () => "The video was downloaded but could not be put together. Try again.",
  internal: () => notNow,
  // An update.
  extract_failed: () => "YouTube changed something, and Offcut Helper needs an update to read this video.",
  needs_update: () => "Offcut Helper needs an update before it can download this video.",
  helper_outdated: () => "This version of Offcut Helper is too old. It needs an update.",
  // This computer.
  disk_full: (detail) =>
    detail?.needed_bytes === undefined
      ? "There is not enough free space on this computer for this video. Free some space, then try again."
      : `Free about ${sizeText(Math.max(0, detail.needed_bytes - (detail.free_bytes ?? 0)))} on this computer, then try again.`,
  tool_blocked: () => "Something on this computer stopped Offcut Helper. Drop the video file instead.",
  storage: () => "Your browser could not keep this video: there may be too little free space. Free some space, then try again, or drop the video file instead.",
  // The page's own.
  permission: () => "Your browser does not let this site reach Offcut Helper. Allow it in the site's settings, then try again.",
  absent: () => "Offcut Helper stopped answering. Open it, then try again.",
  protocol: () => "Offcut Helper gave an answer this page could not read. Try again, or drop the video file instead.",
  // Not expected in this flow: the page asks for the part, the captions and the job itself.
  too_long_pick_part: () => notNow,
  bad_request: () => notNow,
  not_found: () => notNow,
  not_supported: () => notNow,
  captions_unavailable: () => notNow,
  stills_unavailable: () => notNow,
  cancelled: () => "The download was cancelled.",
};
